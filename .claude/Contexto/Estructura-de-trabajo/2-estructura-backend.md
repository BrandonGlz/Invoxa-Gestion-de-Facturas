# 2 · Estructura del backend (`BackEnd/`)

Django REST Framework sobre Postgres, con la lógica real en SQL crudo (stored procedures y
vistas), no en el ORM. Las reglas sobre qué se puede tocar están en `1-reglas.md`.

## Puesta en marcha y comandos

```bash
# Levantar Postgres (desde BackEnd/, donde vive docker-compose.yml)
cd BackEnd && docker-compose up -d

# Activar el venv (ya existe en BackEnd/venv_invoxa)
source venv_invoxa/bin/activate      # Linux/macOS
venv_invoxa\Scripts\activate         # Windows

# Instalar dependencias
pip install -r requirements.txt

# Aplicar migraciones (Django solo gestiona el esquema; ver "Base de datos" abajo)
python manage.py migrate

# Levantar el servidor de desarrollo (http://localhost:8000)
python manage.py runserver

# Correr tests (core/tests.py es actualmente un stub)
python manage.py test

# Disparar reportes programados a mano, sin esperar al scheduler
python manage.py ejecutar_reportes_programados
```

Postgres corre en Docker en el puerto **5433** del host (mapeado al 5432 del contenedor),
base de datos `invoxa_db`, usuario `invoxa_admin` — ver `BackEnd/docker-compose.yml` y
`DATABASES` en `settings.py`. Las credenciales en `settings.py` (DB, SMTP) son valores de
desarrollo versionados en el código, no secretos reales.

No hay suite de tests, linter ni tooling de build más allá del `manage.py test` propio de
Django.

## Paquete de proyecto

El paquete de proyecto de Django se llama **`django_invoxa`** (vive en
`BackEnd/django_invoxa/`: `settings.py`, `urls.py`, `wsgi.py`, `asgi.py`,
`DJANGO_SETTINGS_MODULE=django_invoxa.settings`) — no confundir con la carpeta raíz
`BackEnd/`, que es solo el directorio del repo (contiene `manage.py`, `venv_invoxa`,
`database/` y todas las apps de Django).

## Una app de Django por módulo del frontend

El backend está dividido en una app por módulo, más dos apps transversales, en vez de una
sola app `core` monolítica:

- **`core/`** — no expone endpoints propios; contiene lo compartido entre todas las demás
  apps: `models.py` (una clase por tabla de Postgres, mapeada con `db_table`/`db_column`
  explícitos — las tablas/columnas están en español, snake_case, ej. `factura`,
  `fecha_emision`; existe sobre todo para describir la forma de las tablas, casi nada pasa
  por el ORM), `admin.py`, `migrations/` (squashado a un único `0001_initial.py`), y `utils/`
  con helpers compartidos: `scheduler.py` (un solo `BackgroundScheduler` de APScheduler para
  todo el proceso), `db.py` (`dictfetchall` para convertir cursores a listas de dicts),
  `archivos.py` (`obtener_columna_binaria`, `respuesta_archivo` para descargas), `errors.py`
  (clase base `ServiceError` para excepciones de negocio).
- **`api/`** — tampoco tiene lógica propia; solo `urls.py`, que importa las views de cada app
  de módulo y registra ahí **todos** los `path()` de `/api/...` (reemplaza lo que antes era
  `core/urls.py`). Se monta en `django_invoxa/urls.py` vía `path('api/', include('api.urls'))`.
  No hay uso de `DefaultRouter`/ViewSets aunque el router está presente (`router.urls` vacío,
  dejado para uso futuro).
- **Apps de módulo** — una por sección del frontend, con el mismo nombre que su carpeta en
  `FrontEnd/Components/`: `dashboard`, `facturas`, `proveedores`, `usuarios`, `perfil`,
  `reportes`, `historial`, `configuracion`.

### Patrón views → services → SQL crudo

Toda app de módulo con funcionalidad sigue el mismo patrón:

- **`views/*.py`** — clases `APIView` que validan la forma del request y los campos
  requeridos, delegan la lógica de negocio a un service, y traducen las excepciones del
  service a códigos HTTP.
- **`services/*.py`** — el SQL real (`cursor.execute(...)`, `CALL sp_xxx(...)`) y las reglas
  de negocio, vía `django.db.connection`, invocando **stored procedures** o **vistas**
  definidas en `database/`. **Esta es la capa que hay que modificar al cambiar
  comportamiento, no las views.**
