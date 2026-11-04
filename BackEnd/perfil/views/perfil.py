import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin

from ..services import PerfilService, PerfilError
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class PerfilView(RolRequeridoMixin, APIView):
    CAMPOS_REQUERIDOS = ["nombre_pila", "prim_apell", "seg_apell", "correo"]

    # C2: el num_usuario viaja en la URL solo por compatibilidad de ruta; el
    # único identificador de autoridad es la sesión. Ignorar el de la URL
    # impide que un usuario toque el perfil de otro (IDOR).
    def _num_usuario_de_sesion(self, request):
        return request.session.get('num')

    def get(self, request, num_usuario=None):
        num_usuario = self._num_usuario_de_sesion(request)
        if num_usuario is None:
            return Response({'error': 'No hay una sesión activa.'}, status=status.HTTP_401_UNAUTHORIZED)
        try:
            perfil = PerfilService.obtener_perfil(num_usuario)
            if perfil is None:
                return Response({'error': 'El usuario no existe.'}, status=status.HTTP_404_NOT_FOUND)
            return Response(perfil, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[perfil.perfil] error interno no controlado')

    def patch(self, request, num_usuario=None):
        datos = request.data
        num_usuario = self._num_usuario_de_sesion(request)
        if num_usuario is None:
            return Response({'error': 'No hay una sesión activa.'}, status=status.HTTP_401_UNAUTHORIZED)

        faltantes = [campo for campo in self.CAMPOS_REQUERIDOS if not str(datos.get(campo) or '').strip()]
        if faltantes:
            return Response(
                {'error': f'Faltan los siguientes campos: {", ".join(faltantes)}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            perfil = PerfilService.actualizar_datos_personales(
                num_usuario,
                datos.get('nombre_pila').strip(),
                datos.get('prim_apell').strip(),
                datos.get('seg_apell').strip(),
                datos.get('correo').strip(),
            )
            return Response(perfil, status=status.HTTP_200_OK)
        except PerfilError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except Exception:
            return respuesta_error_interno(logger, '[perfil.perfil] error interno no controlado')


class ActualizarContrasenaPerfilView(RolRequeridoMixin, APIView):
    def patch(self, request, num_usuario=None):
        # Mismo criterio anti-IDOR que PerfilView (C2/A6): el usuario editado
        # es siempre el de la sesión, nunca el de la URL.
        num_usuario = request.session.get('num')
        if num_usuario is None:
            return Response({'error': 'No hay una sesión activa.'}, status=status.HTTP_401_UNAUTHORIZED)

        # A6: los datos van en el cuerpo de la petición, nunca en la URL.
        contrasena_actual = request.data.get('contrasena_actual')
        contrasena_nueva = request.data.get('contrasena_nueva')

        if not contrasena_actual or not contrasena_nueva:
            return Response(
                {'error': 'Faltan la contraseña actual o la nueva.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            PerfilService.actualizar_contrasena(num_usuario, contrasena_actual, contrasena_nueva)
            # M2: la sesion activa se invalida al cambiar la contraseña, para
            # obligar a entrar de nuevo con la nueva.
            request.session.flush()
            return Response({'mensaje': 'Contraseña actualizada correctamente.'}, status=status.HTTP_200_OK)
        except PerfilError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except Exception:
            return respuesta_error_interno(logger, '[perfil.perfil] error interno no controlado')
