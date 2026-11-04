# `BackEnd/database/` — SQL de `invoxa_db`

El esquema, los stored procedures y las vistas de Invoxa viven aquí como **SQL crudo** y se
aplican **a mano**. No son migraciones de Django: `manage.py migrate` solo gestiona lo que
Django ya tiene migrado, la fuente de verdad del esquema son estos archivos.

## Organización

| Carpeta | Archivo | Qué es |
|---|---|---|
| `esquema/` | `create.sql` | Definición de tablas e índices. **Script destructivo** (ver abajo). |
| `esquema/` | `migrate.sql` | Cambios incrementales e idempotentes sobre una BD que ya existe. |
| `procedimientos/` | `sp.sql` | Stored procedures (`sp_insertar_factura`, `sp_actualizar_persona`, …) que los services invocan con `CALL`. |
| `vistas/` | `views.sql` | Vistas que alimentan KPIs, gráficas y listados (`VW_Dashboard_KPI`, `VW_Facturas`, …). |
| `semillas/` | `insert.sql` | Datos semilla de desarrollo: estados, roles, usuarios, proveedores, facturas de prueba. |
| `consultas/` | `query.sql` | Queries de referencia ad hoc, dejadas como documentación de diseño. |
| `consultas/` | `sanity_db.sql` | Verificación de **solo lectura**: confirma que índices y datos quedaron como se espera. |
| (raíz) | `init_db.sql` | Orquestador de referencia para una instalación desde cero; incluye a los demás con `\ir`. |

La BD de auditoría del módulo `historial` es **otra base** (`invoxa_movimientos_db`) y tiene su
propia carpeta con el mismo criterio: `BackEnd/database_movimientos/{esquema,vistas}/`.

## ⚠️ `create.sql` es SOLO para inicializar desde cero

`esquema/create.sql` empieza con `DROP DATABASE` + `CREATE DATABASE`. **Nunca** lo corras
contra una base con datos: los borra. Para una BD que ya existe:

- Cambios de esquema → `esquema/migrate.sql` (idempotente, pensado para re-correrse).
- SP o vista nueva → aplica **solo ese bloque** `CREATE OR REPLACE`, no el archivo entero.

## Cómo aplicar

Instalación desde cero (Postgres corriendo en Docker, puerto 5433 del host):

```bash
# Ver el orden y las advertencias antes de lanzarlo
cat BackEnd/database/init_db.sql

# Opción A — psql interactivo, siguiendo init_db.sql
docker exec -i invoxa_postgres psql -U invoxa_admin -d postgres < BackEnd/database/esquema/create.sql
docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db  < BackEnd/database/esquema/migrate.sql
docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db  < BackEnd/database/procedimientos/sp.sql
docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db  < BackEnd/database/vistas/views.sql
docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db  < BackEnd/database/semillas/insert.sql  # opcional

# Verificar el resultado (solo lectura)
docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db < BackEnd/database/consultas/sanity_db.sql
```

Un SP o una vista nueva sobre una BD existente, por fragmento:

```bash
docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db < bloque.sql
```

## Convenciones

- Tablas, columnas, procedimientos y vistas **en español** (`factura`, `fecha_emision`,
  `sp_insertar_factura`, `VW_Dashboard_KPI`).
- Las vistas de Postgres **no aceptan parámetros**: el `WHERE` parametrizado va en la query
  del service que la consume, no dentro de la vista.
- Al agregar un SP o una vista: se escribe en el `.sql` que le toca **y se anota que hay que
  aplicarlo a mano**. No hay runner de migraciones para esto.
