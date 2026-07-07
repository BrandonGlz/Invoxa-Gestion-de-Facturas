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
