from django.db import connection


def obtener_xml_factura(num_factura):
    """
    Devuelve los bytes del XML almacenado en factura_xml para la factura dada,
    o None si la factura no existe o no tiene XML cargado.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT factura_xml FROM factura WHERE num = %s",
            [num_factura],
        )
        fila = cursor.fetchone()

    if fila is None:
        return None  # factura no existe

    xml_bytes = fila[0]
    if xml_bytes is None:
        return None  # factura existe pero sin XML

    # psycopg2 devuelve BYTEA como memoryview; convertir a bytes.
    return bytes(xml_bytes)
