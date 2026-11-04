import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from ..services import SucursalesKpiService
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class KpiSucursalesView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL', 'GDA']

    def get(self, request):
        try:
            resultado = SucursalesKpiService.get_kpis()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[proveedores.kpis_sucursales] error interno no controlado')
