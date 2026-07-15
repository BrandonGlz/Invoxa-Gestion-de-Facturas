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