from decimal import Decimal

from django.db import connection


class AutorizarService:

    @staticmethod
    def autorizar_factura(num_factura):
        with connection.cursor() as cursor:
            query = """
                UPDATE factura
                SET estado = 'AUT'
                WHERE num = %s
                RETURNING num, estado;
            """
            cursor.execute(query, [num_factura])

            fila = cursor.fetchone()
            if fila is None:
                return None

            columns = [col[0] for col in cursor.description]
            return dict(zip(columns, fila))


class RechazarService:

    @staticmethod
    def rechazar_factura(num_factura):
        with connection.cursor() as cursor:
            query = """
                UPDATE factura
                SET estado = 'REA'
                WHERE num = %s
                RETURNING num, estado;
            """
            cursor.execute(query, [num_factura])

            fila = cursor.fetchone()
            if fila is None:
                return None

            columns = [col[0] for col in cursor.description]
            return dict(zip(columns, fila))


class PagoError(Exception):
    """Error de negocio con código HTTP asociado, mismo patrón que CargaXmlError."""

    def __init__(self, mensaje, status=400):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.status = status


class PagoService:

    @staticmethod
    def registrar_pago(facturas, fecha, monto_pagado, cuenta, archivo_bytes, archivo_tipo):
        """
        Aplica un comprobante de pago a una o varias facturas 'Autorizada' del
        mismo proveedor. El monto del comprobante debe coincidir exactamente
        con la suma de los totales de las facturas seleccionadas (no se admite
        remanente sin asignar). Lanza PagoError (con .status) si alguna
        validación falla; no escribe nada en la BD en ese caso.
        """
        if not facturas:
            raise PagoError('Debes seleccionar al menos una factura.', 400)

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
        if suma_totales != monto_decimal:
            raise PagoError(
                f'El monto del comprobante (${monto_decimal}) no coincide con la suma de las '
                f'facturas seleccionadas (${suma_totales}).',
                400,
            )

        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO comp_pago (fecha, monto_pagado, cuenta, archivo, archivo_tipo)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING num;
                """,
                [fecha, monto_decimal, cuenta, archivo_bytes, archivo_tipo],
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
            columnas = [col[0] for col in cursor.description]
            return [dict(zip(columnas, fila)) for fila in cursor.fetchall()]