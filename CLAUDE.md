# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Invoxa is an invoice management system (facturas, proveedores, pagos) with a Django REST
Framework backend and a vanilla-JS/HTML/CSS frontend (no build step, no framework). The
frontend is served as static files (via XAMPP) and the backend as a separate Django API
server.

## Setup and commands

Backend lives in `BackEnd/`. Frontend lives in `FrontEnd/` and is served directly as static
files (e.g. by XAMPP) — there is no bundler/build step.

```bash
# Start Postgres (from BackEnd/, where docker-compose.yml lives)
cd BackEnd && docker-compose up -d

# Activate the venv (already present at BackEnd/venv_invoxa)
source venv_invoxa/bin/activate      # Linux/macOS
venv_invoxa\Scripts\activate         # Windows

# Install dependencies
pip install -r requirements.txt

# Apply migrations (Django only manages schema; see "Database" below)
python manage.py migrate

# Run the dev server (http://localhost:8000)
python manage.py runserver

# Run tests (core/tests.py is currently a stub)
python manage.py test
```

Postgres runs in Docker on host port **5433** (mapped to container 5432), db `invoxa_db`,
user `invoxa_admin` — see `BackEnd/docker-compose.yml` and `DATABASES` in `settings.py`.
Credentials in `settings.py` (DB, SMTP) are development defaults checked into source, not
real secrets.

There is no test suite, linter, or frontend build tooling configured beyond Django's
built-in `manage.py test`.

## Backend architecture (`BackEnd/core/`)

The backend follows a **views → services → raw SQL** pattern rather than idiomatic
Django ORM usage. Django's ORM (`models.py`) exists mainly to describe table shape for
migrations/serializers; almost all actual reads/writes go through `django.db.connection`
executing raw SQL, calling Postgres **stored procedures** (`CALL sp_...`) or **views**
defined in `database/`.

- `models.py` — one class per Postgres table, mapped with explicit `db_table`/`db_column`
  (tables/columns are Spanish, snake_case, e.g. `factura`, `fecha_emision`).
- `serializers.py` — DRF `ModelSerializer`s per model; only used for the pieces of CRUD
  still going through the ORM (e.g. password hashing in `UsuarioSerializer`).
- `views/*.py` — one file per feature area, each exporting one or more `APIView` classes.
  Views validate the request shape/required fields and delegate business logic to a
  service; they translate service exceptions into HTTP status codes.
- `services/*.py` — one file per feature area, mirroring `views/`. Contains the actual
  SQL (`cursor.execute(...)`, `CALL sp_xxx(...)`) and business rules. This is the layer
  to change when altering behavior, not the views.
- Both `views/__init__.py` and `services/__init__.py` re-export the public
  classes/functions — **always add new views/services to these `__init__.py` files**,
  since `core/urls.py` and other modules import from the package root, not the file.
- `core/urls.py` registers one `path()` per endpoint under `/api/` (mounted in
  `BackEnd/urls.py`); there's no `DefaultRouter`-based ViewSet usage even though the
  router is present (empty `router.urls`, kept for future use).
- `utils/mailer.py` — sends verification-code emails via `yagmail`/Gmail SMTP.
- `utils/codigo_store.py` — in-memory dict (`codigos_recuperacion`) used as ephemeral
  storage for password-recovery codes; not persisted, resets on server restart.

### Database (`BackEnd/database/*.sql`)

Schema, stored procedures, and views live as raw SQL files, applied manually via
`docker exec -i invoxa_postgres psql ...` (see steps in `notas.md`) — they are **not**
Django migrations:

- `create.sql` — table definitions (source of truth for schema shape).
- `insert.sql` — seed/test data (estados, roles, usuarios, proveedores, facturas).
- `sp.sql` — stored procedures (`sp_insertar_factura`, `sp_insertar_factura_cfdi`, ...)
  that encapsulate validation + insert logic; services call these via `CALL`.
- `views.sql` — SQL views that feed the dashboard KPIs/charts.
- `query.sql` — ad hoc reference queries.

When adding a new stored procedure or view, add it to the relevant `.sql` file and note
in the PR/commit that it must be applied manually to any existing database (there is no
migration runner for these).

### CFDI / XML invoice ingestion

`services/carga_xml_facturas_svc.py` parses CFDI 4.0 XML invoices with `lxml`. It's
written to operate on raw XML **bytes**, not an HTTP request, specifically so a future
IMAP-based auto-ingestion path can reuse `registrar_factura_xml()` without duplicating
parse/validate/insert logic — preserve that boundary when touching this file. Business
rules enforced here (receptor RFC must match `settings.RFC_RECEPTOR_INVOXA`, emisor must
be a pre-registered `proveedor`, at least one concepto, etc.) raise `CargaXmlError` with
an HTTP status attached, which the view maps directly to the response.

See `BackEnd/database/notas_pendientes_xml.md` for known, deliberately deferred gaps in
this feature (no UUID-based dedup yet, no folio/serie columns, multi-concepto CFDIs
collapse to a single synthetic line, no IMAP ingestion yet) — don't "fix" these without
checking that doc first, they're scoped-out on purpose.

## Frontend architecture (`FrontEnd/`)

No framework, no build step, no npm packages — plain ES modules loaded directly by the
browser. `index.html` is the single shell page; everything else is injected at runtime.

- `Js/Url.js` — the routing table: maps a logical component name (`dashboard`,
  `facturas`, `proveedores`, ...) to its folder under `Components/`. Adding a new page
  section means adding an entry here.
- `Js/Servicios.js` (`Componentes()`) — the component loader. Given a `{parent, url}`
  entry, it fetches `Components/<name>/<name>.html`, injects it into
  `#<parent>`, then dynamically `import()`s `Components/<name>/Methods/<name>.js` and
  calls its exported `init()` if present. Cache-busting query params are added on every
  load.
- `Js/Main.js` — bootstraps the app on `window load`: checks `sessionStorage`'s
  `invoxa_session` key (redirects to login and throws if absent), then loads
  `header`/`sidemenu`/`dashboard` into their containers. Also exports
  `cargarComponente(nombre)`, used by nav clicks to swap the `#content` section.
- Each `Components/<feature>/` folder follows the same shape: `<feature>.html`
  (markup fragment, not a full page), `Methods/<feature>.js` (exports `init()`, wires up
  DOM events and calls the backend API), `Styles/` (scoped CSS for that feature).
- `Api/` holds static assets (images/icons) organized by the feature that uses them, not
  API responses despite the name.

To add a new frontend page: create `Components/<name>/{<name>.html, Methods/<name>.js,
Styles/}`, add an entry in `Js/Url.js`, and add a nav trigger that calls
`cargarComponente('<name>')`.

## Cross-cutting notes

- Language: UI strings, DB tables/columns, and most code comments are in Spanish;
  identifiers in Python are generally Spanish too (`facturas`, `proveedor`, `contrasena`).
- Auth is custom (not Django's `contrib.auth` session system): `LoginService` checks
  `usuario`/`contraseña` directly against the DB, and the frontend gates all pages on a
  `invoxa_session` key in `sessionStorage` (see `Js/Main.js`).
- CORS is restricted via `django-cors-headers` to a fixed localhost origin list in
  `settings.py` (`CORS_ALLOWED_ORIGINS`) — update this if the frontend is served from a
  different host/port.
