"""
Control de acceso por roles (RBAC) para las APIView del proyecto.

La sesión la crea `LoginView` (guarda `num`, `rol_codigo` y `usuario` en
`request.session`); aquí solo se lee. No se registra como permiso global en
`REST_FRAMEWORK`: cada vista que deba protegerse hereda `RolRequeridoMixin`.
"""

from rest_framework import status
from rest_framework.permissions import BasePermission
from rest_framework.exceptions import APIException, PermissionDenied

# Códigos de la tabla ROL: Administrador, Gerente general, Gerente de área y
# Cuentas por pagar. Un usuario tiene un único rol (columna usuario.rol).
ROLES_VALIDOS = {'ADM', 'GGL', 'GDA', 'CPP'}


class SesionRequerida(APIException):
    """
    Falta de sesión => 401, para que el frontend pueda distinguir "no has
    iniciado sesión" (redirigir al login) de "tu rol no alcanza" (403).

    No se usa el NotAuthenticated de DRF a propósito: APIView.handle_exception
    degrada NotAuthenticated a 403 cuando get_authenticate_header() devuelve
    None, que es justo el caso aquí (el primer authenticator por defecto es
    SessionAuthentication, que no aporta cabecera WWW-Authenticate). Heredar de
    APIException evita esa degradación sin tener que tocar REST_FRAMEWORK.
    """

    status_code = status.HTTP_401_UNAUTHORIZED
    default_detail = 'No hay una sesión activa. Inicia sesión de nuevo.'


class TieneRolPermitido(BasePermission):
    """
    Exige sesión activa (request.session['rol_codigo'], seteada en el login).
    Sin sesión válida => 401 (SesionRequerida).
    Con sesión pero rol fuera de view.roles_permitidos => 403 (PermissionDenied).
    roles_permitidos = None (default) = cualquier rol válido, solo exige login.
    """

    def has_permission(self, request, view):
        rol = request.session.get('rol_codigo')
        if not rol or rol not in ROLES_VALIDOS:
            raise SesionRequerida()

        roles_permitidos = getattr(view, 'roles_permitidos', None)
        if roles_permitidos is not None and rol not in roles_permitidos:
            raise PermissionDenied('No tienes permiso para realizar esta acción.')

        return True


class RolRequeridoMixin:
    """
    Mixin para APIView. Uso:
        class AutorizarFacturaView(RolRequeridoMixin, APIView):
            roles_permitidos = ['ADM', 'GGL', 'GDA']

    Dejar roles_permitidos sin definir (None, el default) exige solo sesión
    activa, sin restringir por rol específico — para endpoints iguales para
    los 4 roles (Dashboard, lectura de Facturas, Perfil, etc.).
    """

    roles_permitidos = None
    permission_classes = [TieneRolPermitido]
