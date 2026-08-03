import json
from decimal import Decimal, InvalidOperation

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser
from ..services import AutorizarService, RechazarService, PagoService, PagoError
from historial.services import HistorialMovimientoService


class AutorizarFacturaView(APIView):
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

            HistorialMovimientoService.registrar_movimiento(
                'AUT', 'Factura autorizada para realizar pago',
                num_factura, request.data.get('num_usuario'),
            )

            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class RechazarFacturaView(APIView):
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

            HistorialMovimientoService.registrar_movimiento(
                'REA', 'Factura rechazada',
                num_factura, request.data.get('num_usuario'),
            )

            return Response(resultado, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class PagoFacturaView(APIView):
    """
    Aplica un comprobante de pago a una o varias facturas 'Autorizada' del
    mismo proveedor. PATCH /api/facturas/pago/ (multipart/form-data).

    Campos esperados:
      facturas     - lista de números de factura, como JSON string (ej. "[1,2]")
      fecha        - fecha de pago (YYYY-MM-DD)
      monto_pagado - monto total del comprobante
      cuenta       - cuenta bancaria (18 dígitos)
      archivo      - el archivo del comprobante (imagen o PDF)
      num_usuario  - opcional, para el historial

    Códigos:
      200 - pago aplicado, devuelve la lista de facturas actualizadas
      400 - faltan campos / archivo / facturas inválidas / validación de negocio
      404 - alguna factura no existe
      500 - error inesperado
    """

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

        try:
            resultado = PagoService.registrar_pago(
                facturas, datos.get('fecha'), monto_pagado, datos.get('cuenta'),
                archivo.read(), archivo.content_type,
            )

            num_usuario = datos.get('num_usuario')
            for factura in resultado:
                HistorialMovimientoService.registrar_movimiento(
                    'PAG', 'Comprobante de pago cargado al sistema',
                    factura['num'], num_usuario,
                )

            return Response(resultado, status=status.HTTP_200_OK)
        except PagoError as e:
            return Response({'error': e.mensaje}, status=e.status)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)