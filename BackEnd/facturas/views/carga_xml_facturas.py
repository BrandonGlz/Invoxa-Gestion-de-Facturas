import logging

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser
from core.permisos import RolRequeridoMixin

from ..services import registrar_factura_xml, CargaXmlError
from historial.services import HistorialMovimientoService

logger = logging.getLogger(__name__)


class CargaFacturaXmlView(RolRequeridoMixin, APIView):
    """
    Carga manual de una factura a partir de un CFDI (XML).
    POST /facturas/cargar-xml/  (multipart/form-data)

    Procesa solo el primer archivo recibido; si llegan varios, ignora el resto.
    En esta fase solo se aceptan archivos XML.

    Códigos:
      201 - factura creada
      400 - no se recibió archivo / no es XML / XML inválido /
            sin conceptos / proveedor no registrado / RFC receptor incorrecto
      500 - error inesperado
    """

    roles_permitidos = ['ADM', 'GGL', 'GDA']
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        archivos = list(request.FILES.values())
        if not archivos:
            return Response(
                {'error': 'No se recibió ningún archivo.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Solo el primer archivo; el resto se ignora.
        archivo = archivos[0]

        if not (archivo.name or '').lower().endswith('.xml'):
            return Response(
                {'error': 'Solo se aceptan archivos XML en esta fase.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        xml_bytes = archivo.read()

        try:
            resultado = registrar_factura_xml(xml_bytes)
            HistorialMovimientoService.registrar_movimiento(
                'REC', 'Factura registrada mediante carga de XML',
                resultado['num'], request.data.get('num_usuario'),
            )
            return Response(resultado, status=status.HTTP_201_CREATED)
        except CargaXmlError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except Exception:
            logger.exception('[facturas.carga_xml] Error inesperado procesando carga manual de XML.')
            return Response(
                {'error': 'No se pudo procesar el archivo por un error interno. Contacta a soporte si se repite.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
