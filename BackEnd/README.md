# Invoxa — Backend

API REST en Django REST Framework sobre Postgres. La lógica de negocio pesada vive en **SQL
crudo** (stored procedures y vistas), no en el ORM.

Para levantar el sistema completo (BD + backend + frontend) desde cero, ver el
[`README.md` de la raíz](../README.md). Esto es la referencia del backend en sí.

---

## Comandos

```bash
# Postgres (dos contenedores: invoxa_db en 5433, invoxa_movimientos_db en 5434)
docker-compose up -d

# Entorno virtual
source venv_invoxa/bin/activate      # Linux/macOS
venv_invoxa\Scripts\activate         # Windows
pip install -r requirements.txt

# Migraciones de Django (solo sesiones/admin; el esquema de negocio NO se migra, ver abajo)
python manage.py migrate

# Servidor de desarrollo
python manage.py runserver           # http://localhost:8000

# Validar el proyecto y correr las pruebas
python manage.py check
python manage.py test

# Disparar los reportes programados a mano, sin esperar al scheduler
python manage.py ejecutar_reportes_programados
```

La configuración sensible (SECRET_KEY, credenciales de BD y SMTP) se lee de `.env` con
python-dotenv; `.env.example` documenta las claves. Si falta una, Django truena con `KeyError`
al importar la configuración: es deliberado, para no arrancar a medias.

## Estructura

```
BackEnd/
├── manage.py
├── django_invoxa/          paquete de proyecto
│   ├── settings/           base.py (lo que no cambia) + local.py (DEBUG, hosts, CORS)
│   ├── urls.py             monta api/ bajo /api/
│   └── wsgi.py, asgi.py
├── database/               SQL de invoxa_db, por tipo — ver database/README.md
├── database_movimientos/   SQL de la BD de auditoría (historial)
├── core/                   transversal, sin endpoints propios
├── api/                    SOLO urls.py: TODAS las rutas /api/... en un archivo
├── simulador/              herramienta de desarrollo, no negocio — ver simulador/README.md
└── <app>/                  una app por módulo del producto
    ├── views/
    │   ├── <archivo>.py
    │   └── __init__.py     reexporta cada view
    ├── services/
    │   ├── <archivo>_svc.py
    │   └── __init__.py     reexporta cada service
    └── apps.py
```

### Apps

| App | Rol |
|---|---|
| `core` | Compartido: `models.py` (forma de las tablas), `permisos.py` (RBAC), `scheduler.py` (un solo APScheduler), `errores/`, `utils/`. Sin endpoints. |
| `api` | Solo `urls.py`: registra **todos** los `path()` de `/api/...`. Sin lógica. |
| `dashboard` | KPIs y gráficas |
| `facturas` | Listado/detalle, alta manual, carga de CFDI por XML, ingesta por correo, autorizar, rechazar, pagar, descargas |
| `proveedores` | Catálogo, sucursales, contactos |
| `usuarios` | Login/logout, recuperación de contraseña, gestión de usuarios |
| `perfil` | Autoservicio: datos personales y cambio de contraseña |
| `reportes` | KPIs, generación y programación de `.xlsx` |
| `historial` | Auditoría de movimientos (**BD separada**, alias `movimientos`) |
| `notificaciones` | Campana interna: alertas de vencimiento, XML pendientes, etc. |
| `configuracion` | Parámetros globales del sistema |
| `simulador` | **Desarrollo**, no negocio: genera tráfico de facturas de prueba |

## El patrón: views → services → SQL

Las tres capas, y qué va en cada una:

1. **`views/*.py`** — `APIView` que valida la **forma** del request (campos obligatorios,
   tipos) y traduce excepciones a HTTP. Nada de reglas de negocio aquí.
   - `ServiceError` → se responde con su `.status` y su `.mensaje` (400-403, mensaje legítimo).
   - `except Exception` → `respuesta_error_interno(logger, contexto)`, que loguea la traza real
     y devuelve un 500 **genérico**. El detalle nunca viaja al cliente.
   - Ambos se importan de `core.errores`.
2. **`services/*.py`** — la lógica real y el SQL, vía `django.db.connection`:
   `CALL sp_xxx(...)` o `SELECT` sobre una vista. **Esta es la capa que se toca al cambiar
   comportamiento.**
3. **`database/*.sql`** — los stored procedures y vistas que los services invocan.

### Reglas que no se rompen

