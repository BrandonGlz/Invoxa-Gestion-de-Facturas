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
| `facturas` | Listado/detalle, alta manual (+ conceptos), autorizar, pagos (comprobante + PDF descargables), carga/descarga de XML, ingesta IMAP (incompleta), registra movimientos en historial |
| `proveedores` | Listado (`ProveedoresListView`); antes vivía junto con facturas, se separó por ser módulo propio del frontend |
| `usuarios` | Login, recuperar/actualizar contraseña (flujo por correo), gestión completa (KPI, tabla, CRUD) con generación automática de username |
| `perfil` | Ver/editar datos personales y cambiar contraseña estando logueado |
| `reportes` | KPIs, tabla, generación/programación de `.xlsx` y descarga, dispara notificaciones en ejecución de programaciones |
| `historial` | Auditoría de movimientos: KPI y listado (`KpiHistorialView`, `HistorialDetalleListView`). BD separada (`invoxa_movimientos_db`). Ya consumido por `facturas` en cada mutación de estado. Tipo de movimiento `MOD` (infraestructura sin emisor todavía). |
| `notificaciones` | Campana de notificaciones internas: listado (`NotificacionesListView`), marcar leídas (`MarcarLeidasNotificacionesView`). Scheduler genera alertas de vencimiento cada 24h. |
| `configuracion` | Parámetros globales del sistema (razón social, RFC, teléfono, correo, moneda, plazo pago, día corte, antigüedad máxima): `ConfiguracionService.obtener_configuracion()`, `.actualizar_configuracion()` vía SP |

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
  `VW_Proveedores_List`, `VW_Usuarios_KPI`, `VW_Usuarios_Detalle_List`, `VW_Reportes_KPI`,
  `VW_Reportes_List`, `VW_Reportes_Detalle_Facturas`).
- `query.sql` — queries de referencia ad hoc (incluye la query de detalle que se convirtió en
  `VW_Reportes_Detalle_Facturas`, dejada como referencia de diseño).

> Al agregar un stored procedure o vista nuevos: agregarlo al `.sql` correspondiente **y
> anotar en el reporte/commit que debe aplicarse a mano** a cualquier BD existente. No hay
> runner de migraciones para esto. Ver la regla de base de datos en `1-reglas.md`.
>
> **IMPORTANTE — Cómo aplicar SQL incremental:**
> - **`create.sql` es SOLO para inicialización desde cero** — contiene `DROP DATABASE` y `CREATE DATABASE`
>   al inicio, y está diseñado para reproducir el esquema completo. **Nunca** correr este archivo
>   contra una BD existente con datos; causará errores "relation already exists" en cada tabla
>   preexistente.
> - **Para agregar SQL nuevo a BD existente:** extraer SOLO el bloque de `CREATE TABLE` / `CREATE INDEX`
>   / `CREATE PROCEDURE` correspondiente de `create.sql` (no más archivos, solo ese fragmento), y
>   pasarlo a `docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db`. El comando real es:
>   ```bash
>   echo "CREATE TABLE nueva_tabla ( ... );" | docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db
>   ```
>   o guardar el bloque en un archivo temporal y hacer `docker exec -i invoxa_postgres psql -U invoxa_admin -d invoxa_db < bloque.sql`.

### Segunda conexión Postgres: `invoxa_movimientos_db`

El módulo `historial` usa una base de datos Postgres separada llamada **`invoxa_movimientos_db`**
(alias de conexión `'movimientos'` en `DATABASES` de `settings.py`), esquema en
`BackEnd/database_movimientos/` (mismo patrón de archivos `.sql` que `database/`).

`HistorialMovimientoService` en `historial/services/` registra un movimiento en cada mutación
de estado en `facturas` (inserción, autorización, rechazo, pago, etc.) vía `CALL
sp_registrar_movimiento(...)`. Los endpoints de `historial` consultan esa auditoría; `facturas`
las consume internamente sin exponerlas al frontend fuera de los logs.

### Tabla USUARIO y gestión de usuarios

La tabla `USUARIO` en `create.sql` contiene `ultimo_acceso TIMESTAMP NULL`, actualizado por
`LoginService.registrar_acceso(num_usuario)` tras un login exitoso. Las vistas asociadas son:

- **`VW_Usuarios_KPI`** — KPIs para el widget: `total_usuarios`, `activos` (WHERE
  `ultimo_acceso IS NOT NULL`), `habilitados` (estado='HAB'), `deshabilitados`
  (estado='DES').
- **`VW_Usuarios_Detalle_List`** — tabla: `num`, `usuario` (nombre de login), `nombre`
  (concatenado de persona), `correo`, `estado`, `rol`, `ultimo_acceso` (sin transformación,
  el frontend lo convierte a hora local vía `formatearUltimoAcceso()`).

