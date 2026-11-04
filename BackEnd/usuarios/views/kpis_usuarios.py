import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from ..services import UsuariosKpiService
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class KpiUsuariosView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM']

    def get(self, request):
        try:
            resultado = UsuariosKpiService.get_kpi_usuarios()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[usuarios.kpis_usuarios] error interno no controlado')
