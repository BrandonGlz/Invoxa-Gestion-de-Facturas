"""
Punto de entrada de la configuración de Django.

`DJANGO_SETTINGS_MODULE` sigue siendo `django_invoxa.settings` en `manage.py`,
`wsgi.py` y `asgi.py` — lo que cambió es que dejó de ser un archivo suelto para
ser un paquete, partido en:

    base.py    lo que no cambia entre entornos (apps, middleware, BD, correo,
               sesión, throttling, constantes de negocio)
    local.py   lo que sí depende de dónde corre (DEBUG, ALLOWED_HOSTS, CORS)

Hoy Invoxa solo tiene entorno local (alcance solo-localhost a propósito), así
que este archivo carga `local` directamente, sin condicionales ni variables de
entorno de por medio. Si algún día se agrega otro entorno, ESTE es el lugar
donde se elige cuál cargar; nada más tiene que cambiar.
"""

from .local import *  # noqa: F401,F403
