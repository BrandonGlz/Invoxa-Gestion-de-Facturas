import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from ..services import ProveedoresService
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class ProveedoresListView(RolRequeridoMixin, APIView):
    def get(self, request):
        try:
            resultado = ProveedoresService.get_list_proveedores()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[proveedores.proveedores] error interno no controlado')
