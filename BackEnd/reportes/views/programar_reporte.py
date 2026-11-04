import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin, num_usuario_de_sesion

from ..services import guardar_programacion, obtener_programacion_activa, GenerarReporteError


# `num_usuario` NO está aquí a propósito: no es un campo que el cliente deba
# mandar, sale de la sesión (ver `num_usuario_de_sesion`). Si siguiera siendo
# requerido, un cliente que dejara de enviarlo recibiría un 400 injustificado.
CAMPOS_REQUERIDOS = ["frecuencia", "hora", "proveedores"]


def _validar_y_extraer(datos, num_usuario):
    faltantes = [c for c in CAMPOS_REQUERIDOS if datos.get(c) in (None, "", [])]
    if faltantes:
        raise GenerarReporteError(f'Faltan los siguientes campos: {", ".join(faltantes)}', 400)

    return {
        "frecuencia": str(datos.get("frecuencia")),
        "dia_semana": datos.get("dia_semana"),
        "hora": str(datos.get("hora")),
        "usuario": num_usuario,
        "proveedores": [int(p) for p in datos.get("proveedores")],
    }
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class ProgramarReporteSistemaView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GDA']

    def get(self, request):
        programacion = obtener_programacion_activa('sistema')
        return Response(programacion, status=status.HTTP_200_OK)

    def post(self, request):
        # H3: el usuario al que se le atribuye la programación sale SIEMPRE de
        # la sesión, nunca del cuerpo, para que nadie programe un reporte a
        # nombre de otro. Se ignora cualquier num_usuario que traiga el body.
        # Va FUERA del try: el `except Exception` de abajo convertiría el 401
        # de SesionRequerida en un 500.
        num_usuario = num_usuario_de_sesion(request)
        try:
            datos = _validar_y_extraer(request.data, num_usuario)
            resultado = guardar_programacion(alcance='sistema', **datos)
            return Response(resultado, status=status.HTTP_201_CREATED)
        except GenerarReporteError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return respuesta_error_interno(logger, '[reportes.programar_reporte] error interno no controlado')


class ProgramarReportePersonalView(RolRequeridoMixin, APIView):
    def get(self, request):
        # H3: se consulta SIEMPRE la programación del usuario de la sesión. Se
        # ignora cualquier num_usuario que traiga el query string; si no,
        # bastaría con cambiar ese número para leer la programación de otro.
        num_usuario = num_usuario_de_sesion(request)
        programacion = obtener_programacion_activa('personal', num_usuario)
        return Response(programacion, status=status.HTTP_200_OK)

    def post(self, request):
        # H3: el usuario dueño de la programación sale SIEMPRE de la sesión,
        # nunca del cuerpo. Se ignora cualquier num_usuario que traiga el body.
        # Va FUERA del try por lo mismo que en la vista de sistema.
        num_usuario = num_usuario_de_sesion(request)
        try:
            datos = _validar_y_extraer(request.data, num_usuario)
            resultado = guardar_programacion(alcance='personal', **datos)
            return Response(resultado, status=status.HTTP_201_CREATED)
        except GenerarReporteError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return respuesta_error_interno(logger, '[reportes.programar_reporte] error interno no controlado')
