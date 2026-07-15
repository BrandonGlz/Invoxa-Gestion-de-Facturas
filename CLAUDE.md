# CLAUDE.md

Este archivo da contexto a Claude Code (claude.ai/code) al trabajar con código en este repositorio.

## Descripción general del proyecto

Invoxa es un sistema de gestión de facturas (facturas, proveedores, pagos) con backend en
Django REST Framework y frontend en JS/HTML/CSS puro (sin build step, sin framework). El
frontend se sirve como archivos estáticos (vía XAMPP) y el backend como un servidor Django
API independiente.

## Puesta en marcha y comandos

El backend vive en `BackEnd/`. El frontend vive en `FrontEnd/` y se sirve directamente como
archivos estáticos (p. ej. con XAMPP) — no hay bundler ni build step.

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
```

Postgres corre en Docker en el puerto **5433** del host (mapeado al 5432 del contenedor),
base de datos `invoxa_db`, usuario `invoxa_admin` — ver `BackEnd/docker-compose.yml` y
`DATABASES` en `settings.py`. Las credenciales en `settings.py` (DB, SMTP) son valores de
desarrollo versionados en el código, no secretos reales.

No hay suite de tests, linter, ni tooling de build para el frontend más allá del
`manage.py test` propio de Django.

## Arquitectura del backend (`BackEnd/`)

El paquete de proyecto de Django se llama **`django_invoxa`** (vive en
`BackEnd/django_invoxa/`: `settings.py`, `urls.py`, `wsgi.py`, `asgi.py`,
`DJANGO_SETTINGS_MODULE=django_invoxa.settings`) — no confundir con la carpeta raíz
`BackEnd/`, que es solo el directorio del repo (contiene `manage.py`, `venv_invoxa`,
`database/` y todas las apps de Django listadas abajo).

El backend está dividido en **una app de Django por módulo del frontend**, más dos apps
transversales, en vez de una sola app `core` monolítica:

- **`core/`** — no expone endpoints propios; contiene lo compartido entre todas las demás
  apps: `models.py` (una clase por tabla de Postgres, mapeada con `db_table`/`db_column`
  explícitos — las tablas/columnas están en español, snake_case, ej. `factura`,
  `fecha_emision`; existe sobre todo para describir la forma de las tablas, casi nada pasa
  por el ORM), `serializers.py` (`ModelSerializer`s de DRF, poco usados hoy), `admin.py`,
  `migrations/`, y `utils/` (`mailer.py` envía correos vía `yagmail`/Gmail SMTP;
  `codigo_store.py` es un diccionario en memoria para códigos de recuperación de
  contraseña, no persistido, se reinicia con el servidor).
- **`api/`** — tampoco tiene lógica propia; solo `urls.py`, que importa las views de cada
  app de módulo y registra ahí **todos** los `path()` de `/api/...` (reemplaza lo que antes
  era `core/urls.py`). Se monta en `django_invoxa/urls.py` vía
  `path('api/', include('api.urls'))`. No hay uso de `DefaultRouter`/ViewSets aunque el
  router está presente (`router.urls` vacío, dejado para uso futuro).
- **Apps de módulo** — una por sección del frontend, con el mismo nombre que su carpeta en
  `FrontEnd/Components/`: `dashboard`, `facturas`, `proveedores`, `usuarios`, `perfil`,
  `reportes`, `historial`, `configuracion`. Cada una que ya tiene funcionalidad sigue el
  patrón **views → services → SQL crudo**:
  - `views/*.py` — clases `APIView` que validan la forma del request/campos requeridos y
    delegan la lógica de negocio a un service; traducen las excepciones del service a
    códigos HTTP.
  - `services/*.py` — el SQL real (`cursor.execute(...)`, `CALL sp_xxx(...)`) y las reglas
    de negocio, vía `django.db.connection` invocando **stored procedures** de Postgres o
    **vistas** definidas en `database/`. Esta es la capa que hay que modificar al cambiar
    comportamiento, no las views.
  - Tanto `views/__init__.py` como `services/__init__.py` reexportan las clases/funciones
    públicas de esa app — **siempre agregar las views/services nuevas a estos
    `__init__.py`**, ya que tanto `api/urls.py` como los propios `views/*.py` de la app
    (para importar su service) lo hacen desde la raíz del paquete, no del archivo.
  - `reportes/`, `historial/` y `configuracion/` ya existen como apps (registradas en
    `INSTALLED_APPS`, con `views/`/`services/` vacíos) pero todavía no tienen
    funcionalidad — están listas para cuando se implementen esos módulos.

Reparto actual de lo que ya existe:
- `dashboard` — KPIs y gráficas del dashboard (`KpiFacturasView`, `GraficaBarrasView`,
  `GraficaPastelView`).
- `facturas` — listado/detalle, alta manual (+ conceptos), autorizar, carga y descarga de
  XML.
- `proveedores` — listado de proveedores (`ProveedoresListView`); antes vivía junto con
  facturas, se separó porque es un módulo propio del frontend.
- `usuarios` — login, recuperar contraseña y actualizar contraseña (flujo de recuperación
  por correo con código).
- `perfil` — pantalla "Mi perfil": ver/editar datos personales y cambiar contraseña estando
  logueado (ver sección propia abajo).
- `reportes` — KPIs y tabla de la pantalla de Reportes, generación de reportes (una vez o
  programada) como archivo `.xlsx`, y su descarga (ver sección propia abajo).

### Base de datos (`BackEnd/database/*.sql`)

El esquema, stored procedures y vistas viven como archivos SQL crudos, aplicados
manualmente vía `docker exec -i invoxa_postgres psql ...` (ver los pasos en `notas.md`) —
**no** son migraciones de Django:

- `create.sql` — definición de tablas (fuente de verdad de la forma del esquema).
- `insert.sql` — datos semilla/de prueba (estados, roles, usuarios, proveedores, facturas).
- `sp.sql` — stored procedures (`sp_insertar_factura`, `sp_insertar_factura_cfdi`,
  `sp_actualizar_persona`, `sp_actualizar_contrasena_perfil`, ...) que encapsulan
  validación + lógica de inserción/actualización; los services las invocan vía `CALL`.
- `views.sql` — vistas SQL que alimentan los KPIs/gráficas del dashboard y de reportes
  (`VW_Dashboard_KPI`, `VW_Grafica_Barras`, `VW_Grafica_Pastel`, `VW_Facturas`,
  `VW_Proveedores_List`, `VW_Reportes_KPI`, `VW_Reportes_List`,
  `VW_Reportes_Detalle_Facturas`).
- `query.sql` — queries de referencia ad hoc (incluye la query de detalle que se convirtió
  en `VW_Reportes_Detalle_Facturas`, dejada ahí como referencia de diseño).

Al agregar un stored procedure o vista nuevos, agregarlo al `.sql` correspondiente y anotar
en el PR/commit que debe aplicarse manualmente a cualquier base de datos existente (no hay
runner de migraciones para esto).

### Carga de facturas por XML (CFDI)

`facturas/services/carga_xml_facturas_svc.py` parsea facturas XML CFDI 4.0 con `lxml`. Está escrito
para operar sobre **bytes** del XML crudo, no sobre un request HTTP, específicamente para
que una futura ruta de auto-ingesta por IMAP pueda reutilizar `registrar_factura_xml()` sin
duplicar la lógica de parseo/validación/inserción — preservar ese límite al tocar este
archivo. Las reglas de negocio que aplica aquí (el RFC del receptor debe coincidir con
`settings.RFC_RECEPTOR_INVOXA`, el emisor debe ser un `proveedor` preregistrado, al menos un
concepto, etc.) lanzan `CargaXmlError` con un status HTTP adjunto, que la view mapea
directamente a la respuesta.

Ver `BackEnd/database/notas_pendientes_xml.md` para los gaps conocidos y diferidos
deliberadamente en esta funcionalidad (todavía no hay dedup por UUID, no hay columnas
folio/serie, los CFDI multi-concepto colapsan en una sola línea sintética, no hay ingesta
por IMAP aún) — no "arreglar" estos puntos sin revisar antes ese documento, están fuera de
alcance a propósito.

### Detalle de factura + descarga de XML

Rutas de lectura complementarias a la ingesta CFDI de arriba, ambas en la app `facturas` e
indexadas por `factura.num`:

- `GET /api/facturas/<num>/` (`FacturaDetalleView` → `FacturasService.get_factura_detalle`)
  devuelve el detalle completo de la factura (encabezado, emisor/proveedor, conceptos,
  banderas `tiene_pdf`/`tiene_xml`) que alimenta el modal de "ver factura" del frontend.
  404 si la factura no existe. Nota: el receptor no se almacena en la BD (Invoxa siempre es
  el receptor fijo del CFDI), así que ese campo siempre vuelve `None`/vacío.
- `GET /api/facturas/<num>/descargar-xml/` (`DescargaXmlFacturaView` →
  `facturas/services/descargar_xml_svc.py`) devuelve los bytes originales del CFDI
  almacenados en `factura.factura_xml` como adjunto `application/xml`. 404 si la factura no
  existe o no tiene XML cargado.

### Perfil de usuario

App `perfil`, identificada por el `num` de `USUARIO` guardado en la sesión del frontend
(`sessionStorage.invoxa_session`, ver más abajo):

- `GET /api/perfil/<num_usuario>/` (`PerfilView` → `PerfilService.obtener_perfil`) devuelve
  nombre, apellidos, correo y rol (JOIN `usuario`/`persona`/`rol`).
- `PATCH /api/perfil/<num_usuario>/` (`PerfilView`) actualiza `nombre_pila`/`prim_apell`/
  `seg_apell`/`correo` vía `sp_actualizar_persona`.
- `PATCH /api/perfil/<num_usuario>/contrasena/` (`ActualizarContrasenaPerfilView`) cambia
  la contraseña vía `sp_actualizar_contrasena_perfil`, que **sí exige la contraseña actual**
  como confirmación de identidad (401 si no coincide) — a diferencia del flujo de
  recuperación por correo de `usuarios` (que usa un código porque el usuario no la
  recuerda). Las contraseñas se guardan y comparan en texto plano (mismo diseño que el
  resto del login, no es un hash); es una limitación conocida del proyecto, no algo para
  "arreglar" de paso al tocar este código.

### Reportes

App `reportes`: KPIs y tabla de `GET /api/reportes/` (`VW_Reportes_KPI`/`VW_Reportes_List`,
mismo patrón que dashboard/facturas), más la generación real del archivo `.xlsx` que se
guarda en `reporte.reporte_xlsx` (columna `BYTEA` de `REPORTE`, mismo patrón que
`factura.factura_pdf`/`factura_xml`).

**Dos niveles, cuatro endpoints de generación/programación** — el modal de "Configuración"
(ícono de engrane) es *nivel sistema* (`alcance='sistema'`, aplica para todos); el modal
"+ Generar" es *nivel personal* (`alcance='personal'`, solo para el usuario que lo dispara).
Cada uno tiene su propio endpoint en vez de un solo endpoint parametrizado por `alcance`,
a propósito, para poder divergir su lógica más adelante (permisos, etc.) sin condicionales:

- `POST /api/reportes/generar-sistema/` y `.../generar-personal/`
  (`reportes/services/generar_reporte_svc.py`) — generan un reporte **de inmediato**, solo
  válido para frecuencia `mensual`. Reciben `dia_desde`/`mes_desde`/`dia_hasta`/`mes_hasta`
  (sin año — el formulario de Reportes en el frontend no pide año, es una plantilla de
  día/mes que se repite cada ciclo) + `proveedores` + `num_usuario`. Regla de negocio: el
  rango no puede abarcar más de un mes de diferencia entre mes-desde y mes-hasta (validada
  tanto en `reportes.js` como otra vez en el backend, por si se llama directo a la API);
  `_construir_fechas` decide el año de "hasta" según si su mes es menor al de "desde"
  (cruce de año, ej. diciembre → enero). Consultan `VW_Reportes_Detalle_Facturas`
  (`WHERE fecha_emision BETWEEN ... AND proveedor_id = ANY(...)`, sin ese `WHERE` en la
  vista misma porque las vistas de Postgres no aceptan parámetros), arman el `.xlsx` con
  `openpyxl` (una fila por línea de concepto, columnas en `COLUMNAS_DETALLE`), insertan el
  `REPORTE` (nombre con formato fijo `reporte-<frecuencia>-<sistema|personal>`) y asocian
  las facturas encontradas en `REPORTE_FACTURA`. 404 si no hay facturas en el rango.
- `POST /api/reportes/programar-sistema/` y `.../programar-personal/`
  (`reportes/services/programar_reporte_svc.py` → `guardar_programacion`) — para
  frecuencia `diario`/`semanal`: **no generan nada de inmediato**, solo guardan la
  programación en `PROGRAMACION_REPORTE` (+ proveedores en
  `PROGRAMACION_REPORTE_PROVEEDOR`). La dispara el scheduler (ver abajo).
- `GET /api/reportes/<num>/descargar/` (`descargar_reporte_svc.py`, mismo patrón que
  `facturas/services/descargar_xml_svc.py`) devuelve el `.xlsx` como adjunto.

**Scheduler para diario/semanal** — `reportes/scheduler.py` corre un `BackgroundScheduler`
de APScheduler *dentro del proceso* de Django (no depende de cron/Task Scheduler del SO),
arrancado desde `reportes/apps.py` (`ReportesConfig.ready()`, con guard de
`RUN_MAIN`/`sys.argv` para no duplicarse por el autoreloader de `runserver`). Cada minuto
llama a `ejecutar_programaciones_pendientes()`, que revisa `PROGRAMACION_REPORTE` y dispara
las que les toca hoy (diario siempre, semanal solo su `dia_semana`) y no se hayan corrido
hoy (`ultima_ejecucion`); el rango que genera es "1 día atrás" (diario) o "7 días atrás"
(semanal) hasta hoy, reutilizando la misma lógica de `generar_reporte_svc.py`.
`manage.py ejecutar_reportes_programados` corre lo mismo a mano, útil para probar sin
esperar al scheduler o como alternativa si se prefiere engancharlo a cron/Task Scheduler
en vez del scheduler en proceso.

**Frontend (`Components/reportes/`)** — el rango mensual usa 4 `<select>` (día/mes de
"Desde" y "Hasta", precargados hoy → hoy+1 mes por defecto, ambos editables) en vez de
`<input type="date">`, porque no hay año que capturar. La hora de las programaciones
diario/semanal usa 3 `<select>` propios (hora 1-12, minutos, AM/PM) en vez de
`<input type="time">`: el formato 12h/24h de ese input depende del navegador y
`lang="en-US"` no lo fuerza de forma confiable (se probó y Brave lo sigue mostrando en
24h). Los checks "Diaria o semanal" / "Mensual" son mutuamente excluyentes y controlan qué
bloque de campos se muestra; el checklist de proveedores (`GET /api/proveedores/`) es
compartido entre los cuatro flujos, con un checkbox maestro "Todos los proveedores".

## Arquitectura del frontend (`FrontEnd/`)

Sin framework, sin build step, sin paquetes npm — módulos ES planos cargados directamente
por el navegador. `index.html` es la única página shell; todo lo demás se inyecta en tiempo
de ejecución.

- `Js/Url.js` — la tabla de ruteo: mapea el nombre lógico de un componente (`dashboard`,
  `facturas`, `proveedores`, ...) a su carpeta bajo `Components/`. Agregar una sección de
  página nueva implica agregar una entrada aquí.
- `Js/Servicios.js` (`Componentes()`) — el loader de componentes. Dado un entry
  `{parent, url}`, hace fetch de `Components/<name>/<name>.html`, lo inyecta en
  `#<parent>`, y luego hace `import()` dinámico de `Components/<name>/Methods/<name>.js`
  llamando a su `init()` exportado si existe. Se agregan parámetros de cache-busting en
  cada carga.
- `Js/Main.js` — arranca la app en `window load`: revisa la clave `invoxa_session` de
  `sessionStorage` (redirige a login y lanza excepción si no existe), luego carga
  `header`/`sidemenu`/`dashboard` en sus contenedores. También exporta
  `cargarComponente(nombre)`, usado por los clics de navegación para cambiar la sección
  `#content`.
- Cada carpeta `Components/<feature>/` sigue la misma forma: `<feature>.html` (fragmento de
  markup, no una página completa), `Methods/<feature>.js` (exporta `init()`, conecta
  eventos del DOM y llama a la API del backend), `Styles/` (CSS acotado a ese feature).
- `Api/` contiene assets estáticos (imágenes/íconos) organizados por el feature que los
  usa, no respuestas de API pese al nombre.

Para agregar una página nueva en el frontend: crear `Components/<name>/{<name>.html,
Methods/<name>.js, Styles/}`, agregar una entrada en `Js/Url.js`, y agregar un trigger de
navegación que llame a `cargarComponente('<name>')`.

- Los modales son markup plano ya presente en el `.html` del feature (un `div` overlay que
  se activa/desactiva con la clase `invoxa-modal-abierto`), no un componente de modal
  genérico/compartido. `Components/facturas/Methods/facturas.js` es la implementación de
  referencia: cada modal (cargar factura, agregar factura manual, ver factura) tiene su
  propio trío `abrirModalX`/`cerrarModalX`/`configurarModalX`, conectado desde `init()`.

## Notas transversales

- Idioma: los strings de UI, las tablas/columnas de la BD y la mayoría de comentarios de
  código están en español; los identificadores en Python también suelen estar en español
  (`facturas`, `proveedor`, `contrasena`).
- La autenticación es propia (no el sistema de sesiones `contrib.auth` de Django):
  `usuarios.LoginService` valida `usuario`/`contraseña` directamente contra la BD (JOIN a
  `persona`/`rol`) y el frontend bloquea el acceso a todas las páginas según la clave
  `invoxa_session` en `sessionStorage` (ver `Js/Main.js`). Esa clave guarda el objeto JSON
  completo que devuelve el login (`num`, `usuario`, `nombre_pila`, `prim_apell`,
  `seg_apell`, `correo`, `rol`), no solo el `num` — lo consumen `header.js` (para pintar el
  nombre/rol/correo en el dropdown) y `perfil.js`. `header.js` escucha el evento
  `invoxa:sesion-actualizada` en `window` (disparado por `perfil.js` tras editar datos
  personales) para repintarse sin requerir un login nuevo. "Cerrar sesión" limpia esa clave
  antes de navegar a login.
- CORS está restringido vía `django-cors-headers` a una lista fija de orígenes localhost en
  `settings.py` (`CORS_ALLOWED_ORIGINS`) — actualizar esto si el frontend se sirve desde un
  host/puerto distinto.
