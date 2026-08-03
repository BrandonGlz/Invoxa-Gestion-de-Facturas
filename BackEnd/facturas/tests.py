from decimal import Decimal

from django.test import TestCase

from core.models import EdoFactura, EdoProveedor, EdoUsuario, Factura, Persona, Proveedor, Rol, Usuario
from .services import PagoError, PagoService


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
