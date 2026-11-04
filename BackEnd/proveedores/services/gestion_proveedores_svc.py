from django.db import connection

from core.errores import ServiceError
from core.utils.normalizacion import normalizar_rfc
from core.utils.validacion import limpiar_texto


class ProveedorError(ServiceError):
    pass


# Topes reales de las columnas en create.sql: PROVEEDOR.nombre VARCHAR(50) y
# CONTACTO.correo VARCHAR(50).
MAX_LEN_NOMBRE = 50
MAX_LEN_CORREO = 50


def _validar_nombre(nombre):
    """Nombre del proveedor, ya normalizado. Lo que venga vacío es error de
    negocio: la columna es NOT NULL."""
    try:
        limpio = limpiar_texto(nombre, max_len=MAX_LEN_NOMBRE, campo='nombre')
    except ValueError as exc:
        raise ProveedorError(str(exc), 400) from exc
    if limpio is None:
        raise ProveedorError('El nombre del proveedor no puede estar vacío.', 400)
    return limpio


def _validar_contactos(contactos):
    """Correos de contacto, ya normalizados. Los que quedan vacíos se
    descartan; los inválidos cortan la operación."""
    limpios = []
    for correo in contactos or []:
        try:
            limpio = limpiar_texto(correo, max_len=MAX_LEN_CORREO, campo='contacto')
        except ValueError as exc:
            raise ProveedorError(str(exc), 400) from exc
        if limpio is not None:
            limpios.append(limpio)
    return limpios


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
        nombre = _validar_nombre(nombre)
        rfc = normalizar_rfc(rfc)
        contactos = _validar_contactos(contactos)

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
    def actualizar_proveedor(num_proveedor, nombre, rfc, estado, sucursal, contactos, rol):
        """
        Solo el rol 'ADM' puede modificar nombre/RFC/estado/sucursal. Los demás
        roles autorizados (GGL) únicamente reemplazan los contactos: lo que
        manden en esos cuatro campos se descarta y se conserva lo de la BD.
        """
        # Los contactos sí los toca cualquier rol autorizado, así que se validan
        # siempre; el nombre solo cuando de verdad se va a escribir (para ADM),
        # porque en el otro camino sale de la BD y ya está persistido.
        contactos = _validar_contactos(contactos)

        with connection.cursor() as cursor:
            if rol != 'ADM':
                cursor.execute(
                    'SELECT nombre, rfc, estado, sucursal FROM proveedor WHERE num = %s',
                    [num_proveedor],
                )
                fila = cursor.fetchone()
                if fila is None:
                    raise ProveedorError('El proveedor no existe.', 404)
                nombre, rfc, estado, sucursal = fila
            else:
                nombre = _validar_nombre(nombre)
                rfc = normalizar_rfc(rfc)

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
