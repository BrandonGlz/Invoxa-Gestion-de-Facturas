from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from core.permisos import RolRequeridoMixin
from core.utils.archivos import respuesta_archivo
from ..services import insertos_svc, correos_svc

# Campos del log de correos que sí pueden ir al frontend (el XML va por su
# propio endpoint de descarga; los bytes no son serializables a JSON).
CAMPOS_CORREO_PUBLICOS = (
    'num', 'hora', 'perfil', 'alerta', 'proveedor', 'rfc', 'asunto',
    'destino', 'remitente', 'resultado', 'error', 'archivo',
)


class SimuladorIniciarView(RolRequeridoMixin, APIView):
    """Arranca el ciclo automático de insertos directos a la BD."""
    roles_permitidos = ['ADM']

    def post(self, request):
        return Response(insertos_svc.iniciar(), status=status.HTTP_200_OK)


class SimuladorDetenerView(RolRequeridoMixin, APIView):
    """Detiene el ciclo automático."""
    roles_permitidos = ['ADM']

    def post(self, request):
        return Response(insertos_svc.detener(), status=status.HTTP_200_OK)


class SimuladorEstadoView(RolRequeridoMixin, APIView):
    """Estado actual del simulador (activo, contadores, próxima tanda)."""

    def get(self, request):
        return Response(insertos_svc.estado(), status=status.HTTP_200_OK)


class SimuladorRegistrosInsertosView(RolRequeridoMixin, APIView):
    """Log en memoria de los insertos directos, más recientes primero.
    `?desde=<num>` devuelve solo los posteriores a ese num (búsqueda
    incremental para que la página no repinte filas)."""

    def get(self, request):
        desde = request.query_params.get('desde')
        if desde is not None:
            try:
                desde = int(desde)
            except ValueError:
                return Response(
                    {'error': 'El parámetro "desde" debe ser un número.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        return Response(
            insertos_svc.registros_insertos(desde=desde),
            status=status.HTTP_200_OK,
        )


class SimuladorRegistrosCorreosView(RolRequeridoMixin, APIView):
    """Log en memoria de los correos enviados, con la alerta de resultado
    esperado de cada perfil."""

    def get(self, request):
        desde = request.query_params.get('desde')
        if desde is not None:
            try:
                desde = int(desde)
            except ValueError:
                return Response(
                    {'error': 'El parámetro "desde" debe ser un número.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        publicos = []
        for entrada in insertos_svc.registros_correos(desde=desde):
            publicos.append({campo: entrada[campo] for campo in CAMPOS_CORREO_PUBLICOS})
        return Response(publicos, status=status.HTTP_200_OK)


class SimuladorEnviarCorreosView(RolRequeridoMixin, APIView):
    """Genera N XMLs (mezcla variada: bien hechas y mal hechas) y los envía
    por correo real al buzón de ingesta para probar la ingesta IMAP."""
    roles_permitidos = ['ADM']

    def post(self, request):
        cantidad = request.data.get('cantidad')
        if cantidad is None:
            return Response(
                {'error': 'El campo "cantidad" es obligatorio.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            cantidad = int(cantidad)
        except (TypeError, ValueError):
            return Response(
                {'error': 'El campo "cantidad" debe ser un número entero.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not 1 <= cantidad <= 20:
            return Response(
                {'error': 'La cantidad debe estar entre 1 y 20.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        lote = correos_svc.generar_y_enviar(cantidad)
        publicos = [{campo: entrada[campo] for campo in CAMPOS_CORREO_PUBLICOS} for entrada in lote]
        return Response(publicos, status=status.HTTP_200_OK)


class SimuladorGenerarXmlView(RolRequeridoMixin, APIView):
    """Genera N XMLs (mezcla variada de perfiles) SIN enviarlos por correo:
    solo quedan disponibles para descargar. Pensado para que el usuario los
    reenvíe a mano desde una cuenta real (potencialmente un contacto ya
    registrado de ese proveedor), y así probar la validación de remitente
    con un caso real -- algo que el envío automático (siempre desde la
    cuenta de ingesta, que no es contacto de nadie) no puede cubrir."""
    roles_permitidos = ['ADM']

    def post(self, request):
        cantidad = request.data.get('cantidad')
        if cantidad is None:
            return Response(
                {'error': 'El campo "cantidad" es obligatorio.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            cantidad = int(cantidad)
        except (TypeError, ValueError):
            return Response(
                {'error': 'El campo "cantidad" debe ser un número entero.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not 1 <= cantidad <= 20:
            return Response(
                {'error': 'La cantidad debe estar entre 1 y 20.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        lote = correos_svc.generar_para_descarga(cantidad)
        publicos = [{campo: entrada[campo] for campo in CAMPOS_CORREO_PUBLICOS} for entrada in lote]
        return Response(publicos, status=status.HTTP_200_OK)


class SimuladorDescargarCorreoView(RolRequeridoMixin, APIView):
    """Descarga el XML (aún no procesado por la ingesta) de un correo enviado."""
    roles_permitidos = ['ADM']

    def get(self, request, num):
        entrada = insertos_svc.buscar_correo(num)
        if entrada is None or entrada.get('xml') is None:
            return Response(
                {'error': 'Correo no encontrado o sin XML.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        return respuesta_archivo(
            entrada['xml'], 'application/xml', entrada.get('archivo', 'factura.xml'),
        )


class SimuladorSesionView(RolRequeridoMixin, APIView):
    """Devuelve la sesión actual (num, usuario, rol_codigo) directo de
    request.session, sin consultar la BD. Sirve para que el simulador,
    abierto en una pestaña nueva sin sessionStorage, pueda reconstruir
    quién es el usuario si la cookie de sesión del backend ya es válida
    (la cookie SÍ se comparte entre pestañas, a diferencia de
    sessionStorage, que es por pestaña). 401 automático (SesionRequerida,
    vía RolRequeridoMixin/TieneRolPermitido) si no hay sesión real."""

    def get(self, request):
        return Response({
            'num': request.session.get('num'),
            'usuario': request.session.get('usuario'),
            'rol_codigo': request.session.get('rol_codigo'),
        }, status=status.HTTP_200_OK)