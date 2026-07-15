from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from ..services import PerfilService, PerfilError


class PerfilView(APIView):
    CAMPOS_REQUERIDOS = ["nombre_pila", "prim_apell", "seg_apell", "correo"]

    def get(self, request, num_usuario):
        try:
            perfil = PerfilService.obtener_perfil(num_usuario)
            if perfil is None:
                return Response({'error': 'El usuario no existe.'}, status=status.HTTP_404_NOT_FOUND)
            return Response(perfil, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    def patch(self, request, num_usuario):
        datos = request.data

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
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class ActualizarContrasenaPerfilView(APIView):
    def patch(self, request, num_usuario):
        contrasena_actual = request.data.get('contrasena_actual')
        contrasena_nueva = request.data.get('contrasena_nueva')

        if not contrasena_actual or not contrasena_nueva:
            return Response(
                {'error': 'Faltan la contraseña actual o la nueva.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            PerfilService.actualizar_contrasena(num_usuario, contrasena_actual, contrasena_nueva)
            return Response({'mensaje': 'Contraseña actualizada correctamente.'}, status=status.HTTP_200_OK)
        except PerfilError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
