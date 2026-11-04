"""
Simulador de ingesta: inserción DIRECTA a la BD replicando el comportamiento
de la ingesta por correo (facturas.services.ingesta_correo_svc), sin pasar por
email. Por cada inserto se genera un XML CFDI 4.0 y se deja pasar por las
mismas reglas reales (registrar_factura_xml):

- válidas (80%): se insertan en FACTURA vía sp_insertar_factura_cfdi, con
  movimiento en historial y notificación FACT_AUTO (igual que la ingesta).
- mal hechas (20%): el CargaXmlError real de la validación se traduce a un
  registro en FACTURA_XML_PENDIENTE con el mismo motivo_error (y notificación
  XML_PEN) que vería la ruta de correo.

El ciclo ("tandas") corre en el BackgroundScheduler compartido: cada tanda
inserta entre 1 y 30 facturas y la siguiente se programa con un desfase
aleatorio de 1 a 10 minutos. Los registros de la simulación se guardan EN
MEMORIA (colas con tope); no se crea ninguna tabla nueva.
"""

import calendar
import itertools
import logging
import random
import threading
from collections import deque
from datetime import date, timedelta

from django.db import connection
from django.utils import timezone

from core.scheduler import obtener_scheduler
from historial.services import HistorialMovimientoService
from notificaciones.services import crear_notificacion
from facturas.services.carga_xml_facturas_svc import CargaXmlError, registrar_factura_xml, parse_cfdi
from facturas.services.ingesta_correo_svc import MOTIVO_ERROR_INTERNO, _registrar_pendiente

from .xml_facturas_svc import (
    construir_cfdi,
    construir_cfdi_malformado,
    elegir_perfil_aleatorio,
)

logger = logging.getLogger(__name__)

JOB_ID = 'simulador_insertos'

MAX_REGISTROS = 500

# Meses que abarcan las fechas de emisión de los insertos: el mes actual y los
# siete previos (corriendo en agosto: de enero a agosto). Ese rango se parte en
# dos bloques con distinto peso, porque los meses viejos son los que traen menos
# facturas cargadas y hay que emparejarlos:
#   - "recientes": el mes actual y el anterior (julio y agosto)  -> 20%
#   - "rezagados": el resto del rango (de enero a junio)         -> 80%
MESES_ATRAS_EMISION = 7
MESES_RECIENTES = 2
PROB_MESES_REZAGADOS = 0.80

# --- Estado en memoria (el servidor no necesita reiniciarse entre tandas) ---
_secuencia = itertools.count(1)
REGISTROS_INSERTOS = deque(maxlen=MAX_REGISTROS)
REGISTROS_CORREOS = deque(maxlen=200)
_lock = threading.Lock()

ESTADO = {
    'activo': False,
    'tandas': 0,
    'insertadas': 0,
    'pendientes': 0,
    'advertencias': 0,
    'proxima_tanda': None,
    'ultima_tanda': None,
}


# --- Datos reales de la BD (solo lectura) ---

def _proveedores_habilitados():
    with connection.cursor() as cursor:
        cursor.execute(
            'SELECT num, nombre, TRIM(rfc) AS rfc FROM proveedor '
            "WHERE estado = 'HAB' ORDER BY num;"
        )
        columnas = [col[0] for col in cursor.description]
        return [dict(zip(columnas, fila)) for fila in cursor.fetchall()]


def _contacto_proveedor(proveedor_num):
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT correo FROM contacto WHERE proveedor = %s ORDER BY num LIMIT 1;",
            [proveedor_num],
        )
        fila = cursor.fetchone()
    return fila[0] if fila else None


def _configuracion():
    with connection.cursor() as cursor:
        cursor.execute(
            'SELECT razon_social, rfc, correo FROM configuracion_sistema '
            'ORDER BY num LIMIT 1;'
        )
        fila = cursor.fetchone()
    if not fila:
        return {'razon_social': 'Invoxa', 'rfc': 'ISO260115AB3', 'correo': ''}
    return {'razon_social': fila[0], 'rfc': str(fila[1]).strip(), 'correo': fila[2]}


def _factura_insertada(num_factura):
    with connection.cursor() as cursor:
        cursor.execute(
            'SELECT uuid, limite_pago, estado FROM factura WHERE num = %s;',
            [num_factura],
        )
        fila = cursor.fetchone()
    if not fila:
        return None, None, None
    return fila[0], fila[1], fila[2]


