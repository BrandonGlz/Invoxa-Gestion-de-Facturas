"""
Configuración del entorno LOCAL — el único entorno que Invoxa tiene hoy.

Hereda todo de `base.py` y encima define lo que sí depende de dónde corre el
proyecto: si el modo debug está prendido, qué hosts acepta y desde qué orígenes
del navegador se permiten peticiones.

Invoxa corre SOLO en localhost sobre HTTP a propósito. Por eso aquí NO hay
configuración de HTTPS (cookies `Secure`, redirección SSL, HSTS) ni de dominios
externos, ni siquiera apagada detrás de una bandera. La lista de lo que habría
que agregar el día que se publique fuera de la red local está en
`.claude/Contexto/Backend/2-estructura-backend.md`, sección
"Antes de publicar Invoxa fuera de localhost", que es la única fuente de esa
configuración.
"""

import os

from .base import *  # noqa: F401,F403

# SECURITY WARNING: don't run with debug turned on in production!
# True solo en desarrollo local, vía BackEnd/.env.
DEBUG = os.environ.get('DEBUG', 'False') == 'True'

ALLOWED_HOSTS = [h.strip() for h in os.environ.get('ALLOWED_HOSTS', '').split(',') if h.strip()]

# Allowlist fija de orígenes locales (NUNCA CORS_ORIGIN_ALLOW_ALL: con
# CORS_ALLOW_CREDENTIALS = True el comodín ni siquiera es válido).
#   - localhost / 127.0.0.1 (puerto 80): el build de producción del frontend
#     (`frontend/dist/`) servido por XAMPP.
#   - :5173: servidor de desarrollo de Vite del frontend React (`npm run dev`).
#   - :5500: Live Server, usado con el frontend vanilla congelado en
#     `OldFrontEnd/`.
CORS_ALLOWED_ORIGINS = [
    'http://localhost',
    'http://localhost:80',
    'http://localhost:5173',
    'http://localhost:5500',
    'http://127.0.0.1',
    'http://127.0.0.1:5173',
]
