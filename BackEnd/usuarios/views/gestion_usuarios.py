import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin

from ..services import GestionUsuariosService, UsuarioError
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class PersonaInsertView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM']

    def post(self, request):
        try:
            datos = request.data
            faltantes = [c for c in ('nombre_pila', 'prim_apell', 'seg_apell', 'correo') if not str(datos.get(c) or '').strip()]
            if faltantes:
                raise UsuarioError(f'Faltan los siguientes campos: {", ".join(faltantes)}', 400)

            num_persona = GestionUsuariosService.crear_persona(
                datos['nombre_pila'].strip(), datos['prim_apell'].strip(),
                datos['seg_apell'].strip(), datos['correo'].strip(),
            )
            return Response({'num_persona': num_persona}, status=status.HTTP_201_CREATED)
        except UsuarioError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except Exception:
            return respuesta_error_interno(logger, '[usuarios.gestion_usuarios] error interno no controlado')


class UsuarioInsertView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM']

    def post(self, request):
        try:
            datos = request.data
            num_persona = datos.get('num_persona')
            rol = str(datos.get('rol') or '').strip()
            estado = str(datos.get('estado') or '').strip()
            contrasena = str(datos.get('contrasena') or '').strip()

            faltantes = [
                nombre for nombre, valor in (
                    ('num_persona', num_persona), ('rol', rol), ('estado', estado), ('contrasena', contrasena),
                ) if not valor
            ]
            if faltantes:
                raise UsuarioError(f'Faltan los siguientes campos: {", ".join(faltantes)}', 400)

            resultado = GestionUsuariosService.crear_usuario(int(num_persona), rol, estado, contrasena)
            return Response(
                {**resultado, 'mensaje': f'Usuario {resultado["nombre_usuario"]} creado correctamente.'},
                status=status.HTTP_201_CREATED,
            )
        except UsuarioError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return respuesta_error_interno(logger, '[usuarios.gestion_usuarios] error interno no controlado')


class UsuarioUpdateView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM']

    def get(self, request, num):
        try:
            usuario = GestionUsuariosService.obtener_usuario(num)
            if usuario is None:
                return Response({'error': 'El usuario no existe.'}, status=status.HTTP_404_NOT_FOUND)
            return Response(usuario, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[usuarios.gestion_usuarios] error interno no controlado')

    def patch(self, request, num):
        try:
            datos = request.data
            faltantes = [c for c in ('nombre_pila', 'prim_apell', 'seg_apell', 'correo', 'rol', 'estado') if not str(datos.get(c) or '').strip()]
            if faltantes:
                raise UsuarioError(f'Faltan los siguientes campos: {", ".join(faltantes)}', 400)

            GestionUsuariosService.actualizar_usuario(
                num, datos['nombre_pila'].strip(), datos['prim_apell'].strip(),
                datos['seg_apell'].strip(), datos['correo'].strip(),
                datos['rol'].strip(), datos['estado'].strip(),
                str(datos.get('contrasena') or '').strip() or None,
                str(datos.get('contrasena_actual') or '').strip() or None,
            )
            return Response({'num': num, 'mensaje': 'Usuario actualizado correctamente.'}, status=status.HTTP_200_OK)
        except UsuarioError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return respuesta_error_interno(logger, '[usuarios.gestion_usuarios] error interno no controlado')
