# Organización del backend — carpetas, funciones y verificación

Cómo se organiza `BackEnd/` y qué funciones usar para trabajar con orden. Complementa a
`2-estructura-backend.md` (detalle por app) y a `1-reglas.md` (política que manda).

## Árbol canónico

```
BackEnd/
├── manage.py                  entry de Django (settings en django_invoxa/)
├── django_invoxa/             paquete de proyecto: paquete settings/ (base.py, local.py),
│                              urls.py, wsgi.py, asgi.py
├── docker-compose.yml         Postgres (puerto 5433 host → 5432 contenedor)
├── venv_invoxa/               venv de desarrollo — NO se toca ni se indexa
├── database/                  SQL crudo de invoxa_db, por tipo (ver database/README.md):
│   ├── esquema/               create.sql (destructivo), migrate.sql (incremental)
│   ├── procedimientos/        sp.sql
│   ├── vistas/                views.sql
│   ├── semillas/              insert.sql
│   ├── consultas/             query.sql (referencia), sanity_db.sql (verificación)
│   └── init_db.sql            orquestador de instalación desde cero (\ir a los de arriba)
├── database_movimientos/      SQL de la BD de auditoría (historial): esquema/, vistas/
├── core/                      transversal: models (forma de tablas), utils/, errores/,
│                              permisos.py, scheduler.py — sin endpoints propios
├── api/                       SOLO urls.py: registra todos los path() de /api/...
└── <app>/                     una app por módulo del frontend:
    ├── views/                 APIView: validan forma del request + traducen excepciones
    │   ├── <archivo>_views.py
    │   └── __init__.py        ← reexporta CADA view nueva (obligatorio)
    ├── services/              lógica real: SQL crudo, CALL sp_..., reglas de negocio
    │   ├── <archivo>_svc.py
    │   └── __init__.py        ← reexporta CADA service nuevo (obligatorio)
    ├── apps.py                puede arrancar scheduler (guard RUN_MAIN)
    └── scheduler.py           (solo si la app tiene jobs)
```

## Reglas de organización

1. **Una app por módulo**, con el mismo nombre que su carpeta en `FrontEnd/src/paginas/`.
2. **Nada de lógica en `views/`.** Si el cambio es comportamiento, es cambio de `services/`.
   La view solo valida forma del request y traduce `ServiceError` a códigos HTTP.
3. **Todo view/service nuevo se reexporta en el `__init__.py` de su paquete.** Los imports se
   hacen desde la raíz del paquete (`from facturas.services import ...`), nunca desde el archivo.
   Olvidar esto rompe el import.
4. **SQL crudo en `database/`, agrupado por tipo** (`esquema/`, `procedimientos/`,
   `vistas/`, `semillas/`, `consultas/`) — un SP por procedimiento, una vista por consulta
   reutilizable. `esquema/create.sql` es SOLO para inicialización desde cero (tiene DROP
   DATABASE): SQL nuevo a BD existente se aplica a mano por fragmento, nunca corriendo
   `create.sql`. El índice de la carpeta está en `BackEnd/database/README.md`.
5. **Las vistas de Postgres no aceptan parámetros**: el `WHERE` parametrizado va en la query
   del service, no en la vista.
6. **Nombres en español** en todo: tablas, columnas, SPs, vistas, clases, funciones
   (`factura`, `fecha_emision`, `sp_insertar_factura`, `VW_Dashboard_KPI`).
7. **DB separada para auditoría**: `database_movimientos/` con alias `'movimientos'` en
   `BackEnd/django_invoxa/settings/base.py` — no mezclar con `database/`.
8. **Sin tooling nuevo** (pip, linters, CI) salvo Graphify, que ya está aprobado.
9. **El scheduler es único y compartido**: `core/scheduler.py`; una app nueva con jobs se
   registra ahí, no crea su propio scheduler.

## Funciones de trabajo

| Función | Comando | Cuándo |
|---|---|---|
| Validar proyecto | `python manage.py check` | antes de reportar un cambio como hecho |
| Correr servidor | `python manage.py runserver` | probar endpoints (host 127.0.0.1:8000) |
| Probar endpoint | `curl -i http://127.0.0.1:8000/api/<ruta>/` | verificar respuesta real (con `-H "Cookie: ..."` si exige sesión) |
| Ver dependencias | `graphify path "A" "B"` / `graphify affected "X"` | antes de tocar un service, ver qué lo consume |
| Ver hubs del repo | `graphify god-nodes` | entender dónde está el núcleo |
| Probar scheduler a mano | `python manage.py ejecutar_reportes_programados` | reportes sin esperar al scheduler |

## Verificación obligatoria antes de reportar

- `python manage.py check` sin errores.
- Si se afirma que un endpoint responde: probarlo con `runserver` + `curl` con la salida real,
  o decir explícitamente que no se probó.
- Si se agregó SP/vista: avisar en el reporte que hay que aplicarlo a mano
  (`docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db < bloque.sql`).
- Si se tocó la ingesta XML: operar sobre **bytes**, preservar `registrar_factura_xml()`
  (ya la reutiliza la ingesta IMAP).