- **Toda view/service nueva se reexporta en el `__init__.py` de su paquete.** Tanto
  `api/urls.py` como las propias views importan desde la raíz del paquete
  (`from facturas.services import ...`), no del archivo. Olvidarlo rompe el import.
- **Las rutas van en `api/urls.py`**, no en un `urls.py` por app.
- **Las vistas de Postgres no aceptan parámetros**: el `WHERE` parametrizado va en la query del
  service, no dentro de la vista.
- **Todo en español**: tablas, columnas, SPs, vistas, clases, funciones y comentarios
  (`factura`, `fecha_emision`, `sp_insertar_factura`, `VW_Dashboard_KPI`).
- **Un solo scheduler**: `core/scheduler.py`. Una app con jobs se registra ahí, no crea el suyo.

## Control de acceso

Sesión propia (no `contrib.auth.login()`): el login escribe `request.session['num']` y
`['rol_codigo']`. Las views que mutan o exponen datos sensibles llevan `RolRequeridoMixin` de
`core/permisos.py` con su lista `roles_permitidos`:

```python
class AutorizarFacturaView(RolRequeridoMixin, APIView):
    roles_permitidos = ['ADM', 'GGL', 'GDA']
```

Roles: `ADM` administrador, `GGL` gerente general, `GDA` gerente de área, `CPP` cuentas por
pagar. Sin sesión → 401; con sesión pero rol no permitido → 403. El mapeo completo de
endpoints a roles está en `.claude/Contexto/Backend/2-estructura-backend.md`.

Los endpoints de login y recuperación de contraseña declaran `throttle_scope = 'acceso'`
(30/min por IP), además del bloqueo por intentos fallidos de `LoginService`.

## Base de datos: el SQL se aplica A MANO

El esquema de negocio **no** se gestiona con migraciones de Django. La fuente de verdad son los
archivos de `database/`, agrupados por tipo (`esquema/`, `procedimientos/`, `vistas/`,
`semillas/`, `consultas/`). El índice y el orden de aplicación están en
[`database/README.md`](database/README.md).

> ### ⚠️ `esquema/create.sql` es SOLO para inicializar desde cero
>
> Empieza con `DROP DATABASE` + `CREATE DATABASE`. **Nunca** lo corras contra una base con
> datos: los borra.
>
> Para una BD que ya existe:
> - cambios de esquema → `esquema/migrate.sql` (idempotente, pensado para re-correrse);
> - SP o vista nueva → aplica **solo ese bloque**, no el archivo entero:
>   ```bash
>   docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db < bloque.sql
>   ```

Al agregar un SP o una vista: se escribe en el `.sql` que le toca **y se avisa que hay que
aplicarlo a mano**. No hay runner de migraciones para esto.

`manage.py migrate` sigue siendo necesario, pero solo para lo que Django sí gestiona
(sesiones, admin, contenttypes).

## CORS

`CORS_ALLOWED_ORIGINS` (en `django_invoxa/settings/local.py`) es una **allowlist fija** de
orígenes locales: `http://localhost` y `:80` (build servido por XAMPP), `:5173` (dev server de
Vite) y `:5500` (Live Server del frontend viejo). Con `CORS_ALLOW_CREDENTIALS = True` el
comodín no es válido, así que **nunca** `CORS_ORIGIN_ALLOW_ALL`. Si sirves el frontend desde
otro host o puerto, agrégalo a esa lista.

## Alcance: solo localhost

No hay configuración de HTTPS, cookies `Secure`, HSTS ni dominios externos, ni siquiera apagada
detrás de una bandera. Lo que habría que agregar el día que se despliegue está en
`.claude/Contexto/Backend/2-estructura-backend.md`, sección "Antes de publicar Invoxa fuera de
localhost", que es la única fuente de esa configuración.

## Limitaciones conocidas (son decisiones, no bugs)

- **Autenticación propia**, no el sistema de sesiones de `contrib.auth`. De `contrib.auth` se
  usan **solo** los hashers de contraseña (`core/utils/contrasenas.py`).
- **`DefaultRouter` vacío** en `api/urls.py`: está ahí para uso futuro, a propósito.
- **`core/tests.py` es un stub.** Las pruebas reales viven en `facturas/tests.py`.
- **Gaps de CFDI diferidos**: sin dedup por UUID, sin columnas folio/serie, CFDI multi-concepto
  colapsados.
