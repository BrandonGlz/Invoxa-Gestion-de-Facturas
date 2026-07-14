from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from ..services import FacturasService  

class FacturasView(APIView):
    def get(self, request):
        try:
            resultado = FacturasService.get_facturas()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        
class ProveedoresListView(APIView):
    def get(self, request):
        try:
            resultado = FacturasService.get_list_proveedores()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class FacturaDetalleView(APIView):
    """
    Detalle completo de una factura para el modal de "ver factura".
    GET /api/facturas/<num>/

    Códigos:
      200 - detalle de la factura (encabezado + emisor + conceptos + banderas)
      404 - la factura no existe
    """

    def get(self, request, num):
        try:
            detalle = FacturasService.get_factura_detalle(num)
            if detalle is None:
                return Response(
                    {'error': 'La factura no existe.'},
                    status=status.HTTP_404_NOT_FOUND,
                )
            return Response(detalle, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