def _fecha_emision_aleatoria(hoy):
    """Fecha de emisión al azar dentro del mes actual o de los `MESES_ATRAS_EMISION`
    anteriores. Se elige primero el mes y luego un día válido de ese mes (en el
    mes en curso, sin pasarse de hoy), para que todos los meses del rango se
    repartan parejo en vez de sesgarse a las últimas semanas.

    El mes sale del bloque rezagado con probabilidad `PROB_MESES_REZAGADOS` y del
    reciente con el complemento; dentro de cada bloque, todos los meses son
    igual de probables."""
    if random.random() < PROB_MESES_REZAGADOS:
        desfase = random.randint(MESES_RECIENTES, MESES_ATRAS_EMISION)
    else:
        desfase = random.randint(0, MESES_RECIENTES - 1)
    mes = hoy.month - desfase
    anio = hoy.year
    if mes <= 0:
        mes += 12
        anio -= 1
    if (anio, mes) == (hoy.year, hoy.month):
        ultimo_dia = hoy.day
    else:
        ultimo_dia = calendar.monthrange(anio, mes)[1]
    return date(anio, mes, random.randint(1, ultimo_dia))


def _nuevo_registro(**campos):
    """Entrada del log en memoria (colas con tope). Devuelve el dict armado."""
    entrada = {
        'num': next(_secuencia),
        'hora': timezone.now().isoformat(),
        'resultado': 'PENDIENTE',
        'proveedor': '',
        'rfc': '',
        'sub_total': None,
        'iva': None,
        'total': None,
        'fecha_emision': None,
        'limite_pago': None,
        'uuid': None,
        'motivo': None,
        'factura_num': None,
        'pendiente_num': None,
        'asunto': '',
        'remitente': '',
        'tanda': 0,
    }
    entrada.update(campos)
    with _lock:
        REGISTROS_INSERTOS.append(entrada)
    return entrada


# --- Procesamiento de un lote (reutilizable en pruebas) ---

def procesar_lote(tamano, tanda_actual=0):
    """
    Inserta `tamano` facturas directo a la BD (80% válidas / 20% malas).
    Devuelve la lista de registros del log creados en este lote.
    """
    proveedores = _proveedores_habilitados()
    if not proveedores:
        return []
    config = _configuracion()
    hoy = timezone.localdate()

    creados = []
    for _ in range(tamano):
        proveedor = random.choice(proveedores)
        contacto = _contacto_proveedor(proveedor['num']) or 'simulador@invoxa.local'
        perfil = elegir_perfil_aleatorio()

        serie = ''.join(random.choices('ABCDEFGHIJKLMNOPQRSTUVWXYZ', k=random.randint(1, 2)))
        folio = f'{random.randint(1000, 9999)}'
        fecha_emision = _fecha_emision_aleatoria(hoy)
        asunto = f'Factura CFDI {serie}-{folio} {proveedor["nombre"]}'

        if perfil == 'XML_MALFORMADO':
            xml = construir_cfdi_malformado(
                proveedor_num=proveedor['num'],
                proveedor_nombre=proveedor['nombre'],
                emisor_rfc=proveedor['rfc'],
                receptor_rfc=config['rfc'],
                receptor_nombre=config['razon_social'],
                fecha=fecha_emision, serie=serie, folio=folio,
            )
        else:
            xml = construir_cfdi(
                proveedor_num=proveedor['num'],
                proveedor_nombre=proveedor['nombre'],
                emisor_rfc=proveedor['rfc'],
                receptor_rfc=config['rfc'],
                receptor_nombre=config['razon_social'],
                fecha=fecha_emision, serie=serie, folio=folio,
                defecto=perfil,
            )

        # Montos conocidos del XML tal como los lee el parser real (None si el
        # XML no alcanza a parsearse, ej. malformado): sirven para pintar la
        # tabla tanto de insertadas como de pendientes.
        datos_xml = None
        sub_total = iva = total = None
        try:
            datos_xml = parse_cfdi(xml)
            sub_total = float(datos_xml['sub_total']) if datos_xml['sub_total'] is not None else None
            iva = float(datos_xml['iva']) if datos_xml['iva'] is not None else None
            total = float(datos_xml['total']) if datos_xml['total'] is not None else None
        except ValueError:
            sub_total = iva = total = None

        # Mismas reglas reales de la ingesta; el error (si hay) es el real.
        try:
            resultado = registrar_factura_xml(xml)
            num_factura = resultado['num']
            uuid, limite_pago, _ = _factura_insertada(num_factura)

            HistorialMovimientoService.registrar_movimiento(
                'REC',
                f'Factura registrada por el simulador (tanda {tanda_actual}): {asunto[:120]}',
                num_factura,
            )
            crear_notificacion(
                'FACT_AUTO', 'Factura registrada automáticamente',
                f'Factura {num_factura} registrada por el simulador desde correo simulado.',
                'facturas', num_factura, roles=['ADM', 'GGL'],
            )

            resultado_estado = 'ADVERTENCIA' if resultado['advertencias'] else 'INSERTADA'
            if resultado_estado == 'ADVERTENCIA':
                motivo = '; '.join(resultado['advertencias'])
            else:
                motivo = None
            creados.append(_nuevo_registro(
                resultado=resultado_estado,
                proveedor=proveedor['nombre'],
                rfc=proveedor['rfc'],
                sub_total=sub_total,
                iva=iva,
                total=total,
                fecha_emision=fecha_emision.isoformat(),
                limite_pago=limite_pago.isoformat() if limite_pago else None,
                uuid=uuid,
                motivo=motivo,
                factura_num=num_factura,
                asunto=asunto,
                remitente=contacto,
                tanda=tanda_actual,
            ))
        except CargaXmlError as exc:
            pendiente_num = _registrar_pendiente(contacto, asunto, exc.mensaje, xml)
            creados.append(_nuevo_registro(
                resultado='PENDIENTE',
                proveedor=proveedor['nombre'],
                rfc=proveedor['rfc'],
                sub_total=sub_total,
                iva=iva,
                total=total,
                fecha_emision=fecha_emision.isoformat() if datos_xml else None,
                motivo=exc.mensaje,
                pendiente_num=pendiente_num,
                asunto=asunto,
                remitente=contacto,
                tanda=tanda_actual,
            ))
        except Exception:  # defensa: cualquier fallo va a pendientes
            # El detalle técnico ya quedó en el log; al usuario (y a la tabla de
            # insertos en vivo) se le muestra el mismo motivo legible que vería
            # en Pendientes por la ruta de correo.
            logger.exception('[simulador] Error inesperado procesando inserto.')
            pendiente_num = _registrar_pendiente(
                contacto, asunto, MOTIVO_ERROR_INTERNO, xml,
            )
            creados.append(_nuevo_registro(
                resultado='PENDIENTE',
                proveedor=proveedor['nombre'],
                rfc=proveedor['rfc'],
                motivo=MOTIVO_ERROR_INTERNO,
                pendiente_num=pendiente_num,
                asunto=asunto,
                remitente=contacto,
                tanda=tanda_actual,
            ))

    with _lock:
        for entrada in creados:
            if entrada['resultado'] == 'PENDIENTE':
                ESTADO['pendientes'] += 1
            elif entrada['resultado'] == 'ADVERTENCIA':
                ESTADO['advertencias'] += 1
            else:
                ESTADO['insertadas'] += 1
    return creados


# --- Ciclo automático (tandas) ---

def _programar_siguiente():
    if not ESTADO['activo']:
        return
    scheduler = obtener_scheduler()
    if scheduler.get_job(JOB_ID) is not None:
        return
    segundos = random.randint(60, 600)  # desfase aleatorio 1 a 10 minutos
    ESTADO['proxima_tanda'] = timezone.now() + timedelta(seconds=segundos)
    scheduler.add_job(
        _ejecutar_tanda, 'date', run_date=ESTADO['proxima_tanda'],
        id=JOB_ID, max_instances=1,
    )
    logger.info('[simulador] Próxima tanda programada en %s s.', segundos)


def _ejecutar_tanda():
    tandas_local = ESTADO['tandas'] + 1
    tamano = random.randint(1, 30)  # lote aleatorio de 1 a 30 facturas
    logger.info('[simulador] Tanda %s: %s facturas.', tandas_local, tamano)
    try:
        procesar_lote(tamano, tanda_actual=tandas_local)
    finally:
        ESTADO['tandas'] = tandas_local
        ESTADO['ultima_tanda'] = timezone.now()
        _programar_siguiente()


def iniciar():
    """Arranca el ciclo: la primera tanda corre de inmediato y las siguientes
    con desfase aleatorio de 1 a 10 minutos hasta que se llame a detener()."""
    if ESTADO['activo']:
        return estado()
    ESTADO['activo'] = True
    _programar_siguiente()
    try:
        _ejecutar_tanda()
    except Exception:
        logger.exception('[simulador] Falló la tanda inicial.')
        ESTADO['activo'] = False
        _detener_job()
    return estado()


def _detener_job():
    scheduler = obtener_scheduler()
    job = scheduler.get_job(JOB_ID)
    if job is not None:
        job.remove()


def detener():
    ESTADO['activo'] = False
    ESTADO['proxima_tanda'] = None
    _detener_job()
    return estado()


def estado():
    publico = dict(ESTADO)
    if publico.get('proxima_tanda') is not None:
        publico['proxima_tanda'] = publico['proxima_tanda'].isoformat()
    if publico.get('ultima_tanda') is not None:
        publico['ultima_tanda'] = publico['ultima_tanda'].isoformat()
    return publico


def registros_insertos(desde=None):
    """Devuelve los insertos del log; si `desde` viene, solo los posteriores a
    ese num (para que la página no vuelva a pintar lo ya visto)."""
    with _lock:
        registros = list(REGISTROS_INSERTOS)
    if desde is not None:
        registros = [r for r in registros if r['num'] > desde]
    return list(reversed(registros))  # más recientes primero


def registros_correos(desde=None):
    with _lock:
        registros = list(REGISTROS_CORREOS)
    if desde is not None:
        registros = [r for r in registros if r['num'] > desde]
    return list(reversed(registros))


def buscar_correo(num_registro):
    with _lock:
        for r in REGISTROS_CORREOS:
            if r['num'] == num_registro:
                return r
    return None