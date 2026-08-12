from datetime import datetime, timedelta

from django.db import connection

from core.utils.db import dictfetchall

from notificaciones.services import crear_notificacion

from .generar_reporte_svc import _generar_reporte_con_fechas, GenerarReporteError

FRECUENCIAS_VALIDAS = ("diario", "semanal")

# date.weekday(): 0 = lunes ... 6 = domingo.
DIAS_SEMANA_ORDEN = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]


def obtener_programacion_activa(alcance, usuario=None):
    with connection.cursor() as cursor:
        if alcance == 'personal':
            cursor.execute(
                """
                SELECT num, frecuencia, dia_semana, hora, alcance, usuario
                FROM programacion_reporte
                WHERE activo = TRUE AND alcance = %s AND usuario = %s
                ORDER BY num DESC LIMIT 1
                """,
                [alcance, usuario],
            )
        else:
            cursor.execute(
                """
                SELECT num, frecuencia, dia_semana, hora, alcance, usuario
                FROM programacion_reporte
                WHERE activo = TRUE AND alcance = %s
                ORDER BY num DESC LIMIT 1
                """,
                [alcance],
            )
        columnas = [col[0] for col in cursor.description]
        fila = cursor.fetchone()

    if fila is None:
        return None

    programacion = dict(zip(columnas, fila))
    programacion['proveedores'] = _obtener_proveedores_programacion(programacion['num'])
    return programacion


def guardar_programacion(frecuencia, dia_semana, hora, alcance, usuario, proveedores):
    if frecuencia not in FRECUENCIAS_VALIDAS:
        raise GenerarReporteError(f'Frecuencia inválida: {frecuencia}.', 400)
    if frecuencia == 'semanal' and dia_semana not in DIAS_SEMANA_ORDEN:
        raise GenerarReporteError('Falta un día de ejecución válido para la frecuencia semanal.', 400)
    if not proveedores:
        raise GenerarReporteError('Selecciona al menos un proveedor.', 400)

    dia_semana_guardado = dia_semana if frecuencia == 'semanal' else None
    existente = obtener_programacion_activa(alcance, usuario if alcance == 'personal' else None)

    with connection.cursor() as cursor:
        if existente:
            num_programacion = existente['num']
            cursor.execute(
                """
                UPDATE programacion_reporte
                SET frecuencia = %s, dia_semana = %s, hora = %s, ultima_ejecucion = NULL
                WHERE num = %s
                """,
                [frecuencia, dia_semana_guardado, hora, num_programacion],
            )
            cursor.execute(
                "DELETE FROM programacion_reporte_proveedor WHERE programacion = %s",
                [num_programacion],
            )
        else:
            cursor.execute(
                """
                INSERT INTO programacion_reporte (frecuencia, dia_semana, hora, alcance, usuario)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING num;
                """,
                [frecuencia, dia_semana_guardado, hora, alcance, usuario],
            )
            num_programacion = cursor.fetchone()[0]

        cursor.executemany(
            "INSERT INTO programacion_reporte_proveedor (programacion, proveedor) VALUES (%s, %s);",
            [(num_programacion, proveedor) for proveedor in proveedores],
        )

    return {
        'num': num_programacion,
        'actualizada': existente is not None,
        'mensaje': (
            f'Programación {"actualizada" if existente else "guardada"}: se generará un reporte '
            f'{frecuencia} a nivel {alcance} a las {hora}.'
        ),
    }


def _obtener_programaciones_activas(hora_actual):
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT num, frecuencia, dia_semana, hora, alcance, usuario, ultima_ejecucion
            FROM programacion_reporte
            WHERE activo = TRUE AND hora <= %s
            """,
            [hora_actual],
        )
        return dictfetchall(cursor)


def _obtener_proveedores_programacion(num_programacion):
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT proveedor FROM programacion_reporte_proveedor WHERE programacion = %s",
            [num_programacion],
        )
        return [fila[0] for fila in cursor.fetchall()]


def _marcar_ejecutada(num_programacion, hoy):
    with connection.cursor() as cursor:
        cursor.execute(
            "UPDATE programacion_reporte SET ultima_ejecucion = %s WHERE num = %s",
            [hoy, num_programacion],
        )


def _debe_ejecutar_hoy(frecuencia, dia_semana, ultima_ejecucion, hoy):
    if ultima_ejecucion == hoy:
        return False
    if frecuencia == 'diario':
        return True
    if frecuencia == 'semanal':
        return DIAS_SEMANA_ORDEN[hoy.weekday()] == dia_semana
    return False


def ejecutar_programaciones_pendientes(ahora=None):
    ahora = ahora or datetime.now()
    hoy = ahora.date()

    programaciones = _obtener_programaciones_activas(ahora.time())

    for programacion in programaciones:
        if not _debe_ejecutar_hoy(
            programacion['frecuencia'], programacion['dia_semana'], programacion['ultima_ejecucion'], hoy
        ):
            continue

        dias_atras = 1 if programacion['frecuencia'] == 'diario' else 7
        fecha_desde = hoy - timedelta(days=dias_atras)
        fecha_hasta = hoy
        proveedores = _obtener_proveedores_programacion(programacion['num'])

        try:
            resultado = _generar_reporte_con_fechas(
                programacion['frecuencia'],
                programacion['alcance'],
                fecha_desde,
                fecha_hasta,
                proveedores,
                programacion['usuario'],
            )
            _marcar_ejecutada(programacion['num'], hoy)

            if programacion['alcance'] == 'personal':
                crear_notificacion(
                    'REPORTE', 'Reporte generado',
                    f'Tu reporte {resultado["nombre"]} está listo.',
                    'reportes', resultado['num'], num_usuario=programacion['usuario'],
                )
            else:
                crear_notificacion(
                    'REPORTE', 'Reporte generado',
                    f'El reporte {resultado["nombre"]} está listo.',
                    'reportes', resultado['num'], roles=['ADM', 'GDA'],
                )
        except GenerarReporteError as exc:
            print(f'[reportes.scheduler] Programación {programacion["num"]}: {exc.mensaje}')
