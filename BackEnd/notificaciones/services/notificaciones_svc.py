from django.db import connection, transaction

from core.utils.db import dictfetchall


def crear_notificacion(tipo, titulo, descripcion, modulo, referencia_num=None, roles=None, num_usuario=None):
    """
    Crea una notificación y la reparte a sus destinatarios: por rol(es)
    (`roles`, lista de códigos de ROL) y/o a un usuario específico
    (`num_usuario`). Si no se resuelve ningún destinatario, no inserta nada
    (evita notificaciones huérfanas). Nunca lanza: igual que
    HistorialMovimientoService.registrar_movimiento, un fallo aquí no debe
    tumbar la operación real que la disparó.
    """
    # NOTIFICACION.titulo es VARCHAR(80) y descripcion VARCHAR(200): el texto que
    # viene de fuera (asunto de correo, nombre de proveedor) puede pasarse de
    # largo y reventar el INSERT, que aquí quedaría tragado por el except.
    titulo = (titulo or '')[:80]
    descripcion = (descripcion or '')[:200]

    try:
        destinatarios = set()
        with connection.cursor() as cursor:
            if roles:
                cursor.execute(
                    "SELECT num FROM usuario WHERE rol = ANY(%s) AND estado = 'HAB'",
                    [roles],
                )
                destinatarios.update(fila[0] for fila in cursor.fetchall())

            if num_usuario:
                destinatarios.add(num_usuario)

        if not destinatarios:
            return

        # Los dos INSERT van en un savepoint: si falla el reparto a
        # NOTIFICACION_USUARIO, la fila de NOTIFICACION no queda huérfana.
        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO notificacion (tipo, titulo, descripcion, modulo, referencia_num)
                    VALUES (%s, %s, %s, %s, %s)
                    RETURNING num
                    """,
                    [tipo, titulo, descripcion, modulo, referencia_num],
                )
                num_notificacion = cursor.fetchone()[0]

                cursor.executemany(
                    "INSERT INTO notificacion_usuario (notificacion, usuario) VALUES (%s, %s)",
                    [(num_notificacion, usuario) for usuario in destinatarios],
                )
    except Exception as e:
        print(f'No se pudo crear la notificación ({tipo}): {e}')


def obtener_notificaciones(num_usuario):
    """Últimas 50 notificaciones del usuario (paginación simple) + total de no leídas
    (contado aparte, no limitado a 50)."""
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT n.num, n.tipo, n.titulo, n.descripcion, n.modulo, n.referencia_num, n.fecha, nu.leida
            FROM notificacion n
            JOIN notificacion_usuario nu ON nu.notificacion = n.num
            WHERE nu.usuario = %s
            ORDER BY n.fecha DESC
            LIMIT 50
            """,
            [num_usuario],
        )
        notificaciones = dictfetchall(cursor)

        cursor.execute(
            "SELECT COUNT(*) FROM notificacion_usuario WHERE usuario = %s AND leida = FALSE",
            [num_usuario],
        )
        no_leidas = cursor.fetchone()[0]

    return {'no_leidas': no_leidas, 'notificaciones': notificaciones}


def marcar_leidas(num_usuario, num_notificacion=None):
    """Sin num_notificacion marca TODAS las no leídas de ese usuario; con él,
    marca solo esa (y solo si le pertenece, por el WHERE usuario=%s)."""
    # Marcar como leída es accesorio: si falla, se registra y se sigue, para
    # no devolverle un 500 al cliente por algo que no bloquea su flujo.
    try:
        with connection.cursor() as cursor:
            if num_notificacion:
                cursor.execute(
                    """
                    UPDATE notificacion_usuario SET leida = TRUE, fecha_leida = NOW()
                    WHERE usuario = %s AND notificacion = %s
                    """,
                    [num_usuario, num_notificacion],
                )
            else:
                cursor.execute(
                    """
                    UPDATE notificacion_usuario SET leida = TRUE, fecha_leida = NOW()
                    WHERE usuario = %s AND leida = FALSE
                    """,
                    [num_usuario],
                )
    except Exception as e:
        print(f'No se pudieron marcar las notificaciones como leídas: {e}')
