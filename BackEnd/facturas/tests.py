from decimal import Decimal
from email.message import EmailMessage
from unittest.mock import MagicMock, patch

from django.db import connection
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from core.models import EdoFactura, EdoProveedor, EdoUsuario, Factura, Persona, Proveedor, Rol, Usuario
from .services import PagoError, PagoService
from .services import (
    descartar_xml_pendiente,
    listar_xml_pendientes,
    obtener_xml_pendiente,
)
from .services.carga_xml_facturas_svc import CargaXmlError
from .services.ingesta_correo_svc import _extraer_adjuntos_xml, procesar_bandeja_entrada


class PagoServiceTests(TestCase):
    def setUp(self):
        EdoFactura.objects.create(codigo='AUT', descripcion='Autorizada')
        EdoFactura.objects.create(codigo='REC', descripcion='Recibida')
        EdoFactura.objects.create(codigo='PAG', descripcion='Pagada')
        EdoProveedor.objects.create(codigo='HAB', descripcion='Habilitado')
        EdoUsuario.objects.create(codigo='HAB', descripcion='Habilitado')
        Rol.objects.create(codigo='ADM', descripcion='Administrador')

        persona = Persona.objects.create(
            nombre_pila='Ana', prim_apell='Lopez', seg_apell='Diaz', correo='ana@test.com',
        )
        usuario = Usuario.objects.create(
            nombre='ana', contrasena='123', persona=persona, estado_id='HAB', rol_id='ADM',
        )

        self.proveedor_a = Proveedor.objects.create(
            nombre='Proveedor ABC', rfc='ABC010101AB1', usuario=usuario, estado_id='HAB',
        )
        self.proveedor_b = Proveedor.objects.create(
            nombre='Proveedor XYZ', rfc='XYZ010101AB1', usuario=usuario, estado_id='HAB',
        )

        self.factura_1 = Factura.objects.create(
            uuid='11111111-1111-1111-1111-111111111111', fecha_emision='2026-01-01',
            total=Decimal('100.00'), sub_total=Decimal('86.21'), iva=Decimal('13.79'),
            estado_id='AUT', proveedor=self.proveedor_a,
        )
        self.factura_2 = Factura.objects.create(
            uuid='22222222-2222-2222-2222-222222222222', fecha_emision='2026-01-02',
            total=Decimal('50.00'), sub_total=Decimal('43.10'), iva=Decimal('6.90'),
            estado_id='AUT', proveedor=self.proveedor_a,
        )
        self.factura_otro_proveedor = Factura.objects.create(
            uuid='33333333-3333-3333-3333-333333333333', fecha_emision='2026-01-03',
            total=Decimal('20.00'), sub_total=Decimal('17.24'), iva=Decimal('2.76'),
            estado_id='AUT', proveedor=self.proveedor_b,
        )
        self.factura_no_autorizada = Factura.objects.create(
            uuid='44444444-4444-4444-4444-444444444444', fecha_emision='2026-01-04',
            total=Decimal('30.00'), sub_total=Decimal('25.86'), iva=Decimal('4.14'),
            estado_id='REC', proveedor=self.proveedor_a,
        )

    def test_aplica_pago_a_una_sola_factura(self):
        resultado = PagoService.registrar_pago(
            [self.factura_1.num], '2026-02-01', Decimal('100.00'), '123456789012345678',
            b'contenido', 'application/pdf',
        )

        self.assertEqual(len(resultado), 1)
        self.assertEqual(resultado[0]['num'], self.factura_1.num)
        self.assertEqual(resultado[0]['estado'], 'PAG')
        self.assertIsNotNone(resultado[0]['comprobante'])

        self.factura_1.refresh_from_db()
        self.assertEqual(self.factura_1.estado_id, 'PAG')
        self.assertIsNotNone(self.factura_1.comprobante_id)

    def test_aplica_un_comprobante_a_varias_facturas_del_mismo_proveedor(self):
        resultado = PagoService.registrar_pago(
            [self.factura_1.num, self.factura_2.num], '2026-02-01', Decimal('150.00'),
            '123456789012345678', b'contenido', 'application/pdf',
        )

        self.assertEqual({fila['num'] for fila in resultado}, {self.factura_1.num, self.factura_2.num})
        comprobantes = {fila['comprobante'] for fila in resultado}
        self.assertEqual(len(comprobantes), 1)  # ambas facturas comparten el mismo comprobante

    def test_rechaza_si_el_monto_no_coincide_con_la_suma_de_facturas(self):
        with self.assertRaises(PagoError) as ctx:
            PagoService.registrar_pago(
                [self.factura_1.num, self.factura_2.num], '2026-02-01', Decimal('999.00'),
                '123456789012345678', b'contenido', 'application/pdf',
            )
        self.assertEqual(ctx.exception.status, 400)

    def test_rechaza_facturas_de_distinto_proveedor(self):
        with self.assertRaises(PagoError) as ctx:
            PagoService.registrar_pago(
                [self.factura_1.num, self.factura_otro_proveedor.num], '2026-02-01', Decimal('120.00'),
                '123456789012345678', b'contenido', 'application/pdf',
            )
        self.assertEqual(ctx.exception.status, 400)

    def test_rechaza_factura_que_no_esta_autorizada(self):
        with self.assertRaises(PagoError) as ctx:
            PagoService.registrar_pago(
                [self.factura_no_autorizada.num], '2026-02-01', Decimal('30.00'),
                '123456789012345678', b'contenido', 'application/pdf',
            )
        self.assertEqual(ctx.exception.status, 400)

    def test_rechaza_factura_inexistente(self):
        with self.assertRaises(PagoError) as ctx:
            PagoService.registrar_pago(
                [999999], '2026-02-01', Decimal('100.00'),
                '123456789012345678', b'contenido', 'application/pdf',
            )
        self.assertEqual(ctx.exception.status, 404)

    def test_rechaza_lista_de_facturas_vacia(self):
        with self.assertRaises(PagoError) as ctx:
            PagoService.registrar_pago(
                [], '2026-02-01', Decimal('100.00'),
                '123456789012345678', b'contenido', 'application/pdf',
            )
        self.assertEqual(ctx.exception.status, 400)
        self.assertEqual(ctx.exception.mensaje, 'Debes seleccionar al menos una factura.')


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
