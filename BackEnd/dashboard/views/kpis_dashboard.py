import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from ..services import KpiService  
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class KpiFacturasView(RolRequeridoMixin, APIView):
    def get(self, request):
        try:
            resultado = KpiService.get_kpi_facturas()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[dashboard.kpis_dashboard] error interno no controlado')

class GraficaBarrasView(RolRequeridoMixin, APIView):
    def get(self, request):
        try:
            resultado = KpiService.get_grafica_barras()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[dashboard.kpis_dashboard] error interno no controlado')

class GraficaPastelView(RolRequeridoMixin, APIView):
    def get(self, request):
        try:
            resultado = KpiService.get_grafica_pastel()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[dashboard.kpis_dashboard] error interno no controlado')