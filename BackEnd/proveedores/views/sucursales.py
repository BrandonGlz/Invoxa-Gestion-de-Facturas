from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from core.permisos import RolRequeridoMixin
from core.utils.normalizacion import normalizar_rfc
from ..services import SucursalesService


class SucursalesView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL', 'GDA']

    CAMPOS_REQUERIDOS = ["nombre", "num_celular", "correo"]

    def get(self, request):
        try:
            resultado = SucursalesService.get_sucursales()
            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    def post(self, request):
        datos = request.data

        faltantes = [c for c in self.CAMPOS_REQUERIDOS if not str(datos.get(c) or '').strip()]
        if faltantes:
            return Response(
                {'error': f'Faltan los siguientes campos: {", ".join(faltantes)}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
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
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
