import logging
from django.http import HttpResponse
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin

from notificaciones.services import crear_notificacion
from ..services import descartar_xml_pendiente, listar_xml_pendientes, obtener_xml_pendiente
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class XmlPendientesListView(RolRequeridoMixin, APIView):
    """
    Lista los XML recibidos por correo que no se pudieron registrar
    automáticamente (estado='pendiente').
    GET /api/facturas/xml-pendientes/

    Códigos:
      200 - lista de pendientes (puede ser vacía)
    """

    roles_permitidos = ['ADM', 'GGL']

    def get(self, request):
        try:
            return Response(listar_xml_pendientes(), status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[facturas.xml_pendientes] error interno no controlado')


class DescargaXmlPendienteView(RolRequeridoMixin, APIView):
    """
    Devuelve el XML original como archivo descargable.
    GET /api/facturas/xml-pendientes/<num>/descargar/

    Códigos:
      200 - XML devuelto como application/xml
      404 - el pendiente no existe
    """

    roles_permitidos = ['ADM', 'GGL']

    def get(self, request, num):
        xml_bytes = obtener_xml_pendiente(num)

        if xml_bytes is None:
            return Response(
                {'error': 'Ese XML pendiente no existe.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        crear_notificacion(
            'DESCARGA', 'Archivo descargado',
            f'Se descargó el XML pendiente {num}.', 'pendientes', num,
            num_usuario=request.session.get('num'),
        )

        respuesta = HttpResponse(xml_bytes, content_type='application/xml')
        respuesta['Content-Disposition'] = f'attachment; filename="pendiente_{num}.xml"'
        return respuesta


class DescartarXmlPendienteView(RolRequeridoMixin, APIView):
    """
    Marca un pendiente como descartado (ya fue atendido manualmente).
    PATCH /api/facturas/xml-pendientes/<num>/descartar/

    Códigos:
      200 - descartado
      404 - no existe o ya estaba descartado
    """

    roles_permitidos = ['ADM', 'GGL']

    def patch(self, request, num):
        try:
            if not descartar_xml_pendiente(num):
                return Response(
                    {'error': 'Ese XML pendiente no existe o ya fue descartado.'},
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response({'mensaje': 'Pendiente descartado.'}, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[facturas.xml_pendientes] error interno no controlado')
