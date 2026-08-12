"""
Helper centralizado de contraseñas (C5). Envuelve django.contrib.auth.hashers
para hashear y verificar, sin usar el sistema de sesiones de contrib.auth
(Invoxa mantiene su propia sesión, ver core/permisos.py).
"""
from django.contrib.auth.hashers import (
    make_password,
    check_password,
    is_password_usable,
    identify_hasher,
)


def hashear_contrasena(contrasena_plana):
    return make_password(contrasena_plana)


def es_hash_valido(contrasena_guardada):
    """
    True solo si lo guardado tiene forma de hash de Django. No basta con
    is_password_usable: esa funcion devuelve True para cualquier cadena que no
    empiece con '!', incluida una contraseña en texto plano. identify_hasher
    lanza ValueError si el algoritmo declarado no existe, que es justo el caso
    de las cuentas legadas sin hashear.
    """
    if not contrasena_guardada or not is_password_usable(contrasena_guardada):
        return False

    try:
        identify_hasher(contrasena_guardada)
    except ValueError:
        return False
    return True


def verificar_contrasena(contrasena_plana, contrasena_guardada):
    """
    Devuelve True si contrasena_plana coincide con lo guardado.
    Soporta cuentas legadas: si contrasena_guardada no es un hash valido de
    Django (cuentas creadas antes de C5, en texto plano), compara directo.
    """
    if not contrasena_guardada:
        return False
    if es_hash_valido(contrasena_guardada):
        return check_password(contrasena_plana, contrasena_guardada)
    return contrasena_plana == contrasena_guardada
