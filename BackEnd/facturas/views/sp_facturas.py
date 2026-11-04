import logging
from decimal import Decimal, InvalidOperation

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from core.errores import respuesta_error_interno
from ..services import SpFacturasService
from historial.services import HistorialMovimientoService

logger = logging.getLogger(__name__)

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
            # H3: el usuario que audita el movimiento se toma SIEMPRE de la
            # sesión, nunca del cuerpo, para que nadie registre una acción a
            # nombre de otro. Se ignora cualquier num_usuario que traiga el body.
            num_usuario = request.session.get('num')
            HistorialMovimientoService.registrar_movimiento(
                'REC', 'Factura registrada manualmente en el sistema',
                resultado['num'], num_usuario,
            )
            return Response(resultado, status=status.HTTP_201_CREATED)
        except Exception:
            return respuesta_error_interno(logger, '[facturas.sp_facturas] error interno no controlado')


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
        except Exception:
            return respuesta_error_interno(logger, '[facturas.sp_facturas] error interno no controlado')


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
        except Exception:
            return respuesta_error_interno(logger, '[facturas.sp_facturas] error interno no controlado')