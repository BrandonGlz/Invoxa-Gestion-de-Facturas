from django.http import HttpResponse
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from ..services import obtener_comprobante_factura


class DescargaComprobanteFacturaView(APIView):
    """
    Devuelve el archivo del comprobante de pago asociado a una factura.
    GET /api/facturas/<num>/descargar-comprobante/

    Códigos:
      200 - archivo devuelto con su Content-Type original y Content-Disposition attachment
      404 - la factura no existe o no tiene comprobante asignado
    """

    def get(self, request, num):
        resultado = obtener_comprobante_factura(num)

        if resultado is None:
            return Response(
                {'error': 'Esta factura no tiene comprobante de pago disponible.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        archivo_bytes, archivo_tipo = resultado
        extension = archivo_tipo.split('/')[-1] if archivo_tipo else 'bin'

        respuesta = HttpResponse(archivo_bytes, content_type=archivo_tipo)
        respuesta['Content-Disposition'] = f'attachment; filename="comprobante_{num}.{extension}"'
        return respuesta
