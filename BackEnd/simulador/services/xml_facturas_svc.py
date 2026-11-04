"""
Generador de CFDI 4.0 de prueba (válidos y con defectos) para el simulador
de ingesta. Los conceptos se eligen de un catálogo por proveedor según su
giro (la lista es local, no toca la BD): a Papelería Tijuana le llegan
facturas de papel y útiles, a Tecnología del Pacífico de equipos, etc.

Toda estructura generada aquí debe poder parsearla
facturas.services.carga_xml_facturas_svc.parse_cfdi; los defectos se eligen
por perfil (construir_cfdi) o corrompiendo los bytes (construir_cfdi_malformado).
"""

import random
from datetime import datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP

from lxml import etree

NS_CFDI = 'http://www.sat.gob.mx/cfd/4'
NSMAP = {'cfdi': NS_CFDI, 'xsi': 'http://www.w3.org/2001/XMLSchema-instance'}

# Defectos de negocio/estructura que generan CargaXmlError (o advertencia) al
# pasar por registrar_factura_xml(). 'VALIDA' no es un defecto, es el perfil bueno.
PERFILES = [
    'VALIDA',
    'RFC_RECEPTOR_INCORRECTO',
    'PROVEEDOR_NO_REGISTRADO',
    'SIN_CONCEPTOS',
    'TOTALES_INCOHERENTES',
    'XML_MALFORMADO',
]

# Descripciones por giro de cada proveedor (num de PROVEEDOR en la BD).
# Coinciden con el sector que sugiere su nombre y su correo de contacto.
CONCEPTOS_POR_PROVEEDOR = {
    1: [  # Suministros Norte — mobiliario y material de oficina
        'Mobiliario de oficina',
        'Sillas ejecutivas ergonómicas',
        'Escritorios modulares',
        'Archiveros metálicos',
        'Lámparas de escritorio',
        'Material de oficina diverso',
    ],
    2: [  # Papelería Tijuana — papel, útiles y consumibles
        'Resmas de papel bond',
        'Bolígrafos y plumas',
        'Folders y carpetas',
        'Libretas profesionales',
        'Tóner para impresora',
        'Papel para impresión',
    ],
    3: [  # Limpieza Profesional — servicios y productos de limpieza
        'Servicio de limpieza mensual',
        'Productos sanitizantes',
        'Jabón y papel higiénico',
        'Servicio de fumigación',
        'Solución de limpieza industrial',
    ],
    4: [  # Tecnología del Pacífico — cómputo y soporte
        'Equipo de cómputo',
        'Laptop empresarial',
        'Impresora multifuncional',
        'Licencia de software',
        'Servicio de soporte técnico',
        'Memoria RAM y almacenamiento',
    ],
}

# Respaldo para proveedores sin catálogo propio (ej. proveedorPrueba).
CONCEPTOS_GENERICOS = [
    'Material de oficina',
    'Insumos administrativos',
    'Consumibles generales',
]


def conceptos_para(proveedor_num, cantidad_lineas=None):
    """Devuelve lista de líneas (descripcion, cantidad, precio_unitario,
    importe) coherentes con el giro del proveedor. Suele ser 1 concepto
    (como la mayoría de los CFDI reales); a veces 2-3 para variedad."""
    catalogo = CONCEPTOS_POR_PROVEEDOR.get(proveedor_num) or CONCEPTOS_GENERICOS
    if cantidad_lineas is None:
        cantidad_lineas = 1 if random.random() < 0.7 else random.randint(2, 3)

    seleccion = random.sample(catalogo, min(cantidad_lineas, len(catalogo)))
    lineas = []
    for descripcion in seleccion:
        cantidad = random.randint(1, 40)
        precio = Decimal(str(round(random.uniform(50, 5000), 2)))
        importe = (precio * cantidad).quantize(Decimal('0.01'), ROUND_HALF_UP)
        lineas.append({
            'descripcion': descripcion,
            'cantidad': cantidad,
            'precio_unitario': float(precio),
            'importe': float(importe),
        })
    return lineas


def _fecha_iso(fecha):
    """fecha (date) -> 'YYYY-MM-DDTHH:MM:SS', formato que parse_cfdi acepta."""
    hora = datetime(hour=random.randint(8, 18), minute=random.randint(0, 59),
                    second=random.randint(0, 59), year=fecha.year, month=fecha.month, day=fecha.day)
    return hora.isoformat(sep='T')


def _editar_xml(root, defecto):
    """Aplica el defecto de estructura/negocio al árbol ya armado. Devuelve la
    misma raíz (o None para defectos que eliminan nodos, que se manejan con
    toggles) para que construir_cfdi serialice el resultado."""
    if defecto == 'RFC_RECEPTOR_INCORRECTO':
        receptor = root.find(f'{{{NS_CFDI}}}Receptor')
        receptor.set('Rfc', 'XAXX010101000')
        receptor.set('Nombre', 'Persona Física Genérica')
    elif defecto == 'PROVEEDOR_NO_REGISTRADO':
        emisor = root.find(f'{{{NS_CFDI}}}Emisor')
        rfc_falso = random.choice([
            'ZZA981231XX9', 'QWE010203PQ4', 'XYZ990101AA1',
            'AAA000101K23', 'ZZZ121212M88',
        ])
        emisor.set('Rfc', rfc_falso)
        emisor.set('Nombre', 'Proveedor Desconocido S.A. de C.V.')
    return root


