# Invoxa

Sistema de gestión de facturas: recepción de CFDI, autorización, pago a proveedores,
reportes y auditoría. Backend en Django REST Framework sobre Postgres, frontend en React.

---

## Arquitectura en breve

**Cliente-servidor.** El frontend es una SPA que se sirve como archivos estáticos y habla con
el backend solo por HTTP/JSON; no comparten proceso ni plantillas.

**Monolito modular en capas.** El backend es una sola aplicación Django dividida en una app
por módulo del producto (`facturas`, `proveedores`, `usuarios`, `reportes`, …). Cada una
respeta el mismo corte:

```
views/      APIView: validan la FORMA del request y traducen excepciones a códigos HTTP
services/   la lógica de negocio y el SQL real
database/   stored procedures y vistas de Postgres
```

**La lógica pesada vive en SQL, no en el ORM.** Los services abren cursor con
`django.db.connection` e invocan stored procedures (`CALL sp_insertar_factura(...)`) o
consultan vistas (`VW_Dashboard_KPI`). Los modelos de Django existen sobre todo para
describir la forma de las tablas. El esquema se aplica **a mano** desde
`BackEnd/database/*.sql`: no son migraciones de Django.

**Autenticación propia.** El login valida credenciales contra la BD y escribe la sesión a
mano (`request.session['num']`, `['rol_codigo']`); no se usa `django.contrib.auth.login()`.
El control de acceso por rol (ADM, GGL, GDA, CPP) está en `core/permisos.py`.

## Árbol de primer nivel

| Carpeta | Qué es |
|---|---|
| `BackEnd/` | API Django REST Framework, SQL de Postgres, apps de negocio. Ver `BackEnd/README.md`. |
| `FrontEnd/` | SPA en React + Vite. **Es el frontend vigente.** Ver `FrontEnd/README.md`. |
| `.claude/Contexto/` | Documentación viva del proyecto (reglas de trabajo, estructura de cada stack). |

## Levantar todo desde cero

Requisitos: **Docker** (para Postgres), **Python 3.14** y **Node.js 20+**.

### 1. Postgres

Son **dos** bases: `invoxa_db` (negocio, puerto 5433 del host) y `invoxa_movimientos_db`
(auditoría del módulo Historial, puerto 5434).

```bash
cd BackEnd
docker-compose up -d
docker ps        # deben aparecer invoxa_postgres e invoxa_postgres_movimientos
```

### 2. Esquema de la base

El SQL se aplica **a mano**, una sola vez. `esquema/create.sql` es **destructivo** (hace
`DROP DATABASE`): úsalo solo para instalar desde cero.

```bash
# Desde la raíz del repo
docker exec -i invoxa_postgres psql -U invoxa_admin -d postgres  < BackEnd/database/esquema/create.sql
docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db < BackEnd/database/esquema/migrate.sql
docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db < BackEnd/database/procedimientos/sp.sql
docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db < BackEnd/database/vistas/views.sql
docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db < BackEnd/database/semillas/insert.sql   # datos de prueba

# BD de auditoría
docker exec -i invoxa_postgres_movimientos psql -U invoxa_admin -d invoxa_movimientos_db < BackEnd/database_movimientos/esquema/create.sql
docker exec -i invoxa_postgres_movimientos psql -U invoxa_admin -d invoxa_movimientos_db < BackEnd/database_movimientos/vistas/views.sql
```

Detalle y verificación en `BackEnd/database/README.md`.

### 3. Backend

```bash
cd BackEnd
cp .env.example .env         # rellena SECRET_KEY, credenciales de BD y SMTP
python -m venv venv_invoxa   # o usa el que ya existe
source venv_invoxa/bin/activate
pip install -r requirements.txt
python manage.py migrate     # solo lo que Django gestiona (sesiones, admin)
python manage.py runserver   # http://localhost:8000
```

Si falta una clave en `.env`, Django truena con `KeyError` al importar la configuración: es a
propósito, para no arrancar a medias.

### 4. Frontend

```bash
cd FrontEnd
npm install
npm run dev                  # http://localhost:5173
```

Para servirlo por XAMPP en `http://localhost`, `npm run build` genera `FrontEnd/dist/`.

Ambos orígenes (`:5173` y `:80`) ya están en la allowlist de CORS del backend
(`BackEnd/django_invoxa/settings/local.py`). Si sirves el frontend desde otro host o puerto,
agrégalo ahí o el navegador bloqueará las peticiones.

### 5. Comprobar que quedó arriba

```bash
curl -i http://localhost:8000/api/facturas/     # 401: la API responde y exige sesión
```

Luego entra al frontend y haz login con un usuario de `semillas/insert.sql`.

---

## Alcance: solo localhost

Invoxa corre **solo en localhost sobre HTTP**, a propósito. El código no contiene
configuración de HTTPS, dominios ni despliegue externo, ni siquiera apagada detrás de una
bandera. Lo que habría que agregar el día que se publique está documentado en
`.claude/Contexto/Backend/2-estructura-backend.md`, sección
"Antes de publicar Invoxa fuera de localhost".

## Documentación

| Archivo | Qué contiene |
|---|---|
| `BackEnd/README.md` | Comandos, apps, patrón views→services→SQL, cómo aplicar el SQL |
| `BackEnd/database/README.md` | Índice del SQL y orden de aplicación |
| `FrontEnd/README.md` | Stack, estructura y build del frontend React |
| `.claude/Contexto/Estructura-de-trabajo/1-reglas.md` | Reglas de trabajo — mandan sobre lo demás |
| `.claude/Contexto/Backend/2-estructura-backend.md` | Detalle por app, endpoints, RBAC, CFDI |
| `.claude/Contexto/Frontend/3-estructura-frontend.md` | Detalle por componente |
