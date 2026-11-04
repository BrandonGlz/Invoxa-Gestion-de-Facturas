"""
Generador y envío REAL de XMLs por correo (SMTP) al buzón de ingesta
(settings.GMAIL_INGESTA_USER), para probar la ingesta completa por IMAP:
el job ingesta_correo_facturas (cada minuto) leerá los adjuntos y los
procesará con sus reglas reales.

Nota de comportamiento (decisión del usuario: no tocar la BD de contactos):
Gmail entrega a Spam los correos cuyo remitente es una cuenta ajena (probado
con la cuenta SMTP institucional del proyecto), y la ingesta solo lee INBOX.
Por eso el simulador envía desde la PROPIA cuenta de ingesta
(settings.GMAIL_INGESTA_USER, que ya tiene app password en el .env): un
Gmail→Gmail llega al instante a INBOX. Esa cuenta tampoco está registrada como
contacto de ningún proveedor, así que la validación de remitente de la ingesta
mandará todo lo que llegue por correo a FACTURA_XML_PENDIENTE. Única
excepción: los XML malformados, cuyo motivo será el error de parseo (ese
chequeo corre antes que el de remitente). La página muestra la alerta de
resultado esperado de cada perfil para que la prueba real sea legible.
"""

import random
import smtplib
from email.message import EmailMessage
from datetime import timedelta

from django.conf import settings
from django.utils import timezone

from .insertos_svc import REGISTROS_CORREOS, _secuencia, _lock, _configuracion, _proveedores_habilitados, _contacto_proveedor
from .xml_facturas_svc import PERFILES, construir_cfdi, construir_cfdi_malformado

# Alerta que la página muestra al lado de cada XML enviado, según su perfil.
ALERTA_POR_PERFIL = {
    'VALIDA': ('Bien hecha: cumple todas las reglas del CFDI y se auto-registraría '
               'si el remitente fuera contacto del proveedor. Como el correo sale '
               'de la cuenta de ingesta (no es contacto), caerá en Pendientes por '
               'la validación de remitente.'),
    'RFC_RECEPTOR_INCORRECTO': 'Mal hecha: el RFC del receptor no es el de Invoxa → caerá en Pendientes con ese motivo.',
    'PROVEEDOR_NO_REGISTRADO': 'Mal hecha: el RFC del emisor no está registrado como proveedor → caerá en Pendientes.',
    'SIN_CONCEPTOS': 'Mal hecha: el CFDI no trae conceptos → caerá en Pendientes.',
    'TOTALES_INCOHERENTES': 'Semi hecha: SubTotal + IVA no cuadran con el Total (el sistema solo advertiría) — caerá en Pendientes por el remitente.',
    'XML_MALFORMADO': 'Mal hecha: XML roto a propósito → caerá en Pendientes con motivo "XML malformado" (se detecta antes del chequeo de remitente).',
}

# Alertas para el flujo de "solo generar, sin enviar": a diferencia de
# ALERTA_POR_PERFIL (donde el remitente siempre es la cuenta de ingesta, que
# nunca es contacto de nadie), aquí el usuario decide desde qué correo lo
# reenvía -- puede ser uno real registrado como CONTACTO del proveedor, así
# que el resultado esperado sí depende de eso.
ALERTA_POR_PERFIL_DESCARGA = {
    'VALIDA': ('Bien hecha: cumple todas las reglas del CFDI. Si la envías desde un correo '
               'registrado como contacto de este proveedor, se registraría automáticamente '
               '(factura en estado REC). Desde cualquier otro correo, caerá en Pendientes '
               'por la validación de remitente.'),
    'RFC_RECEPTOR_INCORRECTO': 'Mal hecha: el RFC del receptor no es el de Invoxa → cae en Pendientes con ese motivo, sin importar quién la envíe.',
    'PROVEEDOR_NO_REGISTRADO': 'Mal hecha: el RFC del emisor no está registrado como proveedor → cae en Pendientes, sin importar quién la envíe.',
    'SIN_CONCEPTOS': 'Mal hecha: el CFDI no trae conceptos → cae en Pendientes, sin importar quién la envíe.',
    'TOTALES_INCOHERENTES': 'Semi hecha: SubTotal + IVA no cuadran con el Total. Desde un contacto registrado se registraría CON advertencia; desde cualquier otro correo, cae en Pendientes por el remitente.',
    'XML_MALFORMADO': 'Mal hecha: XML roto a propósito → cae en Pendientes con motivo "XML malformado" (se detecta antes que cualquier otra validación), sin importar quién la envíe.',
}


def _perfiles_para_cantidad(cantidad):
    """Mezcla variada de perfiles: se rota la baraja para que nunca salgan N
    repetidos mientras la cantidad no supere el número de perfiles."""
    baraja = PERFILES[:]
    random.shuffle(baraja)
    perfiles = []
    i = 0
    while len(perfiles) < cantidad:
        perfiles.append(baraja[i % len(baraja)])
        i += 1
    return perfiles


def _remitente_para_pruebas():
    """
    Cuenta SMTP de la que salen los correos de prueba: la propia cuenta de
    ingesta (GMAIL_INGESTA_USER) con su app password, que ya está en el .env
    y sirve tanto para IMAP como para SMTP. Si no estuviera configurada, se
    cae a la cuenta SMTP general del proyecto (EMAIL_HOST_*).
    """
    if settings.GMAIL_INGESTA_USER and settings.GMAIL_INGESTA_APP_PASSWORD:
        return {
            'usuario': settings.GMAIL_INGESTA_USER,
            'password': settings.GMAIL_INGESTA_APP_PASSWORD,
        }
    return {
        'usuario': settings.EMAIL_HOST_USER,
        'password': settings.EMAIL_HOST_PASSWORD,
    }


