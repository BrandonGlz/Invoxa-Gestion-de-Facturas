"""
Normalización de texto libre antes de persistirlo.

Los datos ya se mandan siempre parametrizados (`cursor.execute(sql, [...])`),
así que no hay riesgo de inyección; lo que se cuida aquí es la higiene del
dato: espacios de sobra, comodines de LIKE/ILIKE que ensucian búsquedas
futuras, y longitudes por encima de lo que aguanta la columna (que si no,
revientan como error de Postgres en vez de como un 400 con mensaje claro).
"""


def limpiar_texto(valor, max_len=None, campo='campo'):
    """
    Recorta espacios, rechaza '%' (evita ensuciar futuras búsquedas
    LIKE/ILIKE) y valida la longitud máxima si se especifica. Devuelve None si
    el valor limpio queda vacío.

    Lanza ValueError si contiene '%' o excede max_len — cada service debe
    atraparlo y traducirlo a su propia excepción de negocio (ServiceError),
    para que la view responda 400 y no 500.
    """
    if valor is None:
        return None
    texto = str(valor).strip()
    if not texto:
        return None
    if '%' in texto:
        raise ValueError(f'El campo "{campo}" no puede contener el carácter "%".')
    if max_len is not None and len(texto) > max_len:
        raise ValueError(
            f'El campo "{campo}" excede la longitud máxima de {max_len} caracteres.'
        )
    return texto
