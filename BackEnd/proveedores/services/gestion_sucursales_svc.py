from django.db import connection

from core.errores import ServiceError


class SucursalError(ServiceError):
    pass


class GestionSucursalesService:
    @staticmethod
    def obtener_sucursal(num):
        """Devuelve los 5 campos de la sucursal como dict, o None si no existe."""
        with connection.cursor() as cursor:
            cursor.execute(
                'SELECT num, nombre, rfc, num_celular, correo FROM sucursal WHERE num = %s',
                [num],
            )
            fila = cursor.fetchone()
            if fila is None:
                return None
            columnas = [col[0] for col in cursor.description]
            return dict(zip(columnas, fila))

    @staticmethod
    def actualizar_sucursal(num, datos):
        """
        Actualiza los 5 campos de la sucursal vía sp_actualizar_sucursal. El SP
        lanza una excepción si la sucursal no existe; se traduce a SucursalError
        (404) para que la view responda un 404 en vez de un 500.
        """
        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    'CALL sp_actualizar_sucursal(%s, %s, %s, %s, %s);',
                    [
                        num,
                        datos.get('nombre'),
                        datos.get('rfc'),
                        datos.get('num_celular'),
                        datos.get('correo'),
                    ],
                )
        except Exception as exc:
            # El SP hace RAISE EXCEPTION cuando la sucursal no existe.
            if 'no existe' in str(exc):
                raise SucursalError('La sucursal no existe.', 404) from exc
            raise
        return num
