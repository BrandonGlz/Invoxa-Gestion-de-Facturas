from decimal import Decimal

from django.db import connection

from core.errors import ServiceError
from core.utils.db import dictfetchall
from core.utils.validacion import limpiar_texto


class AutorizarService:

    @staticmethod
    def autorizar_factura(num_factura):
        with connection.cursor() as cursor:
            # Se lee el estado actual antes del UPDATE: una factura ya pagada no
            # puede regresar a 'AUT'. El resto de transiciones no se restringe.
            cursor.execute("SELECT estado FROM factura WHERE num = %s", [num_factura])
            fila_actual = cursor.fetchone()
            if fila_actual is None:
                return None
            if fila_actual[0] == 'PAG':
                raise ServiceError('No se puede autorizar una factura que ya fue pagada.', 400)

            query = """
                UPDATE factura
                SET estado = 'AUT'
                WHERE num = %s
                RETURNING num, estado;
            """
            cursor.execute(query, [num_factura])

            fila = cursor.fetchone()
            columns = [col[0] for col in cursor.description]
            return dict(zip(columns, fila))


class RechazarService:

    @staticmethod
    def rechazar_factura(num_factura):
        with connection.cursor() as cursor:
            # Mismo criterio que al autorizar: lo ya pagado no se revierte.
            cursor.execute("SELECT estado FROM factura WHERE num = %s", [num_factura])
            fila_actual = cursor.fetchone()
            if fila_actual is None:
                return None
            if fila_actual[0] == 'PAG':
                raise ServiceError('No se puede rechazar una factura que ya fue pagada.', 400)

            query = """
                UPDATE factura
                SET estado = 'REA'
                WHERE num = %s
                RETURNING num, estado;
            """
            cursor.execute(query, [num_factura])

            fila = cursor.fetchone()
            columns = [col[0] for col in cursor.description]
            return dict(zip(columns, fila))


class PagoError(ServiceError):
    """Error de negocio con código HTTP asociado, mismo patrón que CargaXmlError."""
    pass


# comp_pago.justificacion es TEXT (sin tope en el esquema), pero es una nota
# corta del pago: se le pone un tope propio para que un pegado accidental de
# miles de caracteres no acabe en la BD.
MAX_LEN_JUSTIFICACION = 1000


class PagoService:

    @staticmethod
    def registrar_pago(facturas, fecha, monto_pagado, cuenta, archivo_bytes, archivo_tipo,
                       num_usuario=None, justificacion=None):
        """
        Aplica un comprobante de pago a una o varias facturas 'Autorizada' del
        mismo proveedor. El monto del comprobante normalmente debe coincidir
        exactamente con la suma de los totales de las facturas seleccionadas,
        pero se admite una diferencia si viene una justificación: en ese caso
        se guarda en COMP_PAGO junto con el usuario que cargó el comprobante.
        Sin justificación, la diferencia se sigue rechazando. Lanza PagoError
        (con .status) si alguna validación falla; no escribe nada en la BD en
        ese caso.
        """
        if not facturas:
            raise PagoError('Debes seleccionar al menos una factura.', 400)

        # Un comprobante sin contenido dejaría la factura en 'PAG' con un archivo
        # que después no se puede descargar; se rechaza antes de tocar la BD.
        if not archivo_bytes:
            raise PagoError('El comprobante de pago no puede estar vacío.', 400)

        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT num, proveedor, estado, total FROM factura WHERE num = ANY(%s)",
                [facturas],
            )
            filas = cursor.fetchall()

        encontradas = {fila[0] for fila in filas}
        faltantes = set(facturas) - encontradas
        if faltantes:
            raise PagoError(
                f"No se encontraron las siguientes facturas: {', '.join(str(n) for n in sorted(faltantes))}",
                404,
            )

        proveedores = {fila[1] for fila in filas}
        if len(proveedores) > 1:
            raise PagoError('Todas las facturas deben pertenecer al mismo proveedor.', 400)

        no_autorizadas = [fila[0] for fila in filas if fila[2] != 'AUT']
        if no_autorizadas:
            raise PagoError(
                f"Las siguientes facturas no están autorizadas: "
                f"{', '.join(str(n) for n in no_autorizadas)}",
                400,
            )

        suma_totales = sum((fila[3] for fila in filas), Decimal('0'))
        monto_decimal = Decimal(str(monto_pagado))
        # La presencia de justificación es la señal de "monto distinto aceptado";
        # sin ella, la diferencia se rechaza igual que antes. Es texto libre que
        # captura el usuario, así que pasa por limpiar_texto antes de guardarse.
        try:
            justificacion_limpia = limpiar_texto(
                justificacion, max_len=MAX_LEN_JUSTIFICACION, campo='justificacion',
            )
        except ValueError as exc:
            raise PagoError(str(exc), 400) from exc
        if suma_totales != monto_decimal and not justificacion_limpia:
            raise PagoError(
                f'El monto del comprobante (${monto_decimal}) no coincide con la suma de las '
                f'facturas seleccionadas (${suma_totales}). Debes justificar la diferencia.',
                400,
            )

        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO comp_pago (fecha, monto_pagado, cuenta, archivo, archivo_tipo, num_usuario, justificacion)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                RETURNING num;
                """,
                [fecha, monto_decimal, cuenta, archivo_bytes, archivo_tipo, num_usuario, justificacion_limpia],
            )
            num_comprobante = cursor.fetchone()[0]

            cursor.execute(
                """
                UPDATE factura
                SET comprobante = %s, estado = 'PAG'
                WHERE num = ANY(%s)
                RETURNING num, estado, comprobante;
                """,
                [num_comprobante, facturas],
            )
            return dictfetchall(cursor)