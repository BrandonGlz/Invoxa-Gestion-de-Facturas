import logging
import json
from decimal import Decimal, InvalidOperation

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser
from core.errores import ServiceError
from core.permisos import RolRequeridoMixin
from core.errores import respuesta_error_interno
from ..services import AutorizarService, RechazarService, PagoService, PagoError
from historial.services import HistorialMovimientoService
from notificaciones.services import crear_notificacion

logger = logging.getLogger(__name__)

# Tope de bytes para el archivo del comprobante de pago. Es forma del request
# (se valida en la view), no regla de negocio. 10 MB cubre un PDF o una foto del
# comprobante con holgura.
MAX_BYTES_COMPROBANTE = 10 * 1024 * 1024  # 10 MB


class AutorizarFacturaView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL', 'GDA']

    def patch(self, request):
        num_factura = request.data.get("num")

        if num_factura in (None, ""):
            return Response(
                {'error': 'Falta el número de factura'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            resultado = AutorizarService.autorizar_factura(num_factura)

            if resultado is None:
                return Response(
                    {'error': f'No se encontró la factura {num_factura}'},
                    status=status.HTTP_404_NOT_FOUND
                )

            # H3: el usuario que audita el movimiento sale SIEMPRE de la sesión,
            # nunca del cuerpo, para que nadie registre una acción a nombre de
            # otro. Se ignora cualquier num_usuario que traiga el body.
            HistorialMovimientoService.registrar_movimiento(
                'AUT', 'Factura autorizada para realizar pago',
                num_factura, request.session.get('num'),
            )

            crear_notificacion(
                'AUT', 'Factura autorizada',
                f'La factura {num_factura} fue autorizada.',
                'facturas', num_factura, roles=['ADM', 'CPP'],
            )

            return Response(resultado, status=status.HTTP_200_OK)
        except ServiceError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except Exception:
            return respuesta_error_interno(logger, '[facturas.update_facturas] error interno no controlado')


class RechazarFacturaView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL']

    def patch(self, request):
        num_factura = request.data.get("num")

        if num_factura in (None, ""):
            return Response(
                {'error': 'Falta el número de factura'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            resultado = RechazarService.rechazar_factura(num_factura)

            if resultado is None:
                return Response(
                    {'error': f'No se encontró la factura {num_factura}'},
                    status=status.HTTP_404_NOT_FOUND
                )

            # H3: el usuario que audita el movimiento sale SIEMPRE de la sesión,
            # nunca del cuerpo, para que nadie registre una acción a nombre de
            # otro. Se ignora cualquier num_usuario que traiga el body.
            HistorialMovimientoService.registrar_movimiento(
                'REA', 'Factura rechazada',
                num_factura, request.session.get('num'),
            )

            crear_notificacion(
                'REA', 'Factura rechazada',
                f'La factura {num_factura} fue rechazada.',
                'facturas', num_factura, roles=['ADM', 'CPP'],
            )

            return Response(resultado, status=status.HTTP_200_OK)
        except ServiceError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except Exception:
            return respuesta_error_interno(logger, '[facturas.update_facturas] error interno no controlado')


class PagoFacturaView(RolRequeridoMixin, APIView):
    """
    Aplica un comprobante de pago a una o varias facturas 'Autorizada' del
    mismo proveedor. PATCH /api/facturas/pago/ (multipart/form-data).

    Campos esperados:
      facturas     - lista de números de factura, como JSON string (ej. "[1,2]")
      fecha        - fecha de pago (YYYY-MM-DD)
      monto_pagado - monto total del comprobante
      cuenta       - cuenta bancaria (18 dígitos)
      archivo      - el archivo del comprobante (imagen o PDF)
      num_usuario  - opcional, para el historial y para guardar quién capturó el comprobante
      justificacion - opcional; obligatoria solo si el monto no cuadra con las facturas

    Códigos:
      200 - pago aplicado, devuelve la lista de facturas actualizadas
      400 - faltan campos / archivo / facturas inválidas / archivo excede el
            tamaño máximo (10 MB) / tipo de archivo no permitido / validación
            de negocio
      404 - alguna factura no existe
      500 - error inesperado
    """

    roles_permitidos = ['ADM', 'CPP']
    parser_classes = [MultiPartParser, FormParser]

    def patch(self, request):
        datos = request.data

        faltantes = [c for c in ("facturas", "fecha", "monto_pagado", "cuenta") if not datos.get(c)]
        if faltantes:
            return Response(
                {'error': f'Faltan los siguientes campos: {", ".join(faltantes)}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        archivo = request.FILES.get('archivo')
        if archivo is None:
            return Response(
                {'error': 'Falta el archivo del comprobante.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Se valida el tamaño ANTES de leer el archivo a memoria: un envío enorme
        # se rechaza sin cargar todos sus bytes en el proceso.
        if archivo.size > MAX_BYTES_COMPROBANTE:
            return Response(
                {'error': 'El archivo excede el tamaño máximo permitido (10 MB).'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            facturas = json.loads(datos.get('facturas'))
        except (TypeError, ValueError):
            return Response(
                {'error': 'El campo facturas debe ser una lista de números en formato JSON.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not isinstance(facturas, list) or not facturas or not all(isinstance(n, int) for n in facturas):
            return Response(
                {'error': 'facturas debe ser una lista con al menos un número de factura.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            monto_pagado = Decimal(str(datos.get('monto_pagado')))
        except InvalidOperation:
            return Response(
                {'error': 'monto_pagado debe ser un número válido.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # H3: el usuario que captura el comprobante (comp_pago.num_usuario) y el
        # que audita el movimiento salen SIEMPRE de la sesión, nunca del cuerpo,
        # para que nadie registre un pago a nombre de otro. Se ignora cualquier
        # num_usuario que traiga el body. Ya viene como int de la sesión, así que
        # no hace falta convertir de texto.
        num_usuario = request.session.get('num')
        justificacion = datos.get('justificacion')

        try:
            resultado = PagoService.registrar_pago(
                facturas, datos.get('fecha'), monto_pagado, datos.get('cuenta'),
                archivo.read(), archivo.content_type,
                num_usuario, justificacion,
            )

            for factura in resultado:
                HistorialMovimientoService.registrar_movimiento(
                    'PAG', 'Comprobante de pago cargado al sistema',
                    factura['num'], num_usuario,
                )
                crear_notificacion(
                    'PAG', 'Factura pagada',
                    f'La factura {factura["num"]} fue pagada.',
                    'facturas', factura['num'], roles=['ADM', 'GGL', 'GDA'],
                )

            return Response(resultado, status=status.HTTP_200_OK)
        except PagoError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except Exception:
            return respuesta_error_interno(logger, '[facturas.update_facturas] error interno no controlado')