from django.db import connection


def obtener_pdf_factura(num_factura):
    """
    Devuelve los bytes del PDF almacenado en factura_pdf para la factura dada,
    o None si la factura no existe o no tiene PDF cargado.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT factura_pdf FROM factura WHERE num = %s",
            [num_factura],
        )
        fila = cursor.fetchone()

    if fila is None:
        return None  # factura no existe

    pdf_bytes = fila[0]
    if pdf_bytes is None:
        return None  # factura existe pero sin PDF

    # psycopg2 devuelve BYTEA como memoryview; convertir a bytes.
    return bytes(pdf_bytes)
