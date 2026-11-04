import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin

from ..services import obtener_vista_previa_reporte
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class VistaPreviaReporteView(RolRequeridoMixin, APIView):
    """
    Vista previa del .xlsx de un reporte como tabla, sin descargar el archivo.
    GET /api/reportes/<num>/vista-previa/

    Mismo criterio de permisos que DescargaReporteView (roles_permitidos = None:
    basta sesión válida).

    Códigos:
      200 - {'nombre', 'encabezados', 'filas', 'total_filas', 'truncado'}
      404 - el reporte no existe o no tiene archivo
    """

    roles_permitidos = None

    def get(self, request, num):
        try:
            vista_previa = obtener_vista_previa_reporte(num)
            if vista_previa is None:
                return Response(
                    {'error': 'Este reporte no existe o no tiene archivo disponible.'},
                    status=status.HTTP_404_NOT_FOUND,
                )
            return Response(vista_previa, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[reportes.vista_previa_reporte] error interno no controlado')
