from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin

from ..services import generar_reporte_sistema, generar_reporte_personal, GenerarReporteError


CAMPOS_REQUERIDOS = [
    "frecuencia",
    "dia_desde",
    "mes_desde",
    "dia_hasta",
    "mes_hasta",
    "proveedores",
    "num_usuario",
]


def _validar_y_extraer(datos):
    faltantes = [c for c in CAMPOS_REQUERIDOS if datos.get(c) in (None, "", [])]
    if faltantes:
        raise GenerarReporteError(f'Faltan los siguientes campos: {", ".join(faltantes)}', 400)

    return {
        "frecuencia": str(datos.get("frecuencia")),
        "dia_desde": int(datos.get("dia_desde")),
        "mes_desde": int(datos.get("mes_desde")),
        "dia_hasta": int(datos.get("dia_hasta")),
        "mes_hasta": int(datos.get("mes_hasta")),
        "proveedores": [int(p) for p in datos.get("proveedores")],
        "num_usuario": int(datos.get("num_usuario")),
    }


class GenerarReporteSistemaView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GDA']

    def post(self, request):
        try:
            datos = _validar_y_extraer(request.data)
            resultado = generar_reporte_sistema(**datos)
            return Response(resultado, status=status.HTTP_201_CREATED)
        except GenerarReporteError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class GenerarReportePersonalView(RolRequeridoMixin, APIView):
    def post(self, request):
        try:
            datos = _validar_y_extraer(request.data)
            resultado = generar_reporte_personal(**datos)
            return Response(resultado, status=status.HTTP_201_CREATED)
        except GenerarReporteError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
