from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from core.utils.archivos import respuesta_archivo
from ..services import obtener_xml_factura


class DescargaXmlFacturaView(APIView):
    """
    Devuelve el XML original (CFDI) de una factura como archivo descargable.
    GET /api/facturas/<num>/descargar-xml/

    Códigos:
      200 - XML devuelto como application/xml con Content-Disposition attachment
      404 - factura no existe o no tiene XML cargado
    """

    def get(self, request, num):
        xml_bytes = obtener_xml_factura(num)

        if xml_bytes is None:
            return Response(
                {'error': 'Esta factura no tiene XML disponible.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        return respuesta_archivo(xml_bytes, 'application/xml', f'factura_{num}.xml')
