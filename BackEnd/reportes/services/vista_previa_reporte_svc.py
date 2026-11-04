from io import BytesIO

from openpyxl import load_workbook

from .descargar_reporte_svc import obtener_reporte_archivo

# Tope de renglones de datos que se devuelven en la vista previa. Un reporte
# grande podría traer miles de filas; se cortan para no inflar la respuesta.
MAX_FILAS_VISTA_PREVIA = 500


def _a_texto(valor):
    """Serializa a str los valores que openpyxl entrega como fecha/decimal/etc.
    para que DRF no reviente al codificar la respuesta a JSON. None se conserva
    como cadena vacía para que las celdas vacías se rendericen limpias."""
    if valor is None:
        return ''
    return str(valor)


def obtener_vista_previa_reporte(num):
    """
    Devuelve una vista previa del .xlsx de un reporte, sin descargarlo, para
    mostrarlo como tabla en el frontend. Reutiliza obtener_reporte_archivo (mismo
    patrón que la descarga) para traer los bytes de reporte.reporte_xlsx.

    Devuelve None si el reporte no existe o no tiene archivo. Si tiene, abre los
    bytes con openpyxl (ya es dependencia del proyecto) y devuelve:

        {'nombre': <nombre del reporte>,
         'encabezados': [primera fila],
         'filas': [[...], ...],
         'total_filas': N,        # filas de datos devueltas (sin encabezado)
         'truncado': bool}        # True si se cortó en MAX_FILAS_VISTA_PREVIA
    """
    reporte = obtener_reporte_archivo(num)
    if reporte is None or reporte['xlsx'] is None:
        return None

    # read_only para no cargar todo el libro en memoria; data_only para leer los
    # valores calculados en vez de las fórmulas.
    libro = load_workbook(BytesIO(reporte['xlsx']), read_only=True, data_only=True)
    hoja = libro.active

    encabezados = []
    filas = []
    truncado = False

    for indice, fila in enumerate(hoja.iter_rows(values_only=True)):
        valores = [_a_texto(celda) for celda in fila]
        if indice == 0:
            encabezados = valores
            continue
        if len(filas) >= MAX_FILAS_VISTA_PREVIA:
            truncado = True
            break
        filas.append(valores)

    libro.close()

    return {
        'nombre': reporte['nombre'],
        'encabezados': encabezados,
        'filas': filas,
        'total_filas': len(filas),
        'truncado': truncado,
    }
