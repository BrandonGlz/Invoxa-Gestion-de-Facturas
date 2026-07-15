from django.http import HttpResponse
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from ..services import obtener_xlsx_reporte


class DescargaReporteView(APIView):
    def get(self, request, num):
        xlsx_bytes = obtener_xlsx_reporte(num)

        if xlsx_bytes is None:
            return Response(
                {'error': 'Este reporte no tiene archivo disponible.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        respuesta = HttpResponse(
            xlsx_bytes,
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        respuesta['Content-Disposition'] = f'attachment; filename="reporte_{num}.xlsx"'
        return respuesta
