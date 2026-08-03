from django.db import connection


def obtener_comprobante_factura(num_factura):
    """
    Devuelve (bytes, mimetype) del comprobante de pago asociado a la factura
    dada, o None si la factura no existe o no tiene comprobante asignado.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT cp.archivo, cp.archivo_tipo
            FROM factura f
            INNER JOIN comp_pago cp ON cp.num = f.comprobante
            WHERE f.num = %s
            """,
            [num_factura],
        )
        fila = cursor.fetchone()

    if fila is None:
        return None

    archivo_bytes, archivo_tipo = fila
    return bytes(archivo_bytes), archivo_tipo
