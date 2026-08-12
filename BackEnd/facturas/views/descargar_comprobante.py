from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin

from core.utils.archivos import respuesta_archivo
from notificaciones.services import crear_notificacion
from ..services import obtener_comprobante_factura


class DescargaComprobanteFacturaView(RolRequeridoMixin, APIView):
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
        # El or 'bin' final cubre el archivo_tipo mal formado (ej. termina en '/'),
        # que dejaba el nombre del archivo sin extensión.
        extension = (archivo_tipo.split('/')[-1] if archivo_tipo else '') or 'bin'

        crear_notificacion(
            'DESCARGA', 'Archivo descargado',
            f'Se descargó el comprobante de pago de la factura {num}.', 'facturas', num,
            num_usuario=request.session.get('num'),
        )

        return respuesta_archivo(archivo_bytes, archivo_tipo, f'comprobante_{num}.{extension}')
