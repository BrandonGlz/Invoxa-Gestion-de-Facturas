from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin

from core.utils.archivos import respuesta_archivo
from notificaciones.services import crear_notificacion
from ..services import obtener_pdf_factura


class DescargaPdfFacturaView(RolRequeridoMixin, APIView):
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

        crear_notificacion(
            'DESCARGA', 'Archivo descargado',
            f'Se descargó el PDF de la factura {num}.', 'facturas', num,
            num_usuario=request.session.get('num'),
        )

        return respuesta_archivo(pdf_bytes, 'application/pdf', f'factura_{num}.pdf')