Endpoints de gestión (`usuarios/services/gestion_usuarios_svc.py` y
`usuarios/views/gestion_usuarios.py`):
- `POST /api/usuarios/persona/` (`PersonaInsertView`) — inserta solo en `PERSONA`, retorna
  `num_persona`.
- `POST /api/usuarios/insert/` (`UsuarioInsertView`) — crea el usuario a partir de
  `num_persona`; genera automáticamente el nombre de login (username): inicial del nombre +
  primer apellido, normalizado a ASCII, con dedup numérico si existe (`MGarcia`,
  `MGarcia2`, etc.). Acepta `num_persona`, `rol`, `estado`, `contrasena`.
- `GET /api/usuarios/<num>/` (`UsuarioUpdateView.get`) — precarga datos para editar
  (JOIN persona+usuario).
- `PATCH /api/usuarios/<num>/` (`UsuarioUpdateView.patch`) — actualiza persona+usuario
  juntos. Si se manda `contrasena` nueva, EXIGE `contrasena_actual` (validada contra la
  guardada); 401 si no coincide. Sin `contrasena`, solo actualiza datos/rol/estado.

Los endpoints de login/recuperar/actualizar contraseña (flujo por correo) siguen sin cambios
(`LoginService`, `RecuperarService`).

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
- `GET /api/facturas/<num>/descargar-comprobante/` (`DescargaComprobanteFacturaView` →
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
  "Autorizada"; crea el registro `comp_pago` (columnas `archivo` BYTEA, `archivo_tipo` VARCHAR,
  `num_usuario` INT NULL para auditoría, `justificacion` TEXT NULL para notas del pago) y
  actualiza las facturas cubiertas. Lanza `PagoError` (hereda de `ServiceError`,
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

## Configuración global del sistema

La tabla `CONFIGURACION_SISTEMA` (un solo renglón) almacena parámetros globales: razón social,
RFC, teléfono, correo, moneda, plazo de pago en días, día de corte (para reportes/gráficas) y
antigüedad máxima (para filtros de listados). 

- **`GET /api/configuracion/`** (`ConfiguracionView`) devuelve los parámetros; si `dia_corte` es
  NULL en la BD, se resuelve aquí al último día del mes actual (modo "automático").
- **`PATCH /api/configuracion/`** actualiza solo los campos presentes en el body vía
  `sp_actualizar_configuracion_sistema` (update parcial). Si se manda `dia_corte` o
  `max_antiguedad_dias` explícitamente con valor NULL, se escriben como NULL (volver a automático
  / sin límite); si la clave no viene en absoluto, no se toca.

## Notificaciones internas (campana del header)

App `notificaciones`: sistema de alertas en tiempo real para eventos críticos (vencimiento de
facturas, XMLs pendientes, reportes generados, etc.). No expone datos de UI, solo notificaciones
en tabla central `NOTIFICACION` → `NOTIFICACION_USUARIO`.

### Componentes

- **`notificaciones/services/notificaciones_svc.py`**:
  - `crear_notificacion(tipo, titulo, descripcion, modulo, referencia_num=None, roles=None, num_usuario=None)`
    — crea registro en `NOTIFICACION` + inserta filas en `NOTIFICACION_USUARIO` (resuelve destinatarios
    por rol o usuario específico). Atrapa excepciones internas (nunca falla una mutación por culpa de
    la notificación).
  - `obtener_notificaciones(num_usuario)` — retorna últimas 50 notificaciones del usuario + conteo de
    no leídas, ordenadas reciente primero.
  - `marcar_leidas(num_usuario, num_notificacion=None)` — marca leída una notificación específica o
    todas de ese usuario (update `leida = true`).

- **`notificaciones/services/vencimientos_svc.py`**:
  - `generar_notificaciones_vencimiento(hoy, umbral_dias=7)` — job que corre cada 24 horas.
    Consulta `FACTURA.limite_pago` directamente (NO usa estado `'VEN'` porque ese estado no se asigna
    en código hoy). Lógica: "próximas a vencer" en ventana de 7 días → notifican UNA VEZ (control
    interno con timestamp); "vencidas" (fecha pasada) → notifican en cada corrida mientras sigan sin
    pagarse o rechazarse. Destinatarios: `['ADM', 'CPP']`.

- **`notificaciones/views/notificaciones.py`**:
  - `NotificacionesListView` (GET `/api/notificaciones/`) — lee `num_usuario` de `request.session['num']`,
    no del body/URL (a propósito: evita anti-patrón de RBAC ya documentado). Retorna últimas 50 +
    conteo no leídas.
  - `MarcarLeidasNotificacionesView` (PATCH `/api/notificaciones/leidas/`) — marca leídas. Body: JSON
    con `num` (opcional, específica) o vacío (todas). Envuelta en try/except (nunca lanza excepciones
    a cliente — patrón de robustez igual a `crear_notificacion`).

- **`notificaciones/scheduler.py`** — job `notificaciones_vencimiento` registrado en el scheduler
  compartido `core/scheduler.py`, corre cada 24 horas.

- **`notificaciones/apps.py`** — `NotificacionesConfig`, arranca scheduler en `ready()` con guard
  `RUN_MAIN` (evita duplicación en autoreloader).

### Puntos de enganche (tipos de notificación)

6 eventos en el código disparan notificaciones:

| Tipo | Descripción | Destinatarios | Origen |
|---|---|---|---|
| `VENCE` | Factura próxima a vencer (7 días) | ADM, CPP | Scheduler diario en `vencimientos_svc.py` |
| `XML_PEN` | XML CFDI nuevo pendiente de revisión | ADM, GGL | `facturas/services/ingesta_correo_svc.py` |
| `FACT_AUTO` | Factura registrada automáticamente vía email | ADM, GGL | `facturas/services/ingesta_correo_svc.py` |
| `AUT` | Factura autorizada (notifica a CPP) | ADM, CPP | `facturas/views/update_facturas.py` |
| `REA` | Factura rechazada | ADM, GGL | `facturas/views/update_facturas.py` |
| `PAG` | Factura pagada | ADM, GGL, GDA | `facturas/views/update_facturas.py` |
| `REPORTE` | Reporte diario/semanal ejecutado (personal → usuario dueño; sistema → ADM, GDA) | Usuario o roles | `reportes/services/programar_reporte_svc.py` |
| `DESCARGA` | Descarga de archivo (XML/PDF factura, comprobante de pago, reporte, XML pendiente) | Usuario que descarga | 5 vistas de descarga: `DescargaXmlFacturaView`, `DescargaPdfFacturaView`, `DescargaComprobanteFacturaView`, `DescargaXmlPendienteView`, `DescargaReporteView` |

> **SQL ya aplicado (verificado 2026-08-11):** Tablas `NOTIFICACION` y `NOTIFICACION_USUARIO` +
> índice `idx_notif_usuario_leida` **ya existen en la BD real** (`invoxa_db`); el usuario las
> aplicó a mano y `GET /api/notificaciones/` responde 200 con datos. Si se levanta una BD desde
> cero, el SQL está en `BackEnd/database/create.sql`. Esquema: `NOTIFICACION(id, tipo, titulo, descripcion, modulo,
> referencia_num, fecha_creacion)` + `NOTIFICACION_USUARIO(num, num_notificacion, leida,
> fecha_lectura)` + `CREATE INDEX idx_notif_usuario_leida ON NOTIFICACION_USUARIO(usuario, leida)`.
> Mejora performance al marcar leídas en masa.

## Autenticación y control de acceso (RBAC)

### Sesión real del backend

Desde la iteración de RBAC (2026-08-09), el backend **crea sesiones Django reales** en el login:

- `usuarios/views/querys_login.py` — `LoginView.post()` valida credenciales vía
  `LoginService.validar_credenciales()` (que ahora también trae `rol_codigo` de la tabla `ROL`)
  y escribe en `request.session`: `num`, `rol_codigo`, `usuario`. **Nota:** `rol_codigo` es la
  clave del rol (`'ADM'`, `'GGL'`, `'GDA'`, `'CPP'`); `rol` (la descripción) se guardaba antes
  solo en frontend.
- `LogoutView` nuevo — `POST /api/logout/`, invoca `request.session.flush()`. Registrado en
  `api/urls.py`. Previamente no había logout real.
- `CORS_ALLOW_CREDENTIALS = True` en `settings.py` — necesario para que el navegador mande/reciba
  la cookie de sesión con credenciales.

### Protección por rol: `core/permisos.py`

Archivo nuevo que centraliza RBAC. Componentes:

- **`SesionRequerida`** — excepción `APIException` con `status_code = 401` (no hereda de
  `NotAuthenticated` de DRF porque este degrada a 403 cuando falta `WWW-Authenticate`). Se lanza
  si no hay sesión o `rol_codigo` es inválido.
- **`TieneRolPermitido`** — `BasePermission` de DRF. `has_permission()` revisa que exista
  `request.session.get('rol_codigo')` válido (lanza 401 si falta/inválido). Si la view define
  `roles_permitidos` (lista de códigos), valida que el rol esté en ella (lanza 403 si no).
  Si `roles_permitidos = None` (default), solo exige sesión válida, sin restricción de rol.
- **`RolRequeridoMixin`** — mixin para `APIView`: fija `permission_classes = [TieneRolPermitido]` y
  expone `roles_permitidos = None` como atributo de clase. Patrón de uso:
  ```python
  class AutorizarFacturaView(RolRequeridoMixin, APIView):
      roles_permitidos = ['ADM', 'GGL', 'GDA']
  ```

### Mapeo de endpoints → roles

25 vistas llevan `RolRequeridoMixin`. Las 4 vistas de login/logout (incluyendo recuperación de
contraseña) quedan públicas, sin mixin. Restricciones por app:

| App | Vista | roles_permitidos |
|---|---|---|
| dashboard | `KpiFacturasView`, `GraficaBarrasView`, `GraficaPastelView` | `None` (los 4 roles) |
| facturas (lectura) | `FacturasView`, `FacturaDetalleView`, descargas XML/PDF/comprobante | `None` |
| facturas (mutaciones) | `SpFacturasView`, `ConceptoView`, `FacturaConceptoView`, `CargaFacturaXmlView`, `AutorizarFacturaView` | `['ADM','GGL','GDA']` |
| facturas (pago) | `PagoFacturaView` | `['ADM','CPP']` |
| facturas (rechazos) | `RechazarFacturaView` | `['ADM','GGL']` |
| facturas (XML pendientes) | `XmlPendientesListView`, `DescargaXmlPendienteView`, `DescartarXmlPendienteView` | `['ADM','GGL']` |
| proveedores (lectura) | `ProveedoresListView` (lista para selects) | `None` |
| proveedores (detalle/tabla/KPI) | `ProveedoresDetalleListView`, `KpiProveedoresView`, `SucursalesView` | `['ADM','GGL','GDA']` |
| proveedores (CRUD) | `ProveedorInsertView` | `['ADM']` |
| proveedores (edición) | `ProveedorUpdateView` | `['ADM','GGL']` (con restricción de campos para GGL, ver abajo) |
| usuarios (todo) | `KpiUsuariosView`, `UsuariosDetalleListView`, `PersonaInsertView`, `UsuarioInsertView`, `UsuarioUpdateView` | `['ADM']` |
| reportes (lectura) | `KpiReportesView`, `ReportesListView` | `None` |
| reportes (personal) | `GenerarReportePersonalView`, `ProgramarReportePersonalView`, `DescargaReporteView` | `None` (cada usuario su reporte) |
| reportes (sistema) | `GenerarReporteSistemaView`, `ProgramarReporteSistemaView` | `['ADM','GDA']` |
| historial | `KpiHistorialView`, `HistorialDetalleListView` | `['ADM','GGL','GDA']` |
| notificaciones | `NotificacionesListView`, `MarcarLeidasNotificacionesView` | `None` (cada usuario sus propias notificaciones, validado contra `num` en sesión) |
| perfil (autoservicio) | `PerfilView`, `ActualizarContrasenaPerfilView` | `None` (validado contra `num` en sesión, no por rol) |
| configuracion | `ConfiguracionView` (GET/PATCH) | `['ADM']` |
| usuarios (login/logout) | `LoginView`, `RecuperarContraView`, `ActualizarContraView`, `LogoutView` | públicas, sin mixin |

### Restricción de campos: proveedores edición para GGL

`GestionProveedoresService.actualizar_proveedor()` (`proveedores/services/gestion_proveedores_svc.py`)
recibe parámetro `rol`. Si el rol no es `'ADM'` (ej. GGL), antes de hacer PATCH, relee valores
actuales de `nombre`, `rfc`, `estado`, `sucursal` de la BD e ignora lo que venga del cliente en
esos campos — solo aplica cambios en `contactos`. Así GGL puede editar un proveedor pero **solo**
contactos, aunque mande otros campos en el body (defensa en profundidad contra inyección).
`ProveedorUpdateView.patch()` pasa `request.session.get('rol_codigo')` como ese `rol`.

### Roles en la BD

Tabla `ROL`: `ADM` Administrador, `GGL` Gerente general, `GDA` Gerente de área, `CPP` Cuentas
por pagar. Columna `usuario.rol` guarda el código del rol (FK a `ROL.codigo`). Usuario de prueba
principal: `BGonzalez` = `ADM`.

**Nota:** `insert.sql` documenta usuarios de semilla; la BD real (`invoxa_db` en desarrollo)
ya divergió: `EValdez` pasó de `ADM` → `GDA`, `ADiaz` pasó de `ADM` → `CPP`, quedan `YSalazar`
= `ADM`, `IArce` = `GGL`.

## Autenticación y CORS (heredado)

- La autenticación es **propia**, no el sistema de sesiones `contrib.auth` de Django.
  `usuarios.LoginService` valida `usuario`/`contraseña` directamente contra la BD (JOIN a
  `persona`/`rol`). El bloqueo de acceso en el frontend (ver `3-estructura-frontend.md`) ahora se
  complementa con protección real de backend por rol.
- CORS está restringido vía `django-cors-headers` a una lista fija de orígenes localhost en
  `settings.py` (`CORS_ALLOWED_ORIGINS`) — **actualizar esto si el frontend se sirve desde un
  host/puerto distinto.**
