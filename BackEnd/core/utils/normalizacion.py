"""
Normalización compartida (M1). Antes duplicada entre services de distintas
apps; centralizada aquí para que un cambio de regla se haga en un solo sitio.
"""


def normalizar_rfc(valor):
    """
    Mayúsculas + sin espacios al inicio/fin. Coincide con el criterio con el
    que se compara el RFC en SQL (`UPPER(TRIM(rfc))`), que además absorbe el
    padding de la columna CHAR(13).

    Devuelve cadena vacía cuando el valor es None, para conservar el
    comportamiento del modismo `(rfc or '').strip().upper()` que reemplaza:
    los llamadores lo tratan como str (lo interpolan en mensajes de error y lo
    comparan contra otro RFC), no como opcional.
    """
    if valor is None:
        return ''
    return str(valor).strip().upper()
