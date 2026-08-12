from django.http import HttpResponse
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from core.permisos import RolRequeridoMixin

from notificaciones.services import crear_notificacion
from ..services import obtener_reporte_archivo


class DescargaReporteView(RolRequeridoMixin, APIView):
    def get(self, request, num):
        reporte = obtener_reporte_archivo(num)

        if reporte is None or reporte['xlsx'] is None:
            return Response(
                {'error': 'Este reporte no tiene archivo disponible.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        # A14: tener sesion no basta para bajar cualquier reporte. Un reporte
        # personal solo lo baja su dueño; uno de sistema, los mismos roles que
        # pueden generarlo (ver GenerarReporteSistemaView).
        if reporte['nombre'].endswith('-personal'):
            if reporte['usuario'] != request.session.get('num'):
                raise PermissionDenied('No tienes permiso para descargar este reporte.')
        elif reporte['nombre'].endswith('-sistema'):
            if request.session.get('rol_codigo') not in ('ADM', 'GDA'):
                raise PermissionDenied('No tienes permiso para descargar este reporte.')

        crear_notificacion(
            'DESCARGA', 'Archivo descargado',
            f'Se descargó el reporte {num}.', 'reportes', num,
            num_usuario=request.session.get('num'),
        )

        respuesta = HttpResponse(
            reporte['xlsx'],
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        respuesta['Content-Disposition'] = f'attachment; filename="reporte_{num}.xlsx"'
        return respuesta
