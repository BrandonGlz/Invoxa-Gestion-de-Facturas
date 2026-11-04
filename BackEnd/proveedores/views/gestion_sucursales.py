import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from core.utils.normalizacion import normalizar_rfc

from ..services import SucursalesService, GestionSucursalesService, SucursalError


CAMPOS_REQUERIDOS = ["nombre", "num_celular", "correo"]
from core.errores import respuesta_error_interno

logger = logging.getLogger(__name__)


class SucursalInsertView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM']

    def post(self, request):
        datos = request.data

        faltantes = [c for c in CAMPOS_REQUERIDOS if not str(datos.get(c) or '').strip()]
        if faltantes:
            return Response(
                {'error': f'Faltan los siguientes campos: {", ".join(faltantes)}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            # Reutiliza el alta que ya existe (SucursalesService.crear_sucursal),
            # el mismo que consume el modal de proveedores.
            num = SucursalesService.crear_sucursal(
                datos.get('nombre').strip(),
                normalizar_rfc(datos.get('rfc')) or None,
                datos.get('num_celular').strip(),
                datos.get('correo').strip(),
            )
            return Response(
                {'num': num, 'nombre': datos.get('nombre').strip()},
                status=status.HTTP_201_CREATED,
            )
        except Exception:
            return respuesta_error_interno(logger, '[proveedores.gestion_sucursales] error interno no controlado')


class SucursalUpdateView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL']

    def get(self, request, num):
        try:
            sucursal = GestionSucursalesService.obtener_sucursal(num)
            if sucursal is None:
                return Response({'error': 'La sucursal no existe.'}, status=status.HTTP_404_NOT_FOUND)
            return Response(sucursal, status=status.HTTP_200_OK)
        except Exception:
            return respuesta_error_interno(logger, '[proveedores.gestion_sucursales] error interno no controlado')

    def patch(self, request, num):
        datos = request.data

        faltantes = [c for c in CAMPOS_REQUERIDOS if not str(datos.get(c) or '').strip()]
        if faltantes:
            return Response(
                {'error': f'Faltan los siguientes campos: {", ".join(faltantes)}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            GestionSucursalesService.actualizar_sucursal(num, {
                'nombre': datos.get('nombre').strip(),
                'rfc': normalizar_rfc(datos.get('rfc')) or None,
                'num_celular': datos.get('num_celular').strip(),
                'correo': datos.get('correo').strip(),
            })
            return Response(
                {'num': num, 'mensaje': f'Sucursal {num} actualizada correctamente.'},
                status=status.HTTP_200_OK,
            )
        except SucursalError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except Exception:
            return respuesta_error_interno(logger, '[proveedores.gestion_sucursales] error interno no controlado')
