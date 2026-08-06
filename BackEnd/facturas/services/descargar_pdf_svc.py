from core.utils.archivos import obtener_columna_binaria


def obtener_pdf_factura(num_factura):
    """
    Devuelve los bytes del PDF almacenado en factura_pdf para la factura dada,
    o None si la factura no existe o no tiene PDF cargado.
    """
    return obtener_columna_binaria('factura', 'factura_pdf', 'num', num_factura)
