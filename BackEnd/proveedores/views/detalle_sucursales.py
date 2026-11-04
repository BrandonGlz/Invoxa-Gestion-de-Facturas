import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from core.utils.paginacion import PaginacionInvalida, leer_parametros_paginacion
from ..services import SucursalesDetalleService
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class SucursalesDetalleListView(RolRequeridoMixin, APIView):
    """
    Listado paginado de sucursales.
    GET /api/sucursales/tabla/?pagina=1&tamano_pagina=50
    """

    roles_permitidos = ['ADM', 'GGL', 'GDA']

    def get(self, request):
        try:
            pagina, tamano_pagina = leer_parametros_paginacion(request)
        except PaginacionInvalida as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            resultado = SucursalesDetalleService.get_sucursales_detalle(pagina, tamano_pagina)
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[proveedores.detalle_sucursales] error interno no controlado')
