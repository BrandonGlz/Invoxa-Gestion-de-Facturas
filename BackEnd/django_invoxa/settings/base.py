"""
Configuración BASE de Invoxa — lo que NO cambia entre entornos.

Aquí vive la definición del proyecto en sí: apps instaladas, middleware,
plantillas, las dos conexiones a Postgres, correo, sesión, throttling de DRF y
las constantes de negocio. Lo que sí depende de dónde corre el proyecto
(DEBUG, ALLOWED_HOSTS, orígenes CORS permitidos) vive en `local.py`.

Este módulo NO se usa directamente como DJANGO_SETTINGS_MODULE: se carga a
través de `django_invoxa.settings` (ver el `__init__.py` del paquete).

Los valores sensibles (SECRET_KEY, credenciales de BD y SMTP) se leen de
`BackEnd/.env` con python-dotenv. `os.environ[...]` sin default es a propósito:
si falta una clave, Django truena en el import en vez de arrancar a medias.
Ver `.env.example` para la forma del archivo.

Referencia: https://docs.djangoproject.com/en/6.0/ref/settings/
"""

import os
from pathlib import Path

from dotenv import load_dotenv

# Raíz del backend (la carpeta BackEnd/, donde viven manage.py y .env).
# OJO con los niveles: este archivo es BackEnd/django_invoxa/settings/base.py,
# así que hay que subir TRES (settings/ -> django_invoxa/ -> BackEnd/).
BASE_DIR = Path(__file__).resolve().parents[2]

load_dotenv(BASE_DIR / '.env')


# SECURITY WARNING: keep the secret key used in production secret!
# Valor real en BackEnd/.env (no versionado); ver .env.example para la forma.
SECRET_KEY = os.environ['SECRET_KEY']

# Application definition

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    #local apps
    'core',
    'api',
    'dashboard',
    'facturas',
    'proveedores',
    'usuarios',
    'perfil',
    'reportes',
    'historial',
    'configuracion',
    'notificaciones',
    'simulador',
    #third apps
    'corsheaders'
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    # CSRF (A9) — DECISION DOCUMENTADA, NO ES UN OLVIDO.
    # CsrfViewMiddleware sigue activo (no se quita ni se reordena), pero en
    # este proyecto NO llega a aplicarse sobre los endpoints de la API:
    #   - La autenticacion de Invoxa es propia: el login escribe
    #     request.session['num'] / ['rol_codigo'] a mano (ver
    #     usuarios/views/querys_login.py y core/permisos.py) y nunca pasa por
    #     django.contrib.auth.login().
    #   - Por eso request.user siempre es AnonymousUser, y el enforcement real
    #     de CSRF en DRF vive en SessionAuthentication.enforce_csrf(), que solo
    #     se dispara cuando hay un usuario autenticado de contrib.auth. Como
    #     nunca lo hay, ese chequeo jamas corre.
    # La proteccion real contra peticiones cross-site en este proyecto es la
    # combinacion de: CORS_ALLOWED_ORIGINS (allowlist fija, NO
    # CORS_ORIGIN_ALLOW_ALL) + CORS_ALLOW_CREDENTIALS + la cookie de sesion con
    # SameSite (ver SESSION_COOKIE_SAMESITE mas abajo).
    # Decision: no se implementa CSRF de doble token, porque obligaria a tocar
    # los 8 componentes del frontend que hacen fetch. El estado actual se
    # acepta y se documenta aqui.
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'django_invoxa.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        #implementar templates
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'django_invoxa.wsgi.application'


# Database
# https://docs.djangoproject.com/en/6.0/ref/settings/#databases

#implementar variables de entorno para no compromenter la base de datos
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': os.environ['DB_NAME'],
        'USER': os.environ['DB_USER'],
        'PASSWORD': os.environ['DB_PASSWORD'],
        'HOST': os.environ.get('DB_HOST', '127.0.0.1'),
        'PORT': os.environ.get('DB_PORT', '5433'),
        'OPTIONS': {
            'client_encoding': 'UTF8',
        }
    },
    # BD dedicada a la bitácora de movimientos de facturas (módulo Historial,
    # ver docker-compose.movimientos.yml). Misma info de conexión que 'default',
    # solo cambia el nombre de la bd y el puerto del host. No se migra con el
    # ORM (no hay modelos declarados sobre este alias): se usa siempre vía
    # django.db.connections['movimientos'], igual que 'default' se usa vía
    # django.db.connection en el resto del proyecto.
    'movimientos': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': os.environ.get('DB_NAME_MOVIMIENTOS', 'invoxa_movimientos_db'),
        'USER': os.environ.get('DB_USER_MOVIMIENTOS', os.environ['DB_USER']),
        'PASSWORD': os.environ.get('DB_PASSWORD_MOVIMIENTOS', os.environ['DB_PASSWORD']),
        'HOST': os.environ.get('DB_HOST_MOVIMIENTOS', os.environ.get('DB_HOST', '127.0.0.1')),
        'PORT': os.environ.get('DB_PORT_MOVIMIENTOS', '5434'),
        'OPTIONS': {
            'client_encoding': 'UTF8',
        }
    }
}

