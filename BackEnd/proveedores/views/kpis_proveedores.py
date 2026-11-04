import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from ..services import ProveedoresKpiService
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class KpiProveedoresView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL', 'GDA']

    def get(self, request):
        try:
            resultado = ProveedoresKpiService.get_kpi_proveedores()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[proveedores.kpis_proveedores] error interno no controlado')
