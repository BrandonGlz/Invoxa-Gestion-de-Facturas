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


class PagoService:

    @staticmethod
    def registrar_pago(num_factura, fecha, monto_pagado, cuenta):
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO comp_pago (fecha, monto_pagado, cuenta)
                VALUES (%s, %s, %s)
                RETURNING num;
                """,
                [fecha, monto_pagado, cuenta],
            )
            num_comprobante = cursor.fetchone()[0]

            query = """
                UPDATE factura
                SET comprobante = %s, estado = 'PAG'
                WHERE num = %s
                RETURNING num, estado, comprobante;
            """
            cursor.execute(query, [num_comprobante, num_factura])

            fila = cursor.fetchone()
            if fila is None:
                return None

            columns = [col[0] for col in cursor.description]
            return dict(zip(columns, fila))