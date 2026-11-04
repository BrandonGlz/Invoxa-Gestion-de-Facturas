import logging

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.core.cache import cache
from core.errores import MENSAJE_ERROR_INTERNO
from ..services import RecuperarService
import hmac

logger = logging.getLogger(__name__)

# A7: el flujo de recuperación es legítimamente sin sesión (el usuario olvidó
# su contraseña), pero no puede permitir fuerza bruta sobre el código de 5
# dígitos: se limita el número de intentos por correo y se compara el código
# en tiempo constante.
MAX_INTENTOS_RECUPERACION = 5

class ActualizarContraView(APIView):
    # Endpoint de acceso público: scope 'acceso' (30/min por IP) para frenar
    # el barrido automatizado del código de 5 dígitos (H6). Complementa al
    # contador de intentos por correo de este mismo flujo (A7).
    throttle_scope = 'acceso'

    def post(self, request):
        try:
            correo = request.data.get('correo')
            codigo = request.data.get('codigo')
            nueva_contra = request.data.get('nuevaContra')

            if not all([correo, codigo, nueva_contra]):
                return Response({'exito': False, 'mensaje': 'Datos incompletos.'}, status=status.HTTP_400_BAD_REQUEST)

            # Bloqueo por intentos fallidos (contador en servidor, no en cookie).
            clave_intentos = f'recuperacion_intentos_{correo}'
            intentos = cache.get(clave_intentos, 0)
            if intentos >= MAX_INTENTOS_RECUPERACION:
                return Response({'exito': False, 'mensaje': 'Demasiados intentos. Solicita un nuevo código.'}, status=status.HTTP_429_TOO_MANY_REQUESTS)

            # Validar código desde el caché
            codigo_guardado = cache.get(f'recuperacion_{correo}')
            if not codigo_guardado or not hmac.compare_digest(str(codigo_guardado), str(codigo)):
                cache.set(clave_intentos, intentos + 1, timeout=900)
                return Response({'exito': False, 'mensaje': 'Código incorrecto o expirado.'}, status=status.HTTP_401_UNAUTHORIZED)

            # Obtener usuario
            usuario_data = RecuperarService.obtener_usuario_por_correo(correo)

            if usuario_data:
                num_usuario = usuario_data[0]['num_usuario']
                RecuperarService.actualizar_contrasena(num_usuario, nueva_contra)

                # Limpiar caché tras éxito
                cache.delete(f'recuperacion_{correo}')
                cache.delete(clave_intentos)
                return Response({'exito': True, 'mensaje': 'Contraseña actualizada.'}, status=status.HTTP_200_OK)
            else:
                return Response({'exito': False, 'mensaje': 'Usuario no encontrado.'}, status=status.HTTP_404_NOT_FOUND)

        except Exception:
            # H4: el detalle real se registra en el log del servidor; al cliente
            # solo le llega un mensaje genérico. Se conserva la forma de respuesta
            # {'exito': False, 'mensaje': ...} que espera este flujo.
            logger.exception('[usuarios.updates_login] error interno al actualizar contraseña')
            return Response(
                {'exito': False, 'mensaje': MENSAJE_ERROR_INTERNO},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )