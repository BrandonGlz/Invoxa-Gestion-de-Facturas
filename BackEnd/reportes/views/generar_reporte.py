import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin, num_usuario_de_sesion

from ..services import generar_reporte_sistema, generar_reporte_personal, GenerarReporteError


# `num_usuario` NO está aquí a propósito: no es un campo que el cliente deba
# mandar, sale de la sesión (ver `num_usuario_de_sesion`). Si siguiera siendo
# requerido, un cliente que dejara de enviarlo recibiría un 400 injustificado.
CAMPOS_REQUERIDOS = [
    "frecuencia",
    "dia_desde",
    "mes_desde",
    "dia_hasta",
    "mes_hasta",
    "proveedores",
]


def _validar_y_extraer(datos, num_usuario):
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
        "num_usuario": num_usuario,
    }
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class GenerarReporteSistemaView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GDA']

    def post(self, request):
        # H3: el usuario al que se le atribuye el reporte sale SIEMPRE de la
        # sesión, nunca del cuerpo, para que nadie genere un reporte a nombre
        # de otro. Se ignora cualquier num_usuario que traiga el body.
        # Va FUERA del try: el `except Exception` de abajo convertiría el 401
        # de SesionRequerida en un 500.
        num_usuario = num_usuario_de_sesion(request)
        try:
            datos = _validar_y_extraer(request.data, num_usuario)
            resultado = generar_reporte_sistema(**datos)
            return Response(resultado, status=status.HTTP_201_CREATED)
        except GenerarReporteError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return respuesta_error_interno(logger, '[reportes.generar_reporte] error interno no controlado')


class GenerarReportePersonalView(RolRequeridoMixin, APIView):
    def post(self, request):
        # H3: el usuario dueño del reporte sale SIEMPRE de la sesión, nunca del
        # cuerpo. Se ignora cualquier num_usuario que traiga el body. Va FUERA
        # del try por lo mismo que en la vista de sistema.
        num_usuario = num_usuario_de_sesion(request)
        try:
            datos = _validar_y_extraer(request.data, num_usuario)
            resultado = generar_reporte_personal(**datos)
            return Response(resultado, status=status.HTTP_201_CREATED)
        except GenerarReporteError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return respuesta_error_interno(logger, '[reportes.generar_reporte] error interno no controlado')
