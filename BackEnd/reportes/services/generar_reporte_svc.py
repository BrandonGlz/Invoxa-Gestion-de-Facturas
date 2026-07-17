import io
from datetime import date

from django.db import connection
from openpyxl import Workbook


class GenerarReporteError(Exception):
    def __init__(self, mensaje, status=400):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.status = status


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
        columnas = [col[0] for col in cursor.description]
        return [dict(zip(columnas, fila)) for fila in cursor.fetchall()]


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
            [nombre, date.today(), num_usuario, xlsx_bytes],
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


def generar_reporte_sistema(frecuencia, dia_desde, mes_desde, dia_hasta, mes_hasta, proveedores, num_usuario):
    return _generar_reporte(
        frecuencia, 'sistema', dia_desde, mes_desde, dia_hasta, mes_hasta, proveedores, num_usuario
    )


def generar_reporte_personal(frecuencia, dia_desde, mes_desde, dia_hasta, mes_hasta, proveedores, num_usuario):
    return _generar_reporte(
        frecuencia, 'personal', dia_desde, mes_desde, dia_hasta, mes_hasta, proveedores, num_usuario
    )