def _enviar_correo(xml_bytes, asunto, nombre_archivo):
    """Un correo por XML, con adjunto .xml, vía SMTP. Devuelve None si salió
    bien, o el texto del error si falló."""
    remitente = _remitente_para_pruebas()
    mensaje = EmailMessage()
    mensaje['From'] = remitente['usuario']
    mensaje['To'] = settings.GMAIL_INGESTA_USER
    mensaje['Subject'] = asunto
    mensaje.set_content('Se adjunta el CFDI de la factura.')
    mensaje.add_attachment(
        xml_bytes, maintype='application', subtype='xml', filename=nombre_archivo,
    )
    try:
        with smtplib.SMTP(settings.EMAIL_HOST, settings.EMAIL_PORT, timeout=30) as servidor:
            if settings.EMAIL_USE_TLS:
                servidor.starttls()
            servidor.login(remitente['usuario'], remitente['password'])
            servidor.send_message(mensaje)
        return None
    except Exception as exc:
        return str(exc)


def generar_y_enviar(cantidad):
    """
    Genera `cantidad` XMLs (mezcla variada de perfiles) y envía cada uno por
    correo al buzón de ingesta. Devuelve las entradas del log de este lote,
    con la alerta de resultado esperado de cada perfil.
    """
    proveedores = _proveedores_habilitados()
    config = _configuracion()
    hoy = timezone.localdate()

    enviados = []
    for perfil in _perfiles_para_cantidad(cantidad):
        proveedor = random.choice(proveedores)
        contacto = _contacto_proveedor(proveedor['num']) or 'simulador@invoxa.local'
        serie = ''.join(random.choices('ABCDEFGHIJKLMNOPQRSTUVWXYZ', k=random.randint(1, 2)))
        folio = f'{random.randint(1000, 9999)}'
        fecha = hoy - timedelta(days=random.randint(0, 30))
        asunto = f'Factura CFDI {serie}-{folio} {proveedor["nombre"]}'

        kwargs = dict(
            proveedor_num=proveedor['num'],
            proveedor_nombre=proveedor['nombre'],
            emisor_rfc=proveedor['rfc'],
            receptor_rfc=config['rfc'],
            receptor_nombre=config['razon_social'],
            fecha=fecha, serie=serie, folio=folio,
        )
        if perfil == 'XML_MALFORMADO':
            xml = construir_cfdi_malformado(**kwargs)
        else:
            xml = construir_cfdi(defecto=perfil, **kwargs)

        nombre_archivo = f'{proveedor["nombre"].replace(" ", "_")}-{serie}-{folio}.xml'
        error = _enviar_correo(xml, asunto, nombre_archivo)

        entrada = {
            'num': next(_secuencia),
            'hora': timezone.now().isoformat(),
            'perfil': perfil,
            'alerta': ALERTA_POR_PERFIL[perfil],
            'proveedor': proveedor['nombre'],
            'rfc': proveedor['rfc'],
            'asunto': asunto,
            'destino': settings.GMAIL_INGESTA_USER,
            'remitente': _remitente_para_pruebas()['usuario'],
            'resultado': 'ENVIADO' if error is None else 'ERROR',
            'error': error,
            'xml': xml,
            'archivo': nombre_archivo,
        }
        with _lock:
            REGISTROS_CORREOS.append(entrada)
        enviados.append(entrada)

    return enviados


def generar_para_descarga(cantidad):
    """
    Genera `cantidad` XMLs (mezcla variada de perfiles) SIN enviarlos por
    correo -- quedan en el mismo log que generar_y_enviar, listos para
    descargar. El usuario decide desde qué cuenta real los reenvía (puede
    ser una registrada como CONTACTO de ese proveedor), para probar la
    validación de remitente con un caso real, algo que el envío automático
    (siempre desde la cuenta de ingesta) no puede cubrir.
    """
    proveedores = _proveedores_habilitados()
    config = _configuracion()
    hoy = timezone.localdate()

    generados = []
    for perfil in _perfiles_para_cantidad(cantidad):
        proveedor = random.choice(proveedores)
        contacto = _contacto_proveedor(proveedor['num']) or 'simulador@invoxa.local'
        serie = ''.join(random.choices('ABCDEFGHIJKLMNOPQRSTUVWXYZ', k=random.randint(1, 2)))
        folio = f'{random.randint(1000, 9999)}'
        fecha = hoy - timedelta(days=random.randint(0, 30))
        asunto = f'Factura CFDI {serie}-{folio} {proveedor["nombre"]}'

        kwargs = dict(
            proveedor_num=proveedor['num'],
            proveedor_nombre=proveedor['nombre'],
            emisor_rfc=proveedor['rfc'],
            receptor_rfc=config['rfc'],
            receptor_nombre=config['razon_social'],
            fecha=fecha, serie=serie, folio=folio,
        )
        if perfil == 'XML_MALFORMADO':
            xml = construir_cfdi_malformado(**kwargs)
        else:
            xml = construir_cfdi(defecto=perfil, **kwargs)

        nombre_archivo = f'{proveedor["nombre"].replace(" ", "_")}-{serie}-{folio}.xml'

        entrada = {
            'num': next(_secuencia),
            'hora': timezone.now().isoformat(),
            'perfil': perfil,
            'alerta': ALERTA_POR_PERFIL_DESCARGA[perfil],
            'proveedor': proveedor['nombre'],
            'rfc': proveedor['rfc'],
            'asunto': asunto,
            'destino': None,
            'remitente': f'(lo decides tú — contacto real de este proveedor: {contacto})',
            'resultado': 'GENERADO',
            'error': None,
            'xml': xml,
            'archivo': nombre_archivo,
        }
        with _lock:
            REGISTROS_CORREOS.append(entrada)
        generados.append(entrada)

    return generados