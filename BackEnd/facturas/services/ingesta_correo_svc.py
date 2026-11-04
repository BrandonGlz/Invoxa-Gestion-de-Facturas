"""
Ingesta automática de facturas por correo (IMAP).

Revisa la bandeja de entrada de la cuenta de ingesta y reutiliza
registrar_factura_xml() (carga_xml_facturas_svc.py) para cada adjunto .xml
encontrado, sin duplicar su lógica de parseo/validación/inserción. Comparte
los mismos gaps de CFDI diferidos a propósito que carga_xml_facturas_svc.py
(decisiones de producto, no bugs pendientes): sin deduplicación por UUID, sin
columnas folio/serie persistidas, y CFDI multi-concepto colapsados en una
descripción sintética.

Además de las reglas del CFDI, esta ruta aplica una validación propia del
correo: el remitente debe estar registrado en CONTACTO como contacto del
proveedor que indica el RFC emisor del XML. Así se evita que alguien mande un
CFDI a nombre de un proveedor real desde una cuenta ajena. Esta regla NO aplica
a la carga manual, que no tiene remitente.

Los correos que fallan por esa validación, por una regla de negocio
(CargaXmlError) o por cualquier otro error inesperado se guardan en
factura_xml_pendiente para revisión manual en vez de perderse.
"""

import email
import imaplib
import logging
from email.header import decode_header, make_header

from django.conf import settings
from django.db import connection

from core.utils.normalizacion import normalizar_rfc
from core.utils.validacion import limpiar_texto
from historial.services import HistorialMovimientoService
from notificaciones.services import crear_notificacion

from .carga_xml_facturas_svc import CargaXmlError, MAX_BYTES_XML, parse_cfdi, registrar_factura_xml

logger = logging.getLogger(__name__)

# Un adjunto que excede el tope se guarda en factura_xml_pendiente para revisión
# manual, pero recortado a este tamaño: el inicio del XML contiene los datos de
# identificación (UUID, emisor, receptor) y evita llenar el disco con el archivo
# completo (decisión de producto del 2026-08-18; antes se guardaba el blob entero).
MAX_BYTES_XML_PENDIENTE = 64 * 1024

# Topes de las columnas VARCHAR de FACTURA_XML_PENDIENTE (ver create.sql). Los
# tres valores vienen de fuera (cabeceras de un correo ajeno, o el texto de una
# excepción), así que se recortan a la medida de la columna antes del INSERT.
MAX_LEN_REMITENTE = 255
MAX_LEN_ASUNTO = 255
MAX_LEN_MOTIVO = 500

# Motivo que se guarda cuando falla algo que no es una regla de negocio (error
# de BD, KeyError, lo que sea). El detalle técnico se manda al log, no al
# usuario que revisa Pendientes. Lo reusa el simulador de insertos.
MOTIVO_ERROR_INTERNO = (
    'No se pudo procesar esta factura por un error interno. '
    'Contacta a soporte si se repite.'
)


def _texto_pendiente(valor, max_len, campo):
    """
    limpiar_texto() aplicado a un campo que llega por correo.

    A diferencia del resto de services, aquí NO se deja propagar el error por
    '%': esta ruta es automática (la dispara el scheduler, sin nadie mirando) y
    un porcentaje en el asunto o en el mensaje de error no puede tumbar la
    ingesta ni impedir que el caso quede guardado para revisión manual. Por eso
    se sanea (se quita el '%') y se recorta antes de validar, de modo que
    limpiar_texto solo normalice y nunca lance.
    """
    texto = str(valor or '').replace('%', '')[:max_len]
    return limpiar_texto(texto, max_len=max_len, campo=campo)


def _extraer_adjuntos_xml(mensaje):
    adjuntos = []
    for parte in mensaje.walk():
        nombre = parte.get_filename()
        if nombre and nombre.lower().endswith('.xml'):
            payload = parte.get_payload(decode=True)
            if payload is not None:
                adjuntos.append(payload)
    return adjuntos


def _registrar_pendiente(remitente, asunto, motivo, xml_bytes):
    # remitente y motivo_error son NOT NULL: si el correo venía sin remitente o
    # el motivo quedó vacío al limpiarlo, se guarda cadena vacía en vez de NULL.
    remitente_limpio = _texto_pendiente(remitente, MAX_LEN_REMITENTE, 'remitente') or ''
    asunto_limpio = _texto_pendiente(asunto, MAX_LEN_ASUNTO, 'asunto')
    motivo_limpio = _texto_pendiente(motivo, MAX_LEN_MOTIVO, 'motivo') or ''

    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO factura_xml_pendiente
                (remitente, asunto, fecha_recepcion, motivo_error, xml, estado)
            VALUES (%s, %s, NOW(), %s, %s, 'pendiente')
            RETURNING num;
            """,
            [remitente_limpio, asunto_limpio, motivo_limpio, xml_bytes],
        )
        fila = cursor.fetchone()
    pendiente_num = fila[0] if fila else None

    crear_notificacion(
        'XML_PEN', 'Nuevo XML pendiente de revisión',
        f'{asunto_limpio or remitente_limpio} requiere revisión manual: {motivo_limpio[:150]}',
        'pendientes', roles=['ADM', 'GGL'],
    )

    # El num del pendiente lo necesita el simulador de ingesta para enlazar su
    # log con el registro real; los demás llamadores lo ignoran.
    return pendiente_num


def _remitente_es_contacto_del_proveedor(remitente, rfc_emisor):
    """True si `remitente` es un correo de contacto registrado específicamente
    para el proveedor cuyo RFC es `rfc_emisor`."""
    remitente_norm = (remitente or '').strip().lower()
    rfc_norm = normalizar_rfc(rfc_emisor)
    if not remitente_norm or not rfc_norm:
        return False
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT 1
            FROM contacto c
            JOIN proveedor p ON p.num = c.proveedor
            WHERE LOWER(TRIM(c.correo)) = %s
              AND UPPER(TRIM(p.rfc)) = %s
            LIMIT 1
            """,
            [remitente_norm, rfc_norm],
        )
        return cursor.fetchone() is not None


