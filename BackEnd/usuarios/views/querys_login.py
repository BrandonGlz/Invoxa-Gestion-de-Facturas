import logging

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.core.cache import cache
from django.core.mail import send_mail
from core.errores import respuesta_error_interno
from ..services import LoginService
import random

logger = logging.getLogger(__name__)

class LoginView(APIView):
    # Límite de peticiones más estricto para el endpoint de acceso (H6):
    # usa el scope 'acceso' (30/min por IP) contra fuerza bruta automatizada.
    # Complementa al bloqueo por intentos fallidos por usuario (M4).
    throttle_scope = 'acceso'

    def post(self, request):
        try:
            # Contrato de login unificado con el resto de la API: usuario/contrasena
            # (antes nombre/contraseña, con ñ). La columna de la BD sigue siendo
            # "contraseña" (create.sql); lo que cambió es el nombre del campo JSON.
            usuario = request.data.get('usuario')
            contrasena = request.data.get('contrasena')

            if not usuario or not contrasena:
                return Response({'error': 'Credenciales incompletas'}, status=status.HTTP_400_BAD_REQUEST)

            # Bloqueo por intentos (M4). Se resuelve el usuario antes de validar
            # credenciales porque el contador vive por num de usuario. Si el
            # usuario no existe no hay a quién bloquear y el flujo sigue igual
            # que siempre (responde 401 con credenciales inválidas).
            num_usuario_lookup = LoginService.resolver_num_por_nombre(usuario)
            if num_usuario_lookup is not None and LoginService.esta_bloqueado(num_usuario_lookup):
                return Response(
                    {'error': 'Demasiados intentos fallidos. Intenta de nuevo en unos minutos.'},
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )

            resultado = LoginService.validar_credenciales(usuario, contrasena)
            if resultado:
                if num_usuario_lookup is not None:
                    LoginService.resetear_intentos(num_usuario_lookup)
                LoginService.registrar_acceso(resultado[0]['num'])
                # Sesión real de Django: es la única fuente de verdad del rol
                # para el control de acceso (core/permisos.py). El objeto que
                # se devuelve al frontend es solo para pintar la UI.
                request.session['num'] = resultado[0]['num']
                request.session['rol_codigo'] = resultado[0]['rol_codigo']
                request.session['usuario'] = resultado[0]['usuario']
                return Response(resultado, status=status.HTTP_200_OK)

            if num_usuario_lookup is not None:
                LoginService.registrar_intento_fallido(num_usuario_lookup)

            # Credenciales inválidas o usuario inactivo: 401 explícito (antes
            # respondía 200 con lista vacía, antipatrón REST). El frontend
            # muestra el mismo mensaje de siempre, sin cambios visuales.
            return Response(
                {'error': 'Credenciales inválidas o usuario inactivo.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        except Exception:
            return respuesta_error_interno(logger, '[usuarios.querys_login] error interno en login')

class LogoutView(APIView):
    """
    Cierra la sesión de Django. No tiene service porque no hay SQL ni regla de
    negocio: es gestión de sesión del framework.
    POST /api/logout/
    """

    def post(self, request):
        request.session.flush()
        return Response({'mensaje': 'Sesión cerrada.'}, status=status.HTTP_200_OK)

class RecuperarContraView(APIView):
    # Endpoint de acceso público: mismo scope 'acceso' (30/min por IP) para
    # frenar disparo masivo de correos de recuperación (H6).
    throttle_scope = 'acceso'

    def post(self, request):
        try:
            correo = request.data.get('correo')
            
            if not correo:
                return Response({'error': 'El correo es obligatorio'}, status=status.HTTP_400_BAD_REQUEST)

            resultado = LoginService.validar_correo(correo)

            if resultado and len(resultado) > 0:
                # Generación de código numérico aleatorio de 5 dígitos
                codigo = str(random.randint(10000, 99999))
                
                # Almacenamiento en caché con llave única y expiración de 900 segundos
                cache.set(f'recuperacion_{correo}', codigo, timeout=900)

                try:
                    # Ejecución del protocolo SMTP de Django
                    send_mail(
                        subject='Código de Recuperación Invoxa',
                        message=f'Tu código de recuperación es: {codigo}',
                        from_email='no-reply@invoxa.com',
                        recipient_list=[correo],
                        fail_silently=False,
                    )
                    return Response(resultado, status=status.HTTP_200_OK)
                except Exception:
                    # H4: el detalle real del fallo SMTP solo al log del servidor.
                    logger.exception('[usuarios.querys_login] fallo al enviar el correo de recuperación')
                    return Response({'error': 'Fallo al enviar el correo'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            else:
                return Response(resultado, status=status.HTTP_200_OK)
                
        except Exception:
            return respuesta_error_interno(logger, '[usuarios.querys_login] error interno en recuperación de contraseña')