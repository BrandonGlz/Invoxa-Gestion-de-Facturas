from decimal import Decimal, InvalidOperation

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from ..services import SpFacturasService
from historial.services import HistorialMovimientoService


CAMPOS_REQUERIDOS = [
    "fecha_emision",
    "precio_unitario",
    "cantidad",
    "tasa_iva",
    "limite_pago",
    "proveedor",
]

class SpFacturasView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL', 'GDA']

    def post(self, request):
        datos = request.data

        faltantes = [campo for campo in CAMPOS_REQUERIDOS if datos.get(campo) in (None, "")]
        if faltantes:
            return Response(
                {'error': f'Faltan los siguientes campos: {", ".join(faltantes)}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            resultado = SpFacturasService.crear_factura(datos)
            HistorialMovimientoService.registrar_movimiento(
                'REC', 'Factura registrada manualmente en el sistema',
                resultado['num'], datos.get('num_usuario'),
            )
            return Response(resultado, status=status.HTTP_201_CREATED)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class ConceptoView(RolRequeridoMixin, APIView):
    """
    Alta de un concepto en el catálogo CONCEPTO.
    POST /facturas/conceptos/  { descripcion }
    """

    roles_permitidos = ['ADM', 'GGL', 'GDA']

    def post(self, request):
        descripcion = request.data.get("descripcion")

        if descripcion in (None, ""):
            return Response(
                {'error': 'Falta el campo descripcion'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            num_generado = SpFacturasService.crear_concepto(descripcion)
            return Response(
                {'num': num_generado, 'mensaje': f'Concepto {num_generado} insertado correctamente'},
                status=status.HTTP_201_CREATED,
            )
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class FacturaConceptoView(RolRequeridoMixin, APIView):
    """
    Asocia un concepto a una factura (detalle de línea) en FACTURA_CONCEPTO.
    POST /facturas/conceptos/asociar/  { factura, concepto, cantidad, precio_unitario }

    El subtotal de la línea (cantidad * precio_unitario) se calcula en el
    servidor; no se acepta del cliente para evitar inconsistencias.
    """

    roles_permitidos = ['ADM', 'GGL', 'GDA']

    CAMPOS_REQUERIDOS = ["factura", "concepto", "cantidad", "precio_unitario"]

    def post(self, request):
        datos = request.data

        faltantes = [campo for campo in self.CAMPOS_REQUERIDOS if datos.get(campo) in (None, "")]
        if faltantes:
            return Response(
                {'error': f'Faltan los siguientes campos: {", ".join(faltantes)}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            cantidad = int(datos.get("cantidad"))
            precio_unitario = Decimal(str(datos.get("precio_unitario")))
        except (TypeError, ValueError, InvalidOperation):
            return Response(
                {'error': 'cantidad o precio_unitario no son numéricos válidos'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            num_generado = SpFacturasService.insertar_factura_concepto(
                factura=datos.get("factura"),
                concepto=datos.get("concepto"),
                cantidad=cantidad,
                precio_unitario=precio_unitario,
                subtotal=precio_unitario * cantidad,
            )
            return Response(
                {'num': num_generado, 'mensaje': f'Concepto asociado a la factura correctamente'},
                status=status.HTTP_201_CREATED,
            )
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)