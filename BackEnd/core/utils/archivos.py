from django.http import HttpResponse
from django.db import connection


def obtener_columna_binaria(tabla, columna, pk_columna, pk_valor):
    """
    Lee una sola columna BYTEA de `tabla` filtrando por `pk_columna = pk_valor`.
    Devuelve los bytes, o None si la fila no existe o la columna es NULL.
    Los nombres de tabla/columna siempre vienen hardcodeados desde el
    llamador (nunca de un request), no hay riesgo de inyección SQL aquí.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            f"SELECT {columna} FROM {tabla} WHERE {pk_columna} = %s",
            [pk_valor],
        )
        fila = cursor.fetchone()

    if fila is None or fila[0] is None:
        return None

    return bytes(fila[0])


def respuesta_archivo(bytes_, content_type, filename):
    """
    Arma una HttpResponse de descarga (Content-Disposition: attachment) a
    partir de bytes ya obtenidos. Uso típico: devolver un XML/PDF/comprobante
    guardado en BD como archivo descargable.
    """
    respuesta = HttpResponse(bytes_, content_type=content_type)
    respuesta['Content-Disposition'] = f'attachment; filename="{filename}"'
    return respuesta
