from rest_framework.views import APIView
from rest_framework.response import Response
from core.permisos import RolRequeridoMixin

from ..services import obtener_notificaciones, marcar_leidas


class NotificacionesListView(RolRequeridoMixin, APIView):
    """GET /api/notificaciones/ — lista del usuario logueado, leído de la sesión
    (nunca del body/URL, a diferencia de otros endpoints del proyecto donde
    num_usuario sí viaja desde el cliente — backlog conocido documentado en
    ACTIVIDAD.md que aquí se evita a propósito)."""

    def get(self, request):
        num_usuario = request.session.get('num')
        return Response(obtener_notificaciones(num_usuario))


class MarcarLeidasNotificacionesView(RolRequeridoMixin, APIView):
    """PATCH /api/notificaciones/leidas/ — body opcional {"num": <num_notificacion>}.
    Sin 'num' marca todas las no leídas del usuario en sesión."""

    def patch(self, request):
        num_usuario = request.session.get('num')
        marcar_leidas(num_usuario, request.data.get('num'))
        return Response({'mensaje': 'Notificaciones actualizadas.'})
