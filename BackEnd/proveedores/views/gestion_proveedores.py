import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin, num_usuario_de_sesion

from ..services import GestionProveedoresService, ProveedorError


CAMPOS_REQUERIDOS = ["nombre", "rfc", "estado"]


def _extraer_datos(datos):
    faltantes = [c for c in CAMPOS_REQUERIDOS if not str(datos.get(c) or '').strip()]
    if faltantes:
        raise ProveedorError(f'Faltan los siguientes campos: {", ".join(faltantes)}', 400)

    contactos = datos.get('contactos') or []
    if not isinstance(contactos, list):
        raise ProveedorError('contactos debe ser una lista de correos.', 400)

    return {
        'nombre': datos.get('nombre').strip(),
        # El RFC se normaliza (mayúsculas + trim) en el service, junto al resto
        # de la validación de campos.
        'rfc': datos.get('rfc'),
        'estado': datos.get('estado').strip(),
        'sucursal': datos.get('sucursal') or None,
        'contactos': [c.strip() for c in contactos if str(c).strip()],
    }
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class ProveedorInsertView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM']

    def post(self, request):
        # H3: el usuario que queda registrado como quien dio de alta al
        # proveedor sale SIEMPRE de la sesión, nunca del cuerpo, para que nadie
        # cree un proveedor a nombre de otro. Se ignora cualquier num_usuario
        # que traiga el body. Va FUERA del try: el `except Exception` de abajo
        # convertiría el 401 de SesionRequerida en un 500.
        num_usuario = num_usuario_de_sesion(request)
        try:
            datos = _extraer_datos(request.data)

            num = GestionProveedoresService.crear_proveedor(
                datos['nombre'], datos['rfc'], datos['estado'], datos['sucursal'],
                datos['contactos'], num_usuario,
            )
            return Response(
                {'num': num, 'mensaje': f'Proveedor {num} creado correctamente.'},
                status=status.HTTP_201_CREATED,
            )
        except ProveedorError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return respuesta_error_interno(logger, '[proveedores.gestion_proveedores] error interno no controlado')


class ProveedorUpdateView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL']

    def get(self, request, num):
        try:
            proveedor = GestionProveedoresService.obtener_proveedor(num)
            if proveedor is None:
                return Response({'error': 'El proveedor no existe.'}, status=status.HTTP_404_NOT_FOUND)
            return Response(proveedor, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[proveedores.gestion_proveedores] error interno no controlado')

    def patch(self, request, num):
        try:
            datos = _extraer_datos(request.data)
            GestionProveedoresService.actualizar_proveedor(
                num, datos['nombre'], datos['rfc'], datos['estado'], datos['sucursal'], datos['contactos'],
                request.session.get('rol_codigo'),
            )
            return Response(
                {'num': num, 'mensaje': f'Proveedor {num} actualizado correctamente.'},
                status=status.HTTP_200_OK,
            )
        except ProveedorError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return respuesta_error_interno(logger, '[proveedores.gestion_proveedores] error interno no controlado')