- **`views/__init__.py` y `services/__init__.py`** reexportan las clases/funciones públicas
  de esa app. **Siempre agregar las views/services nuevas a estos `__init__.py`**, ya que
  tanto `api/urls.py` como los propios `views/*.py` de la app (para importar su service)
  importan desde la raíz del paquete, no del archivo.

### Estado actual por app

| App | Estado |
|---|---|
| `dashboard` | KPIs y gráficas (`KpiFacturasView`, `GraficaBarrasView`, `GraficaPastelView`) |
| `facturas` | Listado/detalle, alta manual (+ conceptos), autorizar, pagos (comprobante + PDF descargables), carga/descarga de XML, ingesta IMAP (incompleta) |
| `proveedores` | Listado (`ProveedoresListView`); antes vivía junto con facturas, se separó por ser módulo propio del frontend |
| `usuarios` | Login, recuperar contraseña y actualizar contraseña (flujo por correo con código) |
| `perfil` | Ver/editar datos personales y cambiar contraseña estando logueado |
| `reportes` | KPIs, tabla, generación/programación de `.xlsx` y descarga |
| `historial` | Auditoría de movimientos: KPI y listado (`KpiHistorialView`, `HistorialDetalleListView`). BD separada (`invoxa_movimientos_db`). Ya consumido por `facturas` en cada mutación de estado. |
| `configuracion` | App registrada, `views/`/`services/` **vacíos** — pendiente de implementar |

## Base de datos (`BackEnd/database/*.sql`)

El esquema, stored procedures y vistas viven como archivos SQL crudos, aplicados manualmente
vía `docker exec -i invoxa_postgres psql ...` (ver los pasos en `notas.md`) — **no** son
migraciones de Django.

- `create.sql` — definición de tablas (fuente de verdad de la forma del esquema).
- `insert.sql` — datos semilla/de prueba (estados, roles, usuarios, proveedores, facturas).
- `sp.sql` — stored procedures (`sp_insertar_factura`, `sp_insertar_factura_cfdi`,
  `sp_actualizar_persona`, `sp_actualizar_contrasena_perfil`, …) que encapsulan validación +
  lógica de inserción/actualización; los services las invocan vía `CALL`.
- `views.sql` — vistas que alimentan KPIs/gráficas de dashboard y reportes
  (`VW_Dashboard_KPI`, `VW_Grafica_Barras`, `VW_Grafica_Pastel`, `VW_Facturas`,
  `VW_Proveedores_List`, `VW_Reportes_KPI`, `VW_Reportes_List`,
  `VW_Reportes_Detalle_Facturas`).
- `query.sql` — queries de referencia ad hoc (incluye la query de detalle que se convirtió en
  `VW_Reportes_Detalle_Facturas`, dejada como referencia de diseño).

> Al agregar un stored procedure o vista nuevos: agregarlo al `.sql` correspondiente **y
> anotar en el reporte/commit que debe aplicarse a mano** a cualquier BD existente. No hay
> runner de migraciones para esto. Ver la regla de base de datos en `1-reglas.md`.

### Segunda conexión Postgres: `invoxa_movimientos_db`

El módulo `historial` usa una base de datos Postgres separada llamada **`invoxa_movimientos_db`**
(alias de conexión `'movimientos'` en `DATABASES` de `settings.py`), esquema en
`BackEnd/database_movimientos/` (mismo patrón de archivos `.sql` que `database/`).

`HistorialMovimientoService` en `historial/services/` registra un movimiento en cada mutación
de estado en `facturas` (inserción, autorización, rechazo, pago, etc.) vía `CALL
sp_registrar_movimiento(...)`. Los endpoints de `historial` consultan esa auditoría; `facturas`
las consume internamente sin exponerlas al frontend fuera de los logs.

## Carga de facturas por XML (CFDI)

`facturas/services/carga_xml_facturas_svc.py` parsea facturas XML CFDI 4.0 con `lxml`. Está
escrito para operar sobre **bytes** del XML crudo, no sobre un request HTTP, específicamente
para que una futura ruta de auto-ingesta por IMAP pueda reutilizar `registrar_factura_xml()`
sin duplicar la lógica de parseo/validación/inserción — **preservar ese límite** al tocar
este archivo.

Reglas de negocio que aplica (el RFC del receptor debe coincidir con
`settings.RFC_RECEPTOR_INVOXA`, el emisor debe ser un `proveedor` preregistrado, al menos un
concepto, etc.) lanzan `CargaXmlError` con un status HTTP adjunto, que la view mapea
directamente a la respuesta.