def _procesar_correo(conexion, id_correo):
    """
    Procesa un correo: por cada adjunto .xml valida que el remitente sea
    contacto del proveedor emisor antes de registrar la factura. Todo lo que no
    pasa (XML malformado, remitente no autorizado, regla de negocio del CFDI)
    va a factura_xml_pendiente. El correo se marca como leído al terminar.
    """
    _, datos = conexion.fetch(id_correo, '(RFC822)')
    mensaje = email.message_from_bytes(datos[0][1])

    remitente = email.utils.parseaddr(mensaje.get('From', ''))[1]
    asunto = str(make_header(decode_header(mensaje.get('Subject') or '')))

    for xml_bytes in _extraer_adjuntos_xml(mensaje):
        # Mismo tope de tamaño que la carga manual (MAX_BYTES_XML): un adjunto
        # gigante de un remitente ajeno no debe llegar al parser. Se rechaza
        # antes de parsear y queda en factura_xml_pendiente con su motivo, sin
        # romper el barrido del buzón (se sigue con los demás adjuntos/correos).
        if len(xml_bytes) > MAX_BYTES_XML:
            _registrar_pendiente(
                remitente, asunto,
                'El archivo XML excede el tamaño máximo permitido (5 MB). '
                'Se guardó solo el inicio del archivo para su revisión.',
                xml_bytes[:MAX_BYTES_XML_PENDIENTE],
            )
            continue

        # Parseo previo (barato y sin I/O) solo para conocer el RFC emisor y
        # poder validar al remitente; registrar_factura_xml() vuelve a parsear
        # por su cuenta para no depender del origen del XML.
        try:
            datos = parse_cfdi(xml_bytes)
        except ValueError as e:
            # parse_cfdi ya arma un mensaje legible (XML dañado, falta el nodo
            # Comprobante, etc.): agregarle un prefijo aquí lo duplicaría o lo
            # describiría mal.
            _registrar_pendiente(remitente, asunto, str(e), xml_bytes)
            continue

        if not _remitente_es_contacto_del_proveedor(remitente, datos['emisor_rfc']):
            _registrar_pendiente(
                remitente, asunto,
                f'El correo remitente "{remitente}" no está registrado como contacto '
                f'del proveedor con RFC {datos["emisor_rfc"]}.',
                xml_bytes,
            )
            continue

        try:
            resultado = registrar_factura_xml(xml_bytes)
            # Sin num_usuario: el movimiento queda a nombre de 'Sistema', que es
            # el default de registrar_movimiento cuando no hay usuario.
            HistorialMovimientoService.registrar_movimiento(
                'REC', 'Factura registrada automáticamente desde el correo', resultado['num'],
            )
            crear_notificacion(
                'FACT_AUTO', 'Factura registrada automáticamente',
                f'Factura {resultado["num"]} registrada desde el correo.',
                'facturas', resultado['num'], roles=['ADM', 'GGL'],
            )
        except CargaXmlError as e:
            _registrar_pendiente(remitente, asunto, e.mensaje, xml_bytes)
        except Exception:
            logger.exception(
                '[facturas.ingesta_correo] Error inesperado registrando factura desde correo.'
            )
            _registrar_pendiente(remitente, asunto, MOTIVO_ERROR_INTERNO, xml_bytes)

    conexion.store(id_correo, '+FLAGS', '\\Seen')


def procesar_bandeja_entrada():
    """
    Revisa por IMAP los correos no leídos de la cuenta de ingesta
    (settings.GMAIL_INGESTA_USER), extrae los adjuntos .xml de cada uno y,
    si el remitente está registrado como contacto del proveedor emisor del
    CFDI, llama a registrar_factura_xml() por cada adjunto. Si el remitente no
    corresponde a ese proveedor, o si falla cualquier otra validación, el caso
    se guarda en factura_xml_pendiente para revisión manual. El correo se
    marca como leído al terminar, tenga éxito o no.

    Nunca lanza: cualquier fallo (de conexión, de parseo, lo que sea) se
    loguea y se reintenta en el siguiente ciclo del scheduler.
    """
    try:
        conexion = imaplib.IMAP4_SSL('imap.gmail.com')
        conexion.login(settings.GMAIL_INGESTA_USER, settings.GMAIL_INGESTA_APP_PASSWORD)
        conexion.select('INBOX')

        try:
            _, datos = conexion.search(None, 'UNSEEN')
            ids_correos = datos[0].split()

            for id_correo in ids_correos:
                try:
                    _procesar_correo(conexion, id_correo)
                except Exception:
                    logger.exception(
                        '[facturas.ingesta_correo] Fallo procesando un correo, se reintentará.'
                    )
        finally:
            conexion.close()
            conexion.logout()
    except Exception:
        logger.exception('[facturas.ingesta_correo] Fallo revisando el buzón de facturas.')
