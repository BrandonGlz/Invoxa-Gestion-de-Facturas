from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from ..services import ProveedoresKpiService


class KpiProveedoresView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL', 'GDA']

    def get(self, request):
        try:
            resultado = ProveedoresKpiService.get_kpi_proveedores()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
