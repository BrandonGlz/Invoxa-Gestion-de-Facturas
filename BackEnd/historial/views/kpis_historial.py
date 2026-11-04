import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from ..services import HistorialKpiService
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class KpiHistorialView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL', 'GDA']

    def get(self, request):
        try:
            resultado = HistorialKpiService.get_kpi_historial()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[historial.kpis_historial] error interno no controlado')
