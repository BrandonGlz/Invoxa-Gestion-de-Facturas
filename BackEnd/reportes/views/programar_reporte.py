from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin

from ..services import guardar_programacion, obtener_programacion_activa, GenerarReporteError


CAMPOS_REQUERIDOS = ["frecuencia", "hora", "proveedores", "num_usuario"]


def _validar_y_extraer(datos):
    faltantes = [c for c in CAMPOS_REQUERIDOS if datos.get(c) in (None, "", [])]
    if faltantes:
        raise GenerarReporteError(f'Faltan los siguientes campos: {", ".join(faltantes)}', 400)

    return {
        "frecuencia": str(datos.get("frecuencia")),
        "dia_semana": datos.get("dia_semana"),
        "hora": str(datos.get("hora")),
        "usuario": int(datos.get("num_usuario")),
        "proveedores": [int(p) for p in datos.get("proveedores")],
    }


class ProgramarReporteSistemaView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GDA']

    def get(self, request):
        programacion = obtener_programacion_activa('sistema')
        return Response(programacion, status=status.HTTP_200_OK)

    def post(self, request):
        try:
            datos = _validar_y_extraer(request.data)
            resultado = guardar_programacion(alcance='sistema', **datos)
            return Response(resultado, status=status.HTTP_201_CREATED)
        except GenerarReporteError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class ProgramarReportePersonalView(RolRequeridoMixin, APIView):
    def get(self, request):
        num_usuario = request.query_params.get('num_usuario')
        if not num_usuario:
            return Response({'error': 'Falta num_usuario.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            programacion = obtener_programacion_activa('personal', int(num_usuario))
        except (TypeError, ValueError):
            return Response({'error': 'num_usuario inválido.'}, status=status.HTTP_400_BAD_REQUEST)
        return Response(programacion, status=status.HTTP_200_OK)

    def post(self, request):
        try:
            datos = _validar_y_extraer(request.data)
            resultado = guardar_programacion(alcance='personal', **datos)
            return Response(resultado, status=status.HTTP_201_CREATED)
        except GenerarReporteError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
