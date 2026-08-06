from core.utils.archivos import obtener_columna_binaria


def obtener_xml_factura(num_factura):
    """
    Devuelve los bytes del XML almacenado en factura_xml para la factura dada,
    o None si la factura no existe o no tiene XML cargado.
    """
    return obtener_columna_binaria('factura', 'factura_xml', 'num', num_factura)
