"""
Carga manual de facturas a partir de un CFDI 4.0 (XML).

Diseñado agnóstico al origen: la lógica trabaja sobre los *bytes* del XML, no
sobre un request HTTP, para que la ingesta automática por correo (IMAP, ver
ingesta_correo_svc.py) reutilice el mismo servicio sin duplicar su lógica de
parseo/validación/inserción.

Gaps de CFDI diferidos a propósito (decisiones de producto, no bugs
pendientes de arreglar):
- Sin deduplicación por UUID: `factura_uuid` se genera localmente
  (uuid.uuid4()) en vez de usar el UUID del Timbre Fiscal Digital del XML.
- `serie`/`folio` se leen del XML pero son solo informativos: no hay columnas
  en FACTURA para persistirlos en esta fase.
- CFDI multi-concepto: cada concepto se inserta en factura_concepto, pero la
  descripción visible de la factura colapsa a "<n> conceptos" en vez de
  detallar cada línea.
"""

import uuid
from datetime import datetime
from decimal import Decimal, InvalidOperation

from lxml import etree
from django.conf import settings
from django.db import connection

from core.errores import ServiceError
from core.utils.normalizacion import normalizar_rfc


# Namespaces del CFDI 4.0.
NS = {
    'cfdi': 'http://www.sat.gob.mx/cfd/4',
    'tfd': 'http://www.sat.gob.mx/TimbreFiscalDigital',
}

# Tope de bytes para un XML de factura. Vive aquí (capa de servicio) y no en la
# view porque es un límite de dominio del XML que comparten dos entradas: la
# carga manual (views/carga_xml_facturas.py) y la ingesta automática por correo
# (ingesta_correo_svc.py). Definirlo una sola vez evita que las dos rutas
# diverjan. 5 MB cubre de sobra un CFDI real (suelen pesar unos pocos KB).
MAX_BYTES_XML = 5 * 1024 * 1024  # 5 MB

# Parser endurecido, definido UNA sola vez a nivel de módulo y reutilizado en
# cada parseo. El XML puede venir de un tercero (la ingesta por correo lo recibe
# de un remitente que no tiene cuenta en el sistema), así que se apagan las
# funciones peligrosas de lxml:
#   - resolve_entities=False / load_dtd=False: un CFDI ajeno podría declarar
#     entidades anidadas que al expandirse consumen toda la memoria del servidor
#     (ataque de expansión de entidades, tipo "billion laughs"); sin resolución
#     de entidades ni DTD, esa bomba nunca se expande.
#   - no_network=True: impide que el parseo salga a la red a traer una DTD o
#     entidad externa (SSRF / exfiltración vía XXE).
#   - huge_tree=False: mantiene los límites internos de tamaño de lxml.
#   - recover=False: un XML dañado se rechaza en vez de "adivinar" su contenido,
#     preservando el contrato de error existente (XMLSyntaxError -> 400).
_PARSER_CFDI = etree.XMLParser(
    resolve_entities=False,
    no_network=True,
    load_dtd=False,
    huge_tree=False,
    recover=False,
)

# Tolerancia (en pesos) para la validación ligera de montos.
TOLERANCIA_MONTOS = Decimal('1')


class CargaXmlError(ServiceError):
    """Error de negocio con código HTTP asociado para que la view lo mapee."""
    pass


def _a_decimal(valor):
    try:
        return Decimal(valor)
    except (InvalidOperation, TypeError):
        return None


