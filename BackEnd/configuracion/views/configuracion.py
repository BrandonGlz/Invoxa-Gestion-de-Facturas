import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from core.permisos import RolRequeridoMixin
from ..services import ConfiguracionService
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class ConfiguracionView(RolRequeridoMixin, APIView):
    """
    GET   /api/configuracion/  -> parámetros globales del sistema.
    PATCH /api/configuracion/  -> actualiza los campos presentes en el body.

    El perfil fiscal (razón social, RFC, moneda, plazos) es sensible: solo el
    administrador lo lee y modifica.
    """
    roles_permitidos = ['ADM']
    """
    GET   /api/configuracion/  -> parámetros globales del sistema.
    PATCH /api/configuracion/  -> actualiza los campos presentes en el body.
    """

    def get(self, request):
        try:
            datos = ConfiguracionService.obtener_configuracion()
            if datos is None:
                return Response(
                    {'error': 'No hay configuración registrada.'},
                    status=status.HTTP_404_NOT_FOUND,
                )
            return Response(datos, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[configuracion.configuracion] error interno no controlado')

    def patch(self, request):
        try:
            datos = ConfiguracionService.actualizar_configuracion(request.data)
            if datos is None:
                return Response(
                    {'error': 'No hay configuración registrada.'},
                    status=status.HTTP_404_NOT_FOUND,
                )
            return Response(datos, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[configuracion.configuracion] error interno no controlado')
