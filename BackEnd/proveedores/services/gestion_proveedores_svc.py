from django.db import connection


class ProveedorError(Exception):
    def __init__(self, mensaje, status=400):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.status = status


class GestionProveedoresService:
    @staticmethod
    def obtener_proveedor(num_proveedor):
        with connection.cursor() as cursor:
            cursor.execute(
                'SELECT num, nombre, rfc, estado, sucursal FROM proveedor WHERE num = %s',
                [num_proveedor],
            )
            fila = cursor.fetchone()
            if fila is None:
                return None
            columnas = [col[0] for col in cursor.description]
            proveedor = dict(zip(columnas, fila))

            cursor.execute(
                'SELECT correo FROM contacto WHERE proveedor = %s ORDER BY num',
                [num_proveedor],
            )
            proveedor['contactos'] = [fila[0] for fila in cursor.fetchall()]

        return proveedor

    @staticmethod
    def _reemplazar_contactos(cursor, num_proveedor, contactos):
        cursor.execute('DELETE FROM contacto WHERE proveedor = %s', [num_proveedor])
        if contactos:
            cursor.executemany(
                'INSERT INTO contacto (correo, proveedor) VALUES (%s, %s);',
                [(correo, num_proveedor) for correo in contactos],
            )

    @staticmethod
    def crear_proveedor(nombre, rfc, estado, sucursal, contactos, num_usuario):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                INSERT INTO proveedor (nombre, rfc, usuario, estado, sucursal)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING num;
                ''',
                [nombre, rfc, num_usuario, estado, sucursal],
            )
            num_proveedor = cursor.fetchone()[0]
            GestionProveedoresService._reemplazar_contactos(cursor, num_proveedor, contactos)

        return num_proveedor

    @staticmethod
    def actualizar_proveedor(num_proveedor, nombre, rfc, estado, sucursal, contactos):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                UPDATE proveedor
                SET nombre = %s, rfc = %s, estado = %s, sucursal = %s
                WHERE num = %s
                ''',
                [nombre, rfc, estado, sucursal, num_proveedor],
            )
            if cursor.rowcount == 0:
                raise ProveedorError('El proveedor no existe.', 404)
            GestionProveedoresService._reemplazar_contactos(cursor, num_proveedor, contactos)

        return num_proveedor
