from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from ..services import SpFacturasService


CAMPOS_REQUERIDOS = [
    "descripcion",
    "fecha_emision",
    "precio_unitario",
    "cantidad",
    "tasa_iva",
    "limite_pago",
    "proveedor",
]

class SpFacturasView(APIView):
    def post(self, request):
        datos = request.data

        faltantes = [campo for campo in CAMPOS_REQUERIDOS if datos.get(campo) in (None, "")]
        if faltantes:
            return Response(
                {'error': f'Faltan los siguientes campos: {", ".join(faltantes)}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            resultado = SpFacturasService.crear_factura(datos)
            return Response(resultado, status=status.HTTP_201_CREATED)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)