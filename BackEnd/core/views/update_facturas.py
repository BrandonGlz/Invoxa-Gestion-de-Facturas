from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from ..services import AutorizarService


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

            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)