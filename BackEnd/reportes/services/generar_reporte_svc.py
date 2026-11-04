import io
from datetime import date, datetime

from django.db import connection
from openpyxl import Workbook

from core.errores import ServiceError
from core.utils.db import dictfetchall
from notificaciones.services import crear_notificacion


class GenerarReporteError(ServiceError):
    pass


COLUMNAS_DETALLE = [
    ("id_factura", "Factura"),
    ("proveedor", "Proveedor"),
    ("rfc_proveedor", "RFC proveedor"),
    ("rfc_sucursal", "RFC sucursal"),
    ("fecha_emision", "Fecha de emisión"),
    ("concepto", "Concepto"),
    ("cantidad", "Cantidad"),
    ("precio_unitario", "Precio unitario"),
    ("concepto_subtotal", "Subtotal concepto"),
    ("sub_total", "Subtotal factura"),
    ("iva", "IVA"),
    ("total", "Total"),
    ("fecha_limite", "Fecha límite"),
    ("estado", "Estado"),
]

FRECUENCIAS_VALIDAS = ("diario", "semanal", "mensual")

# Tope de renglones (una línea de concepto por renglón, ver COLUMNAS_DETALLE)
# que se admite en un reporte. El .xlsx se arma completo en memoria con
# openpyxl y después se guarda entero en REPORTE.reporte_xlsx, así que un rango
# demasiado ancho se traduce en un pico de memoria del proceso de Django. No
# hay almacenamiento de objetos donde volcarlo por partes, así que en vez de
# streaming se corta con un aviso y se le pide al usuario acotar el rango.
MAXIMO_FILAS_REPORTE = 5000


def _construir_fechas(dia_desde, mes_desde, dia_hasta, mes_hasta):
    hoy = date.today()

    try:
        fecha_desde = date(hoy.year, mes_desde, dia_desde)
    except ValueError as exc:
        raise GenerarReporteError(f'"Desde" no es una fecha válida: {exc}', 400) from exc

    anio_hasta = hoy.year if mes_hasta >= mes_desde else hoy.year + 1
    try:
        fecha_hasta = date(anio_hasta, mes_hasta, dia_hasta)
    except ValueError as exc:
        raise GenerarReporteError(f'"Hasta" no es una fecha válida: {exc}', 400) from exc

    return fecha_desde, fecha_hasta


def _validar_rango_un_mes(dia_desde, mes_desde, dia_hasta, mes_hasta):
    diferencia_meses = (mes_hasta - mes_desde + 12) % 12

    if diferencia_meses > 1:
        raise GenerarReporteError(
            'El rango mensual no puede abarcar más de un mes de diferencia.', 400
        )
    if diferencia_meses == 0 and dia_hasta <= dia_desde:
        raise GenerarReporteError(
            'Dentro del mismo mes, el día "hasta" debe ser posterior al día "desde".', 400
        )


def _obtener_detalle(fecha_desde, fecha_hasta, proveedores):
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT * FROM "VW_Reportes_Detalle_Facturas"
            WHERE fecha_emision BETWEEN %s AND %s
              AND proveedor_id = ANY(%s)
            ORDER BY id_factura, concepto;
            """,
            [fecha_desde, fecha_hasta, proveedores],
        )
        return dictfetchall(cursor)


def _construir_xlsx(filas):
    libro = Workbook()
    hoja = libro.active
    hoja.title = "Detalle"

    hoja.append([titulo for _, titulo in COLUMNAS_DETALLE])
    for fila in filas:
        hoja.append([fila.get(clave) for clave, _ in COLUMNAS_DETALLE])

    buffer = io.BytesIO()
    libro.save(buffer)
    return buffer.getvalue()


def _insertar_reporte(nombre, num_usuario, xlsx_bytes):
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO reporte (nombre, fecha, usuario, reporte_xlsx)
            VALUES (%s, %s, %s, %s)
            RETURNING num;
            """,
            # Se guarda la marca de tiempo completa, no solo el día: varios
            # reportes del mismo día se distinguen por la hora de generación
            # (reporte.fecha es TIMESTAMP, ver migrate.sql).
            [nombre, datetime.now(), num_usuario, xlsx_bytes],
        )
        return cursor.fetchone()[0]


def _asociar_facturas(num_reporte, ids_factura):
    if not ids_factura:
        return
    with connection.cursor() as cursor:
        cursor.executemany(
            "INSERT INTO reporte_factura (reporte, factura) VALUES (%s, %s);",
            [(num_reporte, id_factura) for id_factura in ids_factura],
        )


def _generar_reporte_con_fechas(frecuencia, alcance, fecha_desde, fecha_hasta, proveedores, num_usuario):
    if frecuencia not in FRECUENCIAS_VALIDAS:
        raise GenerarReporteError(f'Frecuencia inválida: {frecuencia}.', 400)
    if not proveedores:
        raise GenerarReporteError('Selecciona al menos un proveedor.', 400)

    filas = _obtener_detalle(fecha_desde, fecha_hasta, proveedores)
    if not filas:
        raise GenerarReporteError(
            'No se encontraron facturas para el rango y proveedores seleccionados.', 404
        )
    if len(filas) > MAXIMO_FILAS_REPORTE:
        raise GenerarReporteError(
            f'El rango seleccionado tiene demasiadas facturas para generar un reporte '
            f'(máximo {MAXIMO_FILAS_REPORTE} renglones y salieron {len(filas)}). '
            f'Reduce el rango o los proveedores.',
            400,
        )

    xlsx_bytes = _construir_xlsx(filas)
    nombre = f'reporte-{frecuencia}-{alcance}'
    num_reporte = _insertar_reporte(nombre, num_usuario, xlsx_bytes)

    ids_factura = sorted({fila['id_factura'] for fila in filas})
    _asociar_facturas(num_reporte, ids_factura)

    return {
        'num': num_reporte,
        'nombre': nombre,
        'facturas': len(ids_factura),
        'mensaje': f'Reporte "{nombre}" generado correctamente.',
    }


def _generar_reporte(frecuencia, alcance, dia_desde, mes_desde, dia_hasta, mes_hasta, proveedores, num_usuario):
    _validar_rango_un_mes(dia_desde, mes_desde, dia_hasta, mes_hasta)
    fecha_desde, fecha_hasta = _construir_fechas(dia_desde, mes_desde, dia_hasta, mes_hasta)
    return _generar_reporte_con_fechas(frecuencia, alcance, fecha_desde, fecha_hasta, proveedores, num_usuario)


# La notificación se dispara en estos dos wrappers y no en
# _generar_reporte_con_fechas: esa función interna también la usa el scheduler
# (programar_reporte_svc.ejecutar_programaciones_pendientes), que ya avisa por su
# cuenta, así que ponerla ahí notificaría dos veces cada reporte programado.
def generar_reporte_sistema(frecuencia, dia_desde, mes_desde, dia_hasta, mes_hasta, proveedores, num_usuario):
    resultado = _generar_reporte(
        frecuencia, 'sistema', dia_desde, mes_desde, dia_hasta, mes_hasta, proveedores, num_usuario
    )

    crear_notificacion(
        'REPORTE', 'Reporte generado',
        f'El reporte {resultado["nombre"]} está listo.',
        'reportes', resultado['num'], roles=['ADM', 'GDA'],
    )

    return resultado


def generar_reporte_personal(frecuencia, dia_desde, mes_desde, dia_hasta, mes_hasta, proveedores, num_usuario):
    resultado = _generar_reporte(
        frecuencia, 'personal', dia_desde, mes_desde, dia_hasta, mes_hasta, proveedores, num_usuario
    )

    crear_notificacion(
        'REPORTE', 'Reporte generado',
        f'Tu reporte {resultado["nombre"]} está listo.',
        'reportes', resultado['num'], num_usuario=num_usuario,
    )

    return resultado