> **Leer `BackEnd/database/notas_pendientes_xml.md` antes de tocar esto.** Documenta gaps
> diferidos a propósito (sin dedup por UUID, sin columnas folio/serie, CFDI multi-concepto
> colapsados en una línea sintética, sin ingesta IMAP). Están fuera de alcance a propósito.

## Detalle de factura y descargas

Rutas de lectura complementarias a la ingesta CFDI, todas en la app `facturas` e indexadas
por `factura.num`:

- `GET /api/facturas/<num>/` (`FacturaDetalleView` → `FacturasService.get_factura_detalle`)
  devuelve el detalle completo (encabezado, emisor/proveedor, conceptos, banderas
  `tiene_pdf`/`tiene_xml`/`tiene_comprobante`) que alimenta el modal de "ver factura". 404 si
  no existe. El receptor **no** se almacena en la BD (Invoxa siempre es el receptor fijo del
  CFDI), así que ese campo siempre vuelve `None`/vacío.
- `GET /api/facturas/<num>/descargar-xml/` (`DescargaXmlFacturaView` →
  `facturas/services/descargar_xml_svc.py`) devuelve los bytes del CFDI original
  (`factura.factura_xml`) como adjunto `application/xml`. 404 si no existe o no tiene XML.
- `GET /api/facturas/<num>/descargar-pdf/` (`DescargaPdfFacturaView` →
  `facturas/services/descargar_pdf_svc.py`) devuelve el PDF (`factura.factura_pdf`) como
  adjunto `application/pdf`. 404 si no existe o no tiene PDF.
- `GET /api/facturas/<num>/descargar-comprobante/` (`DescargarComprobanteView` →
  `facturas/services/descargar_comprobante_svc.py`) devuelve el comprobante de pago
  (`comp_pago.archivo`) como adjunto `application/pdf` (MIME detectado según
  `comp_pago.archivo_tipo`). 404 si no existe pago con comprobante.

## Pago de facturas

Asistente de 2 pasos **en la UI** (paso 1: subir archivo del comprobante; paso 2: capturar
fecha/monto/cuenta y el checklist de facturas "Autorizadas" del mismo proveedor a cubrir —
el monto debe cuadrar exacto con la suma seleccionada) que se resuelve en una sola llamada al
backend:

- `PATCH /api/facturas/pago/` (`PagoFacturaView` → `PagoService.registrar_pago`) recibe
  `multipart/form-data` (archivo del comprobante + `fecha`/`monto_pagado`/`cuenta` +
  `facturas` (lista) + `num_usuario`). Valida proveedor único, monto exacto y estado
  "Autorizada"; crea el registro `comp_pago` (columnas `archivo` BYTEA, `archivo_tipo`
  VARCHAR) y actualiza las facturas cubiertas. Lanza `PagoError` (hereda de `ServiceError`,
  ver `core/errors.py`) si hay problemas.

## Perfil de usuario

App `perfil`, identificada por el `num` de `USUARIO` guardado en la sesión del frontend
(`sessionStorage.invoxa_session`):

- `GET /api/perfil/<num_usuario>/` (`PerfilView` → `PerfilService.obtener_perfil`) devuelve
  nombre, apellidos, correo y rol (JOIN `usuario`/`persona`/`rol`).
- `PATCH /api/perfil/<num_usuario>/` actualiza `nombre_pila`/`prim_apell`/`seg_apell`/`correo`
  vía `sp_actualizar_persona`.
- `PATCH /api/perfil/<num_usuario>/contrasena/` (`ActualizarContrasenaPerfilView`) cambia la
  contraseña vía `sp_actualizar_contrasena_perfil`, que **sí exige la contraseña actual**
  como confirmación de identidad (401 si no coincide) — a diferencia del flujo de
  recuperación por correo de `usuarios`, que usa un código porque el usuario no la recuerda.

Las contraseñas se guardan y comparan en texto plano. Es una limitación conocida del
proyecto — ver `1-reglas.md`.

## Reportes

App `reportes`: KPIs y tabla de `GET /api/reportes/` (`VW_Reportes_KPI`/`VW_Reportes_List`,
mismo patrón que dashboard/facturas), más la generación del `.xlsx` que se guarda en
`reporte.reporte_xlsx` (columna `BYTEA` de `REPORTE`, mismo patrón que
`factura.factura_pdf`/`factura_xml`).

### Dos niveles, cuatro endpoints

