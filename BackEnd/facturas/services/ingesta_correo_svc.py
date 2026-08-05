"""
Ingesta automática de facturas por correo (IMAP).

Revisa la bandeja de entrada de la cuenta de ingesta y reutiliza
registrar_factura_xml() (carga_xml_facturas_svc.py) para cada adjunto .xml
encontrado, sin duplicar su lógica de parseo/validación/inserción (ver
database/notas_pendientes_xml.md). Los correos que fallan por una regla de
negocio (CargaXmlError) o por cualquier otro error inesperado se guardan en
factura_xml_pendiente para revisión manual en vez de perderse.
"""

import email
import imaplib
import logging
from email.header import decode_header, make_header

from django.conf import settings
from django.db import connection

from .carga_xml_facturas_svc import CargaXmlError, registrar_factura_xml

logger = logging.getLogger(__name__)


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
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO factura_xml_pendiente
                (remitente, asunto, fecha_recepcion, motivo_error, xml, estado)
            VALUES (%s, %s, NOW(), %s, %s, 'pendiente')
            """,
            [remitente, asunto, motivo[:500], xml_bytes],
        )


def _procesar_correo(conexion, id_correo):
    _, datos = conexion.fetch(id_correo, '(RFC822)')
    mensaje = email.message_from_bytes(datos[0][1])

    remitente = email.utils.parseaddr(mensaje.get('From', ''))[1]
    asunto = str(make_header(decode_header(mensaje.get('Subject') or '')))

    for xml_bytes in _extraer_adjuntos_xml(mensaje):
        try:
            registrar_factura_xml(xml_bytes)
        except CargaXmlError as e:
            _registrar_pendiente(remitente, asunto, e.mensaje, xml_bytes)
        except Exception as e:
            _registrar_pendiente(remitente, asunto, f'Error inesperado: {e}', xml_bytes)

    conexion.store(id_correo, '+FLAGS', '\\Seen')


def procesar_bandeja_entrada():
    """
    Revisa por IMAP los correos no leídos de la cuenta de ingesta
    (settings.GMAIL_INGESTA_USER), extrae los adjuntos .xml de cada uno y
    llama a registrar_factura_xml() por cada adjunto. Si falla, el caso se
    guarda en factura_xml_pendiente para revisión manual. El correo se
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
