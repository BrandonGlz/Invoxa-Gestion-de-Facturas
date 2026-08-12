from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from core.utils.paginacion import PaginacionInvalida, leer_parametros_paginacion
from ..services import UsuariosDetalleService


class UsuariosDetalleListView(RolRequeridoMixin, APIView):
    """
    Listado paginado de usuarios.
    GET /api/usuarios/tabla/?pagina=1&tamano_pagina=50
    """

    roles_permitidos = ['ADM']

    def get(self, request):
        try:
            pagina, tamano_pagina = leer_parametros_paginacion(request)
        except PaginacionInvalida as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            resultado = UsuariosDetalleService.get_usuarios_detalle(pagina, tamano_pagina)
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