# Password validation
# https://docs.djangoproject.com/en/6.0/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Internationalization
# https://docs.djangoproject.com/en/6.0/topics/i18n/

LANGUAGE_CODE = 'en-us'

TIME_ZONE = 'UTC'

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/6.0/howto/static-files/

STATIC_URL = 'static/'

EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
EMAIL_HOST = os.environ.get('EMAIL_HOST', 'smtp.gmail.com')
EMAIL_PORT = int(os.environ.get('EMAIL_PORT', '587'))
EMAIL_USE_TLS = os.environ.get('EMAIL_USE_TLS', 'True') == 'True'
EMAIL_HOST_USER = os.environ['EMAIL_HOST_USER']
EMAIL_HOST_PASSWORD = os.environ['EMAIL_HOST_PASSWORD']
DEFAULT_FROM_EMAIL = os.environ.get('DEFAULT_FROM_EMAIL', EMAIL_HOST_USER)

# Cuenta dedicada (solo lectura, IMAP) para la ingesta automática de facturas
# XML por correo. Credenciales en BackEnd/.env (no versionado).
GMAIL_INGESTA_USER = os.environ.get('GMAIL_INGESTA_USER')
GMAIL_INGESTA_APP_PASSWORD = os.environ.get('GMAIL_INGESTA_APP_PASSWORD')

# Sin esto el navegador no manda la cookie de sesión entre el frontend
# (servido por XAMPP) y el backend (localhost:8000), aunque el fetch use
# credentials:'include'. Necesario para el RBAC basado en request.session.
CORS_ALLOW_CREDENTIALS = True

# --- Sesión ---
# Explícito a propósito (A9): es el default de Django, pero al ser una de las
# tres piezas que sí protegen contra peticiones cross-site (junto con
# CORS_ALLOWED_ORIGINS y CORS_ALLOW_CREDENTIALS, ver el comentario de CSRF en
# MIDDLEWARE), queda declarado en código y no heredado en silencio.
SESSION_COOKIE_SAMESITE = 'Lax'

# Expiración de sesión (M3). Antes no había ninguna configurada, así que
# aplicaba el default de Django: 2 semanas de vida para la cookie, y sin
# caducar al cerrar el navegador.
SESSION_COOKIE_AGE = 8 * 3600  # 8 horas
SESSION_EXPIRE_AT_BROWSER_CLOSE = True

# --- Límite de peticiones (rate limiting, H6) ---
# Throttling nativo de DRF (no requiere instalar nada; se apoya en el cache de
# Django, el mismo LocMemCache que ya usan los códigos de recuperación). Como
# Invoxa NO usa la autenticación de DRF (la sesión es propia, escrita a mano en
# request.session), para DRF TODA petición es anónima y el conteo es POR IP.
#
# Consecuencia en localhost: todos los usuarios comparten la misma IP
# (127.0.0.1), así que el cupo global es compartido. Por eso 'anon' es MUY
# holgado (2000/hora): el frontend hace polling de notificaciones cada 45 s por
# usuario más las varias llamadas que el dashboard dispara de golpe al navegar,
# y un límite corto rompería la app. 2000/h es un techo anti-abuso, no un freno
# al uso normal.
#
# El scope 'acceso' (30/min) es más estricto y aplica SOLO a los endpoints de
# acceso público (login y recuperación de contraseña) vía throttle_scope en sus
# vistas: corta ráfagas automatizadas de fuerza bruta sin molestar a una
# persona real (nadie teclea 30 logins por minuto). Es COMPLEMENTARIO al bloqueo
# por intentos fallidos que ya existe (tabla login_intentos, 5 intentos/15 min,
# responde 429): aquel es por usuario, este es por IP.
REST_FRAMEWORK = {
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.ScopedRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'anon': '2000/hour',
        'acceso': '30/min',
    },
}

# --- Negocio: carga de facturas por XML (CFDI) ---
# RFC de Invoxa como receptor del CFDI. Toda factura cargada debe tener este RFC
# en cfdi:Receptor/@Rfc; si no coincide, la carga se rechaza.
# Este valor es solo el *respaldo*: la fuente de verdad es CONFIGURACION_SISTEMA.rfc
# (editable desde la pantalla de Configuración) una vez que su SQL se aplique a mano.
RFC_RECEPTOR_INVOXA = os.environ.get('RFC_RECEPTOR_INVOXA', 'ISO260115AB3')

