from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from ..services import AutorizarService, RechazarService, PagoService
from historial.services import HistorialMovimientoService


class AutorizarFacturaView(APIView):
    def patch(self, request):
        num_factura = request.data.get("num")

        if num_factura in (None, ""):
            return Response(
                {'error': 'Falta el número de factura'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            resultado = AutorizarService.autorizar_factura(num_factura)

            if resultado is None:
                return Response(
                    {'error': f'No se encontró la factura {num_factura}'},
                    status=status.HTTP_404_NOT_FOUND
                )

            HistorialMovimientoService.registrar_movimiento(
                'AUT', 'Factura autorizada para realizar pago',
                num_factura, request.data.get('num_usuario'),
            )

            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class RechazarFacturaView(APIView):
    def patch(self, request):
        num_factura = request.data.get("num")

        if num_factura in (None, ""):
            return Response(
                {'error': 'Falta el número de factura'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            resultado = RechazarService.rechazar_factura(num_factura)

            if resultado is None:
                return Response(
                    {'error': f'No se encontró la factura {num_factura}'},
                    status=status.HTTP_404_NOT_FOUND
                )

            HistorialMovimientoService.registrar_movimiento(
                'REA', 'Factura rechazada',
                num_factura, request.data.get('num_usuario'),
            )

            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class PagoFacturaView(APIView):
    def patch(self, request):
        datos = request.data
        num_factura = datos.get("num")

        faltantes = [c for c in ("num", "fecha", "monto_pagado", "cuenta") if datos.get(c) in (None, "")]
        if faltantes:
            return Response(
                {'error': f'Faltan los siguientes campos: {", ".join(faltantes)}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            resultado = PagoService.registrar_pago(
                num_factura, datos.get("fecha"), datos.get("monto_pagado"), datos.get("cuenta"),
            )

            if resultado is None:
                return Response(
                    {'error': f'No se encontró la factura {num_factura}'},
                    status=status.HTTP_404_NOT_FOUND
                )

            HistorialMovimientoService.registrar_movimiento(
                'PAG', 'Comprobante de pago cargado al sistema',
                num_factura, datos.get('num_usuario'),
            )

            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)