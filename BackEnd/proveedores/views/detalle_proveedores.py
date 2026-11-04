import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from core.utils.paginacion import PaginacionInvalida, leer_parametros_paginacion
from ..services import ProveedoresDetalleService
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class ProveedoresDetalleListView(RolRequeridoMixin, APIView):
    """
    Listado paginado de proveedores.
    GET /api/proveedores/tabla/?pagina=1&tamano_pagina=50
    """

    roles_permitidos = ['ADM', 'GGL', 'GDA']

    def get(self, request):
        try:
            pagina, tamano_pagina = leer_parametros_paginacion(request)
        except PaginacionInvalida as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            resultado = ProveedoresDetalleService.get_proveedores_detalle(pagina, tamano_pagina)
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[proveedores.detalle_proveedores] error interno no controlado')
