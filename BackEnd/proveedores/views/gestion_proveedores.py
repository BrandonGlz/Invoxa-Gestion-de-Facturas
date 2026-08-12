from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin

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


class ProveedorInsertView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM']

    def post(self, request):
        try:
            datos = _extraer_datos(request.data)

            num_usuario = request.data.get('num_usuario')
            if not num_usuario:
                raise ProveedorError('Falta num_usuario.', 400)

            num = GestionProveedoresService.crear_proveedor(
                datos['nombre'], datos['rfc'], datos['estado'], datos['sucursal'],
                datos['contactos'], int(num_usuario),
            )
            return Response(
                {'num': num, 'mensaje': f'Proveedor {num} creado correctamente.'},
                status=status.HTTP_201_CREATED,
            )
        except ProveedorError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except (TypeError, ValueError):
            return Response({'error': 'Datos inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class ProveedorUpdateView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL']

    def get(self, request, num):
        try:
            proveedor = GestionProveedoresService.obtener_proveedor(num)
            if proveedor is None:
                return Response({'error': 'El proveedor no existe.'}, status=status.HTTP_404_NOT_FOUND)
            return Response(proveedor, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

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
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