def construir_cfdi(proveedor_num, proveedor_nombre, emisor_rfc, receptor_rfc,
                   receptor_nombre, fecha, serie, folio, defecto=None):
    """
    Arma un CFDI 4.0 completo (bytes UTF-8, con declaración XML). `defecto`
    controla qué perfil de "mal hecho" se aplica:

    - None / 'VALIDA':   cumple todas las reglas de registrar_factura_xml.
    - 'RFC_RECEPTOR_INCORRECTO': receptor distinto al de Invoxa.
    - 'PROVEEDOR_NO_REGISTRADO': emisor con RFC de proveedor inexistente.
    - 'SIN_CONCEPTOS':   comprobante sin nodo cfdi:Conceptos.
    - 'TOTALES_INCOHERENTES': SubTotal + IVA no cuadran con Total (advertencia).
    - 'XML_MALFORMADO':  debe usarse construir_cfdi_malformado() en su lugar;
                         aquí se devuelve un XML válido sin defecto.
    """
    lineas = conceptos_para(proveedor_num)
    sub_total = Decimal('0.00')
    for linea in lineas:
        sub_total += Decimal(str(linea['importe']))
    iva = (sub_total * Decimal('0.16')).quantize(Decimal('0.01'), ROUND_HALF_UP)
    total = sub_total + iva

    if defecto == 'TOTALES_INCOHERENTES':
        total = sub_total + Decimal('0.00') + Decimal('1000.00')

    omitir_conceptos = defecto == 'SIN_CONCEPTOS'

    root = etree.Element(f'{{{NS_CFDI}}}Comprobante', nsmap=NSMAP)
    root.set('Version', '4.0')
    root.set('Serie', serie)
    root.set('Folio', folio)
    root.set('Fecha', _fecha_iso(fecha))
    root.set('Sello', '')
    root.set('FormaPago', '03')
    root.set('NoCertificado', '')
    root.set('Certificado', '')
    root.set('SubTotal', f'{sub_total:.2f}')
    root.set('Moneda', 'MXN')
    root.set('Total', f'{total:.2f}')
    root.set('TipoDeComprobante', 'I')
    root.set('Exportacion', '01')
    root.set('MetodoPago', 'PUE')
    root.set('LugarExpedicion', '22000')

    emisor = etree.SubElement(root, f'{{{NS_CFDI}}}Emisor')
    emisor.set('Rfc', emisor_rfc)
    emisor.set('Nombre', proveedor_nombre[:99])
    emisor.set('RegimenFiscal', '601')

    receptor = etree.SubElement(root, f'{{{NS_CFDI}}}Receptor')
    receptor.set('Rfc', receptor_rfc)
    receptor.set('Nombre', receptor_nombre[:99])
    receptor.set('DomicilioFiscal', '22000')
    receptor.set('RegimenFiscalReceptor', '601')
    receptor.set('UsoCFDI', 'G03')

    if not omitir_conceptos:
        conceptos = etree.SubElement(root, f'{{{NS_CFDI}}}Conceptos')
        for linea in lineas:
            concepto = etree.SubElement(conceptos, f'{{{NS_CFDI}}}Concepto')
            concepto.set('ClaveProdServ', '01010101')
            concepto.set('Cantidad', str(linea['cantidad']))
            concepto.set('ClaveUnidad', 'H87')
            concepto.set('Unidad', 'Pieza')
            concepto.set('Descripcion', linea['descripcion'][:60])
            concepto.set('ValorUnitario', f"{linea['precio_unitario']:.2f}")
            concepto.set('Importe', f"{linea['importe']:.2f}")

        impuestos = etree.SubElement(root, f'{{{NS_CFDI}}}Impuestos')
        impuestos.set('TotalImpuestosTrasladados', f'{iva:.2f}')
        traslados = etree.SubElement(impuestos, f'{{{NS_CFDI}}}Traslados')
        traslado = etree.SubElement(traslados, f'{{{NS_CFDI}}}Traslado')
        traslado.set('Base', f'{sub_total:.2f}')
        traslado.set('Impuesto', '002')
        traslado.set('TipoFactor', 'Tasa')
        traslado.set('TasaOCuota', '0.160000')
        traslado.set('Importe', f'{iva:.2f}')

    _editar_xml(root, defecto)

    return etree.tostring(root, xml_declaration=True, encoding='UTF-8',
                          pretty_print=True)


def construir_cfdi_malformado(**kwargs):
    """XML roto a propósito: se arma un CFDI válido y se truncan los bytes
    para que etree.fromstring() falle con XMLSyntaxError (el mismo error que
    reportaría la ingesta de un adjunto dañado)."""
    bytes_validos = construir_cfdi(defecto='VALIDA', **kwargs)
    return bytes_validos[:-70]


def elegir_perfil_aleatorio(probabilidad_valida=0.8):
    """80% perfiles válidos, 20% algún defecto (por defecto, como se decidió
    con el usuario)."""
    if random.random() < probabilidad_valida:
        return 'VALIDA'
    return random.choice(PERFILES[1:])