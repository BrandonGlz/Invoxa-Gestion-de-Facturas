import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from ..services import HistorialDetalleService
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class HistorialDetalleListView(RolRequeridoMixin, APIView):
    """
    Listado paginado del historial, por cursor de fecha (keyset).
    GET /api/historial/tabla/?fecha_cursor=<fecha del último movimiento visto>

    Sin `fecha_cursor` devuelve la primera página; el valor para pedir la
    siguiente viene en la respuesta, también como `fecha_cursor`.
    """

    roles_permitidos = ['ADM', 'GGL', 'GDA']

    def get(self, request):
        # Cadena vacía = sin cursor (primera página): el frontend manda el
        # parámetro siempre, con o sin valor.
        fecha_cursor = request.GET.get('fecha_cursor') or None

        try:
            resultado = HistorialDetalleService.get_actividad_reciente(fecha_cursor)
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[historial.detalle_historial] error interno no controlado')
