from django.db import connection

class SucursalesService:
    @staticmethod
    def get_sucursales():
        with connection.cursor() as cursor:
            cursor.execute('SELECT num, nombre, rfc, num_celular, correo FROM sucursal ORDER BY nombre;')
            columns = [col[0] for col in cursor.description]
            return [dict(zip(columns, row)) for row in cursor.fetchall()]

    @staticmethod
    def crear_sucursal(nombre, rfc, num_celular, correo):
        with connection.cursor() as cursor:
            cursor.execute(
                'INSERT INTO sucursal (nombre, rfc, num_celular, correo) VALUES (%s,%s,%s,%s) RETURNING num;',
                [nombre, rfc, num_celular, correo],
            )
            return cursor.fetchone()[0]
