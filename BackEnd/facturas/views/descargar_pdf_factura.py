from django.http import HttpResponse
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from ..services import obtener_pdf_factura


class DescargaPdfFacturaView(APIView):
    """
    Devuelve el PDF original de una factura como archivo descargable.
    GET /api/facturas/<num>/descargar-pdf/

    Códigos:
      200 - PDF devuelto como application/pdf con Content-Disposition attachment
      404 - factura no existe o no tiene PDF cargado
    """

    def get(self, request, num):
        pdf_bytes = obtener_pdf_factura(num)

        if pdf_bytes is None:
            return Response(
                {'error': 'Esta factura no tiene PDF disponible.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        respuesta = HttpResponse(pdf_bytes, content_type='application/pdf')
        respuesta['Content-Disposition'] = f'attachment; filename="factura_{num}.pdf"'
        return respuesta
