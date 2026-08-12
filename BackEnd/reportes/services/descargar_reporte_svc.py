from django.db import connection


def obtener_reporte_archivo(num_reporte):
    # Ademas del archivo trae nombre y usuario, que es lo que la view necesita
    # para decidir si quien pide la descarga tiene derecho a ese reporte (A14):
    # el nombre lleva el alcance ("...-personal" / "...-sistema") porque la
    # tabla REPORTE no tiene columna alcance.
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT nombre, usuario, reporte_xlsx FROM reporte WHERE num = %s",
            [num_reporte],
        )
        fila = cursor.fetchone()

    if fila is None:
        return None

    nombre, num_usuario, xlsx_bytes = fila
    # psycopg2 devuelve BYTEA como memoryview.
    if xlsx_bytes is not None:
        xlsx_bytes = bytes(xlsx_bytes)

    return {'nombre': nombre, 'usuario': num_usuario, 'xlsx': xlsx_bytes}
