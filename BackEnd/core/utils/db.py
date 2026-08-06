def dictfetchall(cursor):
    """
    Convierte el resultado de un cursor de Postgres en una lista de dicts
    (una por fila, claves = nombres de columna). Reemplaza el patrón
    `columns = [...]; return [dict(zip(columns, row)) for row in ...]` que
    se repetía igual en cada service.
    """
    columns = [col[0] for col in cursor.description]
    return [dict(zip(columns, row)) for row in cursor.fetchall()]