def parse_cfdi(xml_bytes):
    """
    Parser PURO: extrae del XML solo lo que mapea a columnas de FACTURA y lo
    devuelve como dict. No toca la BD ni valida reglas de negocio.

    Devuelve:
        {
          'serie', 'folio',           # informativos (no se persisten en esta fase)
          'fecha': date,              # de @Fecha, truncado a fecha
          'sub_total': Decimal,
          'total': Decimal,
          'iva': Decimal,             # de cfdi:Impuestos/@TotalImpuestosTrasladados (monto)
          'emisor_rfc': str,
          'receptor_rfc': str,
          'conceptos': [str, ...],    # descripciones de cada cfdi:Concepto
        }

    Lanza ValueError si el XML está malformado o no tiene la estructura esperada.
    """
    try:
        root = etree.fromstring(xml_bytes, parser=_PARSER_CFDI)
    except etree.XMLSyntaxError as exc:
        # El detalle de lxml ("AttValue: ' expected, line 10, column 106…") no le
        # dice nada a quien revisa Pendientes; se queda en la cadena de
        # excepciones (from exc) para depurar, pero no en el motivo visible.
        raise ValueError('El archivo XML está dañado o mal formado y no se pudo leer.') from exc

    if not root.tag.endswith('}Comprobante'):
        raise ValueError('El XML no es un CFDI (falta el nodo Comprobante).')

    emisor = root.find('cfdi:Emisor', NS)
    receptor = root.find('cfdi:Receptor', NS)
    if emisor is None or receptor is None:
        raise ValueError('El CFDI no tiene nodo Emisor o Receptor.')

    # @Fecha viene como datetime ISO (2026-01-15T10:30:00); truncamos a fecha.
    fecha_attr = root.get('Fecha')
    if not fecha_attr:
        raise ValueError('El CFDI no tiene atributo Fecha.')
    try:
        fecha = datetime.fromisoformat(fecha_attr).date()
    except ValueError as exc:
        raise ValueError(f'Fecha del CFDI inválida: {fecha_attr}') from exc

    # IVA = total de impuestos trasladados a nivel comprobante (nodo hijo directo).
    impuestos = root.find('cfdi:Impuestos', NS)
    iva = Decimal('0.00')
    if impuestos is not None and impuestos.get('TotalImpuestosTrasladados') is not None:
        iva = _a_decimal(impuestos.get('TotalImpuestosTrasladados')) or Decimal('0.00')

    conceptos = [
        (c.get('Descripcion') or '').strip()
        for c in root.findall('cfdi:Conceptos/cfdi:Concepto', NS)
    ]

    return {
        'serie': root.get('Serie'),
        'folio': root.get('Folio'),
        'fecha': fecha,
        'sub_total': _a_decimal(root.get('SubTotal')),
        'total': _a_decimal(root.get('Total')),
        'iva': iva,
        'emisor_rfc': normalizar_rfc(emisor.get('Rfc')),
        'receptor_rfc': normalizar_rfc(receptor.get('Rfc')),
        'conceptos': conceptos,
    }


def resolver_proveedor_por_rfc(rfc):
    """Devuelve el num de PROVEEDOR cuyo RFC coincide, o None. Normaliza
    mayúsculas y recorta el padding de CHAR(13)."""
    rfc_norm = normalizar_rfc(rfc)
    if not rfc_norm:
        return None
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT num FROM proveedor WHERE UPPER(TRIM(rfc)) = %s",
            [rfc_norm],
        )
        fila = cursor.fetchone()
    return fila[0] if fila else None


def _rfc_receptor_invoxa():
    """
    RFC receptor válido para el CFDI. Fuente de verdad: CONFIGURACION_SISTEMA
    (editable desde la pantalla de Configuración). Si esa tabla todavía no
    tiene datos (ej. antes de aplicar su SQL a mano) o falla la consulta, cae
    de vuelta a settings.RFC_RECEPTOR_INVOXA para no romper la ingesta.
    """
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT rfc FROM configuracion_sistema ORDER BY num LIMIT 1;")
            fila = cursor.fetchone()
        if fila and fila[0]:
            return normalizar_rfc(fila[0])
    except Exception:
        pass
    return normalizar_rfc(settings.RFC_RECEPTOR_INVOXA)


