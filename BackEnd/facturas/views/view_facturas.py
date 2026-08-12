from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from core.utils.paginacion import PaginacionInvalida, leer_parametros_paginacion
from ..services import FacturasService


class FacturasView(RolRequeridoMixin, APIView):
    """
    Listado paginado de facturas.
    GET /api/facturas/?pagina=1&tamano_pagina=50
    """

    def get(self, request):
        try:
            pagina, tamano_pagina = leer_parametros_paginacion(request)
        except PaginacionInvalida as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            resultado = FacturasService.get_facturas(pagina, tamano_pagina)
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class FacturaDetalleView(RolRequeridoMixin, APIView):
    """
    Detalle completo de una factura para el modal de "ver factura".
    GET /api/facturas/<num>/

    Códigos:
      200 - detalle de la factura (encabezado + emisor + conceptos + banderas)
      404 - la factura no existe
    """

    def get(self, request, num):
        try:
            detalle = FacturasService.get_factura_detalle(num)
            if detalle is None:
                return Response(
                    {'error': 'La factura no existe.'},
                    status=status.HTTP_404_NOT_FOUND,
                )
            return Response(detalle, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
