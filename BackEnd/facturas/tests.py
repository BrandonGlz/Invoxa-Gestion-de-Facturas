from django.db import connection
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from .services import (
    descartar_xml_pendiente,
    listar_xml_pendientes,
    obtener_xml_pendiente,
)


def _insertar_pendiente(estado='pendiente'):
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO factura_xml_pendiente
                (remitente, asunto, fecha_recepcion, motivo_error, xml, estado)
            VALUES (%s, %s, NOW(), %s, %s, %s)
            RETURNING num
            """,
            ['proveedor@ejemplo.com', 'Factura de agosto',
             'Proveedor no registrado.', b'<xml/>', estado],
        )
        return cursor.fetchone()[0]


class XmlPendientesServiceTests(TestCase):
    def test_listar_xml_pendientes_devuelve_solo_los_pendientes(self):
        _insertar_pendiente(estado='pendiente')
        _insertar_pendiente(estado='descartado')
        resultado = listar_xml_pendientes()
        self.assertEqual(len(resultado), 1)
        self.assertEqual(resultado[0]['remitente'], 'proveedor@ejemplo.com')

    def test_obtener_xml_pendiente_devuelve_los_bytes(self):
        num = _insertar_pendiente()
        xml_bytes = obtener_xml_pendiente(num)
        self.assertEqual(xml_bytes, b'<xml/>')

    def test_obtener_xml_pendiente_devuelve_none_si_no_existe(self):
        self.assertIsNone(obtener_xml_pendiente(999999))

    def test_descartar_xml_pendiente_cambia_estado(self):
        num = _insertar_pendiente()
        descartado = descartar_xml_pendiente(num)
        self.assertTrue(descartado)
        self.assertEqual(len(listar_xml_pendientes()), 0)

    def test_descartar_xml_pendiente_false_si_no_existe(self):
        self.assertFalse(descartar_xml_pendiente(999999))


class XmlPendientesViewsTests(APITestCase):
    def test_listar_devuelve_pendientes(self):
        _insertar_pendiente()

        respuesta = self.client.get('/api/facturas/xml-pendientes/')

        self.assertEqual(respuesta.status_code, status.HTTP_200_OK)
        self.assertEqual(len(respuesta.data), 1)

    def test_descargar_devuelve_el_xml(self):
        num = _insertar_pendiente()

        respuesta = self.client.get(f'/api/facturas/xml-pendientes/{num}/descargar/')

        self.assertEqual(respuesta.status_code, status.HTTP_200_OK)
        self.assertEqual(respuesta.content, b'<xml/>')
        self.assertEqual(respuesta['Content-Type'], 'application/xml')

    def test_descargar_404_si_no_existe(self):
        respuesta = self.client.get('/api/facturas/xml-pendientes/999999/descargar/')

        self.assertEqual(respuesta.status_code, status.HTTP_404_NOT_FOUND)

    def test_descartar_lo_saca_del_listado(self):
        num = _insertar_pendiente()

        respuesta = self.client.patch(f'/api/facturas/xml-pendientes/{num}/descartar/')

        self.assertEqual(respuesta.status_code, status.HTTP_200_OK)
        self.assertEqual(len(self.client.get('/api/facturas/xml-pendientes/').data), 0)

    def test_descartar_404_si_no_existe(self):
        respuesta = self.client.patch('/api/facturas/xml-pendientes/999999/descartar/')

        self.assertEqual(respuesta.status_code, status.HTTP_404_NOT_FOUND)


from email.message import EmailMessage
from unittest.mock import MagicMock, patch

from .services.carga_xml_facturas_svc import CargaXmlError
from .services.ingesta_correo_svc import _extraer_adjuntos_xml, procesar_bandeja_entrada


def _construir_correo(con_adjunto=True):
    mensaje = EmailMessage()
    mensaje['From'] = 'Proveedor Ejemplo <proveedor@ejemplo.com>'
    mensaje['Subject'] = 'Factura de agosto'
    mensaje.set_content('Adjunto la factura.')
    if con_adjunto:
        mensaje.add_attachment(
            b'<xml/>', maintype='application', subtype='xml', filename='factura.xml',
        )
    return mensaje.as_bytes()


def _configurar_mock_imap(mock_imap_cls, mensaje_bytes):
    mock_conexion = MagicMock()
    mock_imap_cls.return_value = mock_conexion
    mock_conexion.search.return_value = ('OK', [b'1'])
    mock_conexion.fetch.return_value = ('OK', [(b'1 (RFC822 {123}', mensaje_bytes)])
    return mock_conexion


class ProcesarBandejaEntradaTests(TestCase):
    @patch('facturas.services.ingesta_correo_svc.registrar_factura_xml')
    @patch('facturas.services.ingesta_correo_svc.imaplib.IMAP4_SSL')
    def test_correo_exitoso_no_genera_pendiente_y_marca_leido(self, mock_imap_cls, mock_registrar):
        mock_registrar.return_value = {'num': 1, 'mensaje': 'ok', 'advertencias': []}
        mock_conexion = _configurar_mock_imap(mock_imap_cls, _construir_correo())

        procesar_bandeja_entrada()

        mock_registrar.assert_called_once_with(b'<xml/>')
        mock_conexion.store.assert_called_once_with(b'1', '+FLAGS', '\\Seen')
        self.assertEqual(len(listar_xml_pendientes()), 0)

    @patch('facturas.services.ingesta_correo_svc.registrar_factura_xml')
    @patch('facturas.services.ingesta_correo_svc.imaplib.IMAP4_SSL')
    def test_correo_con_error_de_negocio_genera_pendiente(self, mock_imap_cls, mock_registrar):
        mock_registrar.side_effect = CargaXmlError('Proveedor no registrado.', 400)
        _configurar_mock_imap(mock_imap_cls, _construir_correo())

        procesar_bandeja_entrada()

        pendientes = listar_xml_pendientes()
        self.assertEqual(len(pendientes), 1)
        self.assertEqual(pendientes[0]['remitente'], 'proveedor@ejemplo.com')
        self.assertEqual(pendientes[0]['motivo_error'], 'Proveedor no registrado.')

    @patch('facturas.services.ingesta_correo_svc.registrar_factura_xml')
    @patch('facturas.services.ingesta_correo_svc.imaplib.IMAP4_SSL')
    def test_correo_sin_adjunto_no_llama_registrar_ni_genera_pendiente(self, mock_imap_cls, mock_registrar):
        _configurar_mock_imap(mock_imap_cls, _construir_correo(con_adjunto=False))

        procesar_bandeja_entrada()

        mock_registrar.assert_not_called()
        self.assertEqual(len(listar_xml_pendientes()), 0)

    @patch('facturas.services.ingesta_correo_svc.imaplib.IMAP4_SSL')
    def test_fallo_de_conexion_no_propaga_excepcion(self, mock_imap_cls):
        mock_imap_cls.side_effect = OSError('sin conexión')

        procesar_bandeja_entrada()  # no debe lanzar

    @patch('facturas.services.ingesta_correo_svc.registrar_factura_xml')
    @patch('facturas.services.ingesta_correo_svc.imaplib.IMAP4_SSL')
    def test_un_correo_con_error_no_detiene_el_resto_y_cierra_conexion(self, mock_imap_cls, mock_registrar):
        mock_registrar.return_value = {'num': 1, 'mensaje': 'ok', 'advertencias': []}
        mock_conexion = MagicMock()
        mock_imap_cls.return_value = mock_conexion
        mock_conexion.search.return_value = ('OK', [b'1 2'])

        def fetch_side_effect(id_correo, *args, **kwargs):
            if id_correo == b'1':
                raise OSError('fallo leyendo el correo')
            return ('OK', [(b'2 (RFC822 {123}', _construir_correo())])

        mock_conexion.fetch.side_effect = fetch_side_effect

        procesar_bandeja_entrada()

        mock_registrar.assert_called_once_with(b'<xml/>')
        mock_conexion.close.assert_called_once()
        mock_conexion.logout.assert_called_once()

    @patch('facturas.services.ingesta_correo_svc.registrar_factura_xml')
    @patch('facturas.services.ingesta_correo_svc.imaplib.IMAP4_SSL')
    def test_asunto_no_ascii_se_decodifica_antes_de_guardar_pendiente(self, mock_imap_cls, mock_registrar):
        mock_registrar.side_effect = CargaXmlError('Proveedor no registrado.', 400)
        mensaje = EmailMessage()
        mensaje['From'] = 'Proveedor Ejemplo <proveedor@ejemplo.com>'
        mensaje['Subject'] = 'Factura de agosto ñ'
        mensaje.set_content('Adjunto la factura.')
        mensaje.add_attachment(
            b'<xml/>', maintype='application', subtype='xml', filename='factura.xml',
        )
        _configurar_mock_imap(mock_imap_cls, mensaje.as_bytes())

        procesar_bandeja_entrada()

        pendientes = listar_xml_pendientes()
        self.assertEqual(pendientes[0]['asunto'], 'Factura de agosto ñ')

    @patch('facturas.services.ingesta_correo_svc.registrar_factura_xml')
    @patch('facturas.services.ingesta_correo_svc.imaplib.IMAP4_SSL')
    def test_motivo_error_largo_se_trunca_a_500_caracteres(self, mock_imap_cls, mock_registrar):
        mock_registrar.side_effect = CargaXmlError('X' * 600, 400)
        _configurar_mock_imap(mock_imap_cls, _construir_correo())

        procesar_bandeja_entrada()

        pendientes = listar_xml_pendientes()
        self.assertEqual(len(pendientes[0]['motivo_error']), 500)

    def test_extraer_adjuntos_xml_ignora_payload_none(self):
        parte_valida = MagicMock()
        parte_valida.get_filename.return_value = 'factura.xml'
        parte_valida.get_payload.return_value = b'<xml/>'

        parte_corrupta = MagicMock()
        parte_corrupta.get_filename.return_value = 'corrupto.xml'
        parte_corrupta.get_payload.return_value = None

        mensaje = MagicMock()
        mensaje.walk.return_value = [parte_valida, parte_corrupta]

        self.assertEqual(_extraer_adjuntos_xml(mensaje), [b'<xml/>'])