def _insertar_factura_cfdi(datos_factura, xml_bytes):
    factura_uuid = str(uuid.uuid4())

    with connection.cursor() as cursor:
        cursor.execute(
            "CALL sp_insertar_factura_cfdi(%s,%s,%s,%s,%s,%s,%s,%s,%s);",
            [
                factura_uuid,
                datos_factura['fecha_emision'],
                datos_factura['sub_total'],
                datos_factura['iva'],
                datos_factura['total'],
                datos_factura['proveedor'],
                xml_bytes,          # psycopg2 adapta bytes -> BYTEA
                None,               # OUT p_num
                'REC',              # estado inicial
            ],
        )
        fila = cursor.fetchone()
    num_factura = fila[0] if fila else None

    if num_factura is not None:
        with connection.cursor() as cursor:
            cursor.execute(
                "INSERT INTO concepto (descripcion) VALUES (%s) RETURNING num;",
                [datos_factura['descripcion']],
            )
            num_concepto = cursor.fetchone()[0]

            cursor.execute(
                """
                INSERT INTO factura_concepto (factura, concepto, cantidad, precio_unitario, subtotal)
                VALUES (%s, %s, %s, %s, %s);
                """,
                [
                    num_factura,
                    num_concepto,
                    datos_factura['cantidad'],
                    datos_factura['precio_unitario'],
                    datos_factura['sub_total'],
                ],
            )

    return num_factura


def registrar_factura_xml(xml_bytes):
    """
    Orquesta la carga: parse -> validaciones de negocio -> resolver proveedor
    -> insertar. Devuelve dict con num, mensaje y advertencias.

    Lanza CargaXmlError (con .status) en fallos de negocio.
    """
    # Parseo (los errores de estructura/formato se traducen a 400).
    try:
        datos = parse_cfdi(xml_bytes)
    except ValueError as exc:
        raise CargaXmlError(str(exc), 400) from exc

    # El CFDI debe traer al menos un concepto.
    if not datos['conceptos']:
        raise CargaXmlError('El CFDI no contiene conceptos.', 400)

    # El receptor debe ser Invoxa (RFC editable desde Configuración, con
    # respaldo en settings.RFC_RECEPTOR_INVOXA si esa tabla aún no existe).
    rfc_receptor_esperado = _rfc_receptor_invoxa()
    if datos['receptor_rfc'] != rfc_receptor_esperado:
        raise CargaXmlError(
            f"El RFC receptor {datos['receptor_rfc']} no corresponde a Invoxa "
            f"({rfc_receptor_esperado}).",
            400,
        )

    # El emisor debe existir como proveedor registrado (no se auto-crea).
    proveedor = resolver_proveedor_por_rfc(datos['emisor_rfc'])
    if proveedor is None:
        raise CargaXmlError(
            f"Proveedor no registrado para el RFC emisor {datos['emisor_rfc']}.",
            400,
        )

    if datos['sub_total'] is None or datos['total'] is None:
        raise CargaXmlError('El CFDI no tiene SubTotal o Total válidos.', 400)

    # Multi-concepto (opción C): descripción sintética si hay varios conceptos.
    num_conceptos = len(datos['conceptos'])
    if num_conceptos > 1:
        descripcion = f'{num_conceptos} conceptos'
    else:
        descripcion = datos['conceptos'][0] or 'Sin descripción'
    descripcion = descripcion[:50]

    datos_factura = {
        'descripcion': descripcion,
        'fecha_emision': datos['fecha'],
        'cantidad': 1,
        'precio_unitario': datos['sub_total'],
        'sub_total': datos['sub_total'],
        'iva': datos['iva'],
        'total': datos['total'],
        'proveedor': proveedor,
    }

    # Validación ligera de montos: advertir, no rechazar (con retenciones
    # sub_total + iva no siempre es igual a total).
    advertencias = []
    if abs((datos['sub_total'] + datos['iva']) - datos['total']) > TOLERANCIA_MONTOS:
        advertencias.append(
            'sub_total + iva no coincide con total (posibles retenciones u otros impuestos).'
        )

    num = _insertar_factura_cfdi(datos_factura, xml_bytes)

    return {
        'num': num,
        'mensaje': f'Factura {num} cargada correctamente desde XML.',
        'advertencias': advertencias,
    }
