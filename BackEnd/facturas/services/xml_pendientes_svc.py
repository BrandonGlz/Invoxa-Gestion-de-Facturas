from django.db import connection


def listar_xml_pendientes():
    """
    Devuelve los XML de correo pendientes de revisión manual
    (estado='pendiente'), más recientes primero.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT num, remitente, asunto, fecha_recepcion, motivo_error
            FROM factura_xml_pendiente
            WHERE estado = 'pendiente'
            ORDER BY fecha_recepcion DESC
            """
        )
        columnas = [col[0] for col in cursor.description]
        filas = cursor.fetchall()

    return [dict(zip(columnas, fila)) for fila in filas]


def obtener_xml_pendiente(num):
    """
    Devuelve los bytes del XML original de un pendiente, o None si no existe.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT xml FROM factura_xml_pendiente WHERE num = %s",
            [num],
        )
        fila = cursor.fetchone()

    if fila is None:
        return None

    return bytes(fila[0])


def descartar_xml_pendiente(num):
    """
    Marca un pendiente como descartado. Devuelve True si existía y estaba
    pendiente, False si no (ya no existe o ya estaba descartado).
    """
    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE factura_xml_pendiente
            SET estado = 'descartado'
            WHERE num = %s AND estado = 'pendiente'
            """,
            [num],
        )
        return cursor.rowcount > 0