El modal de "Configuración" (engrane) es *nivel sistema* (`alcance='sistema'`, aplica para
todos); el modal "+ Generar" es *nivel personal* (`alcance='personal'`, solo para quien lo
dispara). Cada uno tiene endpoint propio en vez de uno parametrizado por `alcance`, **a
propósito**, para poder divergir su lógica más adelante (permisos, etc.) sin condicionales:

- **`POST /api/reportes/generar-sistema/`** y **`.../generar-personal/`**
  (`reportes/services/generar_reporte_svc.py`) — generan un reporte **de inmediato**, solo
  válido para frecuencia `mensual`. Reciben `dia_desde`/`mes_desde`/`dia_hasta`/`mes_hasta`
  (sin año — el formulario no pide año, es una plantilla día/mes que se repite cada ciclo) +
  `proveedores` + `num_usuario`.
  - **Regla de negocio:** el rango no puede abarcar más de un mes de diferencia entre
    mes-desde y mes-hasta (validada en `reportes.js` **y otra vez** en el backend, por si se
    llama directo a la API).
  - `_construir_fechas` decide el año de "hasta" según si su mes es menor al de "desde"
    (cruce de año, ej. diciembre → enero).
  - Consultan `VW_Reportes_Detalle_Facturas` (`WHERE fecha_emision BETWEEN … AND
    proveedor_id = ANY(...)`, sin ese `WHERE` en la vista misma porque las vistas de Postgres
    no aceptan parámetros), arman el `.xlsx` con `openpyxl` (una fila por línea de concepto,
    columnas en `COLUMNAS_DETALLE`), insertan el `REPORTE` (nombre con formato fijo
    `reporte-<frecuencia>-<sistema|personal>`) y asocian las facturas en `REPORTE_FACTURA`.
    404 si no hay facturas en el rango.
- **`POST /api/reportes/programar-sistema/`** y **`.../programar-personal/`**
  (`reportes/services/programar_reporte_svc.py` → `guardar_programacion`) — para frecuencia
  `diario`/`semanal`: **no generan nada de inmediato**, solo guardan la programación en
  `PROGRAMACION_REPORTE` (+ proveedores en `PROGRAMACION_REPORTE_PROVEEDOR`).
- **`GET /api/reportes/<num>/descargar/`** (`descargar_reporte_svc.py`, mismo patrón que
  `facturas/services/descargar_xml_svc.py`) devuelve el `.xlsx` como adjunto.

### Scheduler para diario/semanal

El scheduler corre un `BackgroundScheduler` de APScheduler **dentro del proceso** de Django
(no depende de cron ni del Task Scheduler del SO). Está centralizado en `core/scheduler.py`
(`obtener_scheduler()`) y se arranca desde los `apps.py` de `reportes` y `facturas` vía
`scheduler.iniciar()`, con guard de `RUN_MAIN`/`sys.argv` para no duplicarse por el
autoreloader de `runserver`.

Jobs registrados:
- **`reportes_programados`** — cada minuto, revisa `PROGRAMACION_REPORTE` y dispara las que
  les toca hoy (diario siempre, semanal solo su `dia_semana`) y no se hayan corrido hoy
  (`ultima_ejecucion`). El rango es "1 día atrás" (diario) o "7 días atrás" (semanal) hasta
  hoy, reutilizando `generar_reporte_svc.py`.
- **`ingesta_correo_facturas`** — cada N minutos (configurable), verifica buzón IMAP e ingesta
  XML CFDI no duplicados (ver `facturas/services/ingesta_correo_svc.py`).

`manage.py ejecutar_reportes_programados` corre el job `reportes_programados` a mano — útil
para probar sin esperar al scheduler, o como alternativa si se prefiere engancharlo a cron en
vez del scheduler en proceso.

## Autenticación y CORS

- La autenticación es **propia**, no el sistema de sesiones `contrib.auth` de Django.
  `usuarios.LoginService` valida `usuario`/`contraseña` directamente contra la BD (JOIN a
  `persona`/`rol`) y devuelve el objeto de sesión completo (`num`, `usuario`, `nombre_pila`,
  `prim_apell`, `seg_apell`, `correo`, `rol`). El bloqueo de acceso vive en el frontend
  (ver `3-estructura-frontend.md`).
- CORS está restringido vía `django-cors-headers` a una lista fija de orígenes localhost en
  `settings.py` (`CORS_ALLOWED_ORIGINS`) — **actualizar esto si el frontend se sirve desde un
  host/puerto distinto.**
