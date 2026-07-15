from django.db import connection


def obtener_xlsx_reporte(num_reporte):
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT reporte_xlsx FROM reporte WHERE num = %s",
            [num_reporte],
        )
        fila = cursor.fetchone()

    if fila is None:
        return None

    xlsx_bytes = fila[0]
    if xlsx_bytes is None:
        return None

    # psycopg2 devuelve BYTEA como memoryview.
    return bytes(xlsx_bytes)
