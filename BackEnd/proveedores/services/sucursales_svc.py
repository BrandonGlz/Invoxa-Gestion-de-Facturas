from django.db import connection

from core.utils.db import dictfetchall

class SucursalesService:
    @staticmethod
    def get_sucursales():
        with connection.cursor() as cursor:
            cursor.execute('SELECT num, nombre, rfc, num_celular, correo FROM sucursal ORDER BY nombre;')
            return dictfetchall(cursor)

    @staticmethod
    def crear_sucursal(nombre, rfc, num_celular, correo):
        with connection.cursor() as cursor:
            cursor.execute(
                'INSERT INTO sucursal (nombre, rfc, num_celular, correo) VALUES (%s,%s,%s,%s) RETURNING num;',
                [nombre, rfc, num_celular, correo],
            )
            return cursor.fetchone()[0]
