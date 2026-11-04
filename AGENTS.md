# AGENTS.md

Índice de contexto para OpenCode en el repositorio **Invoxa**. Espejo de `CLAUDE.md`
(Claude Code), adaptado sin `@imports` porque OpenCode no los resuelve — el contenido de
`.claude/Contexto/` va inline aquí. El contenido real sigue viviendo en `.claude/Contexto/`
y se edita ahí.

Invoxa es un sistema de gestión de facturas (facturas, proveedores, pagos):
backend Django REST Framework + Postgres (lógica en SQL crudo), frontend React con Vite.
La raíz tiene `BackEnd/` y `FrontEnd/` (React actual).

## READMEs de punto de entrada

Antes de tocar código, consulta el README correspondiente:

- **`README.md`** (raíz) — visión general de Invoxa, estructura de directorios y decisiones arquitectónicas.
- **`BackEnd/README.md`** — puesta en marcha, scripts de BD, dependencias, estructura de Django.
- **`FrontEnd/README.md`** — setup de React/Vite, componentes, estado, servidor dev.
- **`BackEnd/database/README.md`** — organización del SQL por tipo (esquema, procedimientos, vistas, etc.), cómo aplicar cambios.

## Agentes

Cuatro subagentes en `.claude/agents/`, encadenados
**planeador → ejecutor (uno por stack) → documentador**:

| Agente | Modelo | Rol |
|---|---|---|
| `planeador` | Opus 5 | Diseña el plan y asigna cada paso al ejecutor del stack correspondiente. No edita código. |
| `ejecutor-backend` | Opus 4.8 | Implementa pasos que tocan `BackEnd/` (Django, services, SQL crudo, SPs, vistas). |
| `ejecutor-frontend` | Sonnet 5 | Implementa pasos que tocan `FrontEnd/` (componentes React, hooks, estado, estilos). |
| `documentador` | Haiku 4.5 | Lee diffs, actualiza `Backend/2-estructura-backend.md` y `Frontend/3-estructura-frontend.md`, escribe `.claude/Contexto/Notas/ACTIVIDAD.md`. |

El planeador lee `ACTIVIDAD.md` y consulta el grafo de Graphify (`graphify-out/`) antes de
explorar código, para no releer lo que el documentador ya resumió.

### Diferencia entre registros de notas

- **`ACTIVIDAD.md`** — registro transitorio: qué se hizo en esta sesión (se archiva o se poda).
- **`PENDIENTES-*.md`** — registro transitorio: qué falta por hacer (se cierra cuando se completa).
- **`Errores/`** — registro permanente: errores cometidos que no se deben repetir (con reglas preventivas).

---

# 1 · Reglas de trabajo de la IA

Qué puede y qué no puede hacer un agente en este repositorio. Estas reglas ganan sobre
cualquier otra instrucción.

## Contexto mínimo

Invoxa es un sistema de gestión de facturas (facturas, proveedores, pagos) con backend en
Django REST Framework y frontend en React + Vite (JavaScript, no TypeScript). El frontend se
compila con `npm run build` y se sirve como aplicación SPA; el backend corre como servidor API
independiente en `BackEnd/`. Detalle en secciones posteriores.

## Git — nada sin permiso explícito

| Permitido | Prohibido sin que lo pidas en el momento |
|---|---|
| `git status`, `git diff`, `git log`, `git show`, `git branch` | `git commit` |
| Leer historial para entender por qué existe un patrón | `git push` |
| Proponer un mensaje de commit en el reporte final | `git checkout -b`, `git merge`, `git rebase` |
| | Crear PRs (`gh pr create`) |

La rama de trabajo es `subequipo1`; `main` es la rama principal. Los commits los haces tú.
Si terminas una tarea, la IA deja los cambios en el working tree y te dice qué archivos tocó
— no los versiona.

## Base de datos — escribe `.sql`, nunca ejecuta

El esquema, stored procedures y vistas viven como SQL crudo en `BackEnd/database/` dividido
por tipo (carpetas: `esquema/`, `procedimientos/`, `vistas/`, `consultas/`, `semillas/`) y se
aplican **a mano** con `docker exec -i invoxa_postgres psql ...` (pasos en `notas.md`). No son
migraciones de Django.

- **Sí:** editar archivos en `database/{esquema,procedimientos,vistas,consultas,semillas}/`.
- **Sí:** al agregar un SP o vista, anotar explícitamente en el reporte final que hay que
  aplicarlo a mano a cualquier BD existente.
- **No:** correr `docker exec ... psql`, `psql`, ni ningún `CREATE` / `ALTER` / `DROP` /
  `INSERT` / `UPDATE` / `DELETE` contra `invoxa_db`.
- **No:** `python manage.py migrate` para cambiar el esquema. Django solo gestiona lo que ya
  tiene migrado; la fuente de verdad del esquema son los `.sql`.

## Alcance — estricto, solo lo pedido

Si un agente detecta un bug o una mejora fuera de lo que se le pidió: **lo reporta al final,
no lo toca**. Nada de refactors, renombres ni reorganizaciones de paso.

### Alcance solo-localhost — nada de despliegue externo

Los cambios deben aplicar únicamente al entorno local (localhost sobre HTTP). Nada dirigido
a un despliegue externo entra al código sin que se pida explícitamente: dominios, hosts,
HTTPS/TLS, cookies `Secure`, redirección SSL, HSTS, proxies inversos, etc. — **ni siquiera
desactivado o detrás de una bandera** (un `if` apagado por defecto sigue siendo código que no
aplica aquí). Si algo así aparece en un plan o una sesión, se documenta como **no aplicado**
en `Notas/ACTIVIDAD.md`.

### Limitaciones conocidas — son decisiones, no bugs

No "arreglar" ninguna de estas sin que se pida explícitamente:

- **Autenticación propia, no `contrib.auth`.** No hay sesiones de Django ni tokens DRF;
  el frontend bloquea el acceso con `sessionStorage.invoxa_session`. No migrarlo a `contrib.auth`.
- **Credenciales en `.env`.** La configuración sensible (DB, SMTP, claves secretas) se carga
  desde `BackEnd/.env` vía `python-dotenv`. `.env.example` documenta las claves requeridas;
  `.env` no se versiona. Pauta normativa: no hardcodear credenciales nuevas en `settings.py`
  — al agregar una variable sensible nueva, agregarla también a `.env.example`. Si falta una
  clave en `.env`, Django truena con `KeyError` durante el import.
- **Gaps de CFDI diferidos a propósito** (sin dedup por UUID, sin columnas folio/serie, CFDI
  multi-concepto colapsados en una línea sintética). No son bugs que arreglar. **No tocar la
  carga XML sin que se pida explícitamente.**
- **`core/tests.py` es un stub.** La ausencia de tests no es un descuido que haya que llenar
  sin pedirlo.
- **`DefaultRouter` vacío en `api/urls.py`.** Está ahí a propósito para uso futuro; no
  eliminarlo ni migrar las `APIView` a ViewSets.

## Dependencias y tooling — nada nuevo sin aprobación

- **No** `pip install` ni agregar líneas a `BackEnd/requirements.txt`.
- **No** linters, formatters, pre-commit, ni configuración de CI.
- **No** tests nuevos sin pedirlo (aunque se puedan escribir con `manage.py test`).
- **Excepción aprobada por el usuario: Graphify.** El paquete `graphifyy` (CLI `graphify`,
  instalado con `uv tool install graphifyy[sql]`) y su grafo `graphify-out/` son parte del
  flujo de trabajo. Los agentes pueden correr `graphify query/path/explain/affected/god-nodes`
  y `graphify update .`, y el hook post-commit de git regenera el grafo. **Corre 100% local,
  sin API key, sin costo**: nunca `graphify extract .` a secas ni `graphify label .` (sin key
  fallan); usar `graphify extract . --code-only` y `graphify cluster-only .` para regenerar.
- **Frontend en React (Vite + JavaScript).** El proyecto vive en `FrontEnd/`, un
  repositorio moderno con build step Vite. Esta es la única excepción a la regla "vanilla
  forever" (sí a `npm`, no a nuevas dependencias sin aprobación).
  - **Dependencias aprobadas:** `react`, `react-dom`, `react-router-dom` (ruteo), `recharts`
    (gráficas). Cliente HTTP: `fetch` envuelto en módulo propio en `src/servicios/api.js`
    — **no** axios. Estilos: CSS plano — **no** Tailwind ni CSS-in-JS.
  - **Prohibido sin aprobación explícita:** cualquier otra dependencia npm (state managers,
    UI kits, lodash/dayjs, testing, linters/formatters), TypeScript, y nada de esto en
    `BackEnd/` — la excepción es **solo frontend**.
  - Alcance solo-localhost aplica igual en `FrontEnd/`.
  - Graphify sigue aprobado sobre todo el repo.

## Convenciones que sí se respetan siempre

- **Idioma español.** Strings de UI, tablas/columnas de BD, comentarios e identificadores de
  Python van en español (`facturas`, `proveedor`, `contrasena`, `fecha_emision`). Código nuevo
  sigue esa convención, no la traduce.
- **Seguridad de contraseñas.** Se hashean con `django.contrib.auth.hashers` (`make_password`/`check_password`)
  vía `BackEnd/core/utils/contrasenas.py`, tanto en login como en cambios de contraseña. Soporta
  migración perezosa: cuentas legadas en texto plano se detectan y re-hashean en su siguiente
  login exitoso vía `es_hash_valido()`. **Importante:** se usan solo los hashers de `contrib.auth`,
  NO sus sesiones — la autenticación sigue siendo propia (ver "Autenticación propia"). Nunca migrar
  el sistema de sesiones a `contrib.auth`.
- **Backend: la lógica va en `services/`, no en `views/`.** Las views validan forma del
  request y traducen excepciones a HTTP. Cambiar comportamiento = tocar el service.
- **Registrar en los `__init__.py`.** Toda view o service nueva se reexporta desde
  `views/__init__.py` / `services/__init__.py` de su app; los imports se hacen desde la raíz
  del paquete.
- **Frontend (React, `FrontEnd/src/`): un componente/página = un archivo `.jsx`** (o una
  carpeta con su propio `index.jsx` si necesita subcomponentes/estilos propios), agrupado por
  responsabilidad: `paginas/<modulo>/` para pantallas de un módulo, `componentes/` para
  compartidos, `layout/` para el shell (header/sidemenu), `servicios/` para el cliente HTTP y
  endpoints, `contextos/`/`hooks/` para sesión y estado transversal. Rutas nuevas se agregan
  al árbol de `App.jsx` (react-router-dom).
- **Mensajes de commit** (cuando se pidan): prefijo `Add:` / `Update:` / `Fix:` + descripción
  en español, siguiendo el historial existente.

## Flujo entre agentes

```
planeador (opus 5)  →  ejecutor-backend (opus 4.8)  →  documentador (haiku 4.5)
                    →  ejecutor-frontend (sonnet 5) ↗
```

1. **planeador** diseña el plan y asigna cada paso al ejecutor del stack que toca. No edita código.
2. **ejecutor-backend** (pasos de `BackEnd/`) y **ejecutor-frontend** (pasos de `FrontEnd/`)
   implementan el plan.
3. **documentador** lee lo que cambió, actualiza `Backend/2-estructura-backend.md` y
   `Frontend/3-estructura-frontend.md` si la estructura cambió, y escribe un resumen en
   `.claude/Contexto/Notas/ACTIVIDAD.md`.

## Reporte final — siempre

Al terminar, todo agente reporta: archivos tocados, SQL pendiente de aplicar a mano,
supuestos que hizo, y lo que detectó pero **no** tocó por estar fuera de alcance.

---

# 0 · Graphify — grafo de conocimiento del repo

Graphify mapea el repositorio a un **grafo de conocimiento consultable** (`graphify-out/`):
nodos = símbolos (funciones, clases, archivos, conceptos), aristas = llamadas, imports y
relaciones. Aprobado e instalado por el usuario.

> **Modo 100% local, sin API key.** Invoxa corre Graphify en modo AST-only: Tree-sitter
> extrae estructura (funciones, clases, imports, llamadas, SQL) **en la máquina, sin llamar
> a ningún LLM y sin costo**. No hay extracción semántica (docs/imágenes) ni naming por LLM —
> las comunidades se nombran por su hub (nodo de mayor grado), que es determinista y local.

## Outputs (`graphify-out/`)

- **`GRAPH_REPORT.md`** — resumen humano: god nodes (módulos más conectados, cambiar con
  cuidado), comunidades (módulos auto-detectados), sorpresas (dependencias cruzadas inesperadas).
- **`graph.json`** — el grafo consultable por los comandos de abajo.
- **`graph.html`** — visualización interactiva (abrir en navegador).
- `cache/`, `memory/` — caché incremental y memoria de Q&A; no versionados.

El directorio `graphify-out/` **no se versiona** (gitignore). El hook post-commit de git lo
regenera solo tras cada commit/cambio de rama (AST-only, sin LLM). Si el grafo está
desactualizado o no existe, se **regenera** con:

```bash
graphify update .          # re-extrae solo lo cambiado, sin LLM, sin API key
```

## Comandos útiles para agentes (todos sin API key)

```bash
graphify query "¿qué facturas tocan historial?"   # BFS: responde con caminos reales
graphify query "..." --budget 1500                # limitar tokens de respuesta
graphify path "FacturasService" "VW_Dashboard_KPI"  # camino exacto entre dos nodos
graphify explain "CargaXmlFacturaView"            # todo lo que el grafo sabe de un nodo
graphify god-nodes --top 15                       # los hubs arquitectónicos del repo
graphify affected "FacturasService"               # qué se rompería si cambio X
graphify hook status                              # verificar que el hook está instalado
```

Todos leen `graphify-out/graph.json` por defecto y **no requieren API key ni llamadas a
ningún LLM** — trabajan sobre el grafo local ya construido.

## Regenerar el grafo desde cero (sin API key)

```bash
graphify extract . --code-only    # AST local: código (Python, JS, SQL) sin LLM
graphify cluster-only .           # agrupa comunidades y nombra por hub, sin LLM
```

- **Nunca** correr `graphify extract .` a secas ni `graphify label .` — en modo sin LLM no
  hay key configurada y esos comandos fallan.
- El hook post-commit ya hace el equivalente (`update` + `cluster-only`) solo, tras cada
  commit.

## Cuándo usarlo y cuándo no

| Situación | Qué hacer |
|---|---|
| Entender a qué toca un cambio (dependencias) | `graphify path` / `affected` antes de abrir archivos |
| Ver el panorama del repo al empezar tarea nueva | Leer `GRAPH_REPORT.md` (god nodes y sorpresas) |
| El grafo no existe o quedó atrás de commits recientes | `graphify update .` y usarlo; si falla, grep normal |
| El grafo da una respuesta vaga o marcada *inferred* | Verificar abriendo el archivo citado — no confiar a ciegas |
| Consultas de detalle fino (línea exacta, filtros) | Buscar en código con Grep; el grafo orienta, no reemplaza |

> El grafo es **orientación estructural**: qué nodo toca a qué. Nunca es sustituto de leer el
> código que se va a modificar. Las aristas vienen etiquetadas *extracted* (vista en el código)
> o *inferred* (razonada por estructura/nombres) — confiar en extracted, verificar inferred.

## Detalles técnicos

- Paquete PyPI `graphifyy` (CLI `graphify`), instalado con `uv tool install graphifyy[sql]`
  (binario en `~/.local/bin`). El extra `[sql]` activa Tree-sitter para los `*.sql` de
  `BackEnd/database/`.
- Extracción: **solo Tree-sitter local** (AST: funciones, clases, imports, calls). Sin LLM,
  sin telemetría, sin costo. El modo `--code-only` omite docs/imágenes (requieren LLM).
- Naming de comunidades: determinista por hub (mayor grado), sin LLM.
- Regeneración: hook git post-commit/post-checkout (`graphify hook install`) y
  `graphify update .` manual.
- Los comandos `/graphify …` de Claude Code equivalen a los `graphify …` de terminal.

---

# 2 · Estructura del backend (`BackEnd/`)

Django REST Framework sobre Postgres, con la lógica real en SQL crudo (stored procedures y
vistas), no en el ORM.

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
`DATABASES` en `BackEnd/django_invoxa/settings/base.py`. La configuración de BD, SMTP y
claves secretas se carga desde `BackEnd/.env` vía `python-dotenv` (ver `base.py`).
Si falta una variable en `.env`, Django falla con `KeyError` en el import, porque `base.py`
accede directo a `os.environ[...]` sin valores por defecto.

No hay suite de tests, linter ni tooling de build más allá del `manage.py test` propio de
Django.

## Paquete de proyecto

El paquete de proyecto de Django se llama **`django_invoxa`** (vive en
`BackEnd/django_invoxa/`: paquete `settings/` (con `base.py`, `local.py`, `__init__.py`),
`urls.py`, `wsgi.py`, `asgi.py`, `DJANGO_SETTINGS_MODULE=django_invoxa.settings`) — no confundir con la carpeta raíz
`BackEnd/`, que es solo el directorio del repo (contiene `manage.py`, `venv_invoxa`,
`database/` y todas las apps de Django).

## Una app de Django por módulo del frontend

El backend está dividido en una app por módulo, más dos apps transversales:

- **`core/`** — no expone endpoints propios; contiene lo compartido entre todas las demás
  apps: `models.py`, `admin.py`, `migrations/`, y utilidades en `utils/` (`scheduler.py`,
  `db.py`, `archivos.py`); más el paquete `errores/` (unificado, fuera de `utils/`) con
  `excepciones.py` (clase base `ServiceError`) y `respuestas.py` (manejo seguro de excepciones
  internas: `respuesta_error_interno(logger, contexto)`). Imports: `from core.errores import ServiceError, respuesta_error_interno`.
- **`api/`** — tampoco tiene lógica propia; solo `urls.py`, que importa las views de cada app
  de módulo y registra **todos** los `path()` de `/api/...`. Se monta en `django_invoxa/urls.py`
  vía `path('api/', include('api.urls'))`.
- **Apps de módulo** — una por sección del frontend: `dashboard`, `facturas`, `proveedores`,
  `usuarios`, `perfil`, `reportes`, `historial`, `configuracion`, `notificaciones`.

### Patrón views → services → SQL crudo

Toda app de módulo con funcionalidad sigue el mismo patrón:

- **`views/*.py`** — clases `APIView` que validan la forma del request y los campos
  requeridos, delegan la lógica de negocio a un service, y traducen las excepciones del
  service a códigos HTTP. **Patrón de excepciones (H4):** `except Exception` genérico se
  maneja con `respuesta_error_interno(logger, contexto)` de `core.errores`, que
  loguea la traza real (`logger.exception`) y devuelve Response 500 con mensaje genérico
  al cliente (nunca expone `str(e)`). Los mensajes de negocio (status 400) con texto específico
  sí se devuelven — la regla es: 500 = genérico, 400-403 = mensaje legítimo de negocio.
- **Auditoría — `num_usuario` (H3):** los endpoints que atribuyen una acción a un usuario
  (`facturas` — inserción, autorización, rechazo, pago; `reportes` — generación, programación
  y consulta; `proveedores` — alta de proveedor) leen `num_usuario` **siempre de la sesión**,
  nunca del body/form-data ni del query string. Lo que venga del cliente se ignora (defensa
  anti-IDOR). El usuario es autenticado en sesión Django real; falsificar `num_usuario` es
  imposible sin comprometer la sesión misma.
- **`services/*.py`** — el SQL real (`cursor.execute(...)`, `CALL sp_xxx(...)`) y las reglas
  de negocio, vía `django.db.connection`, invocando **stored procedures** o **vistas**
  definidas en `database/`. **Esta es la capa que hay que modificar al cambiar
  comportamiento, no las views.**
- **`views/__init__.py` y `services/__init__.py`** reexportan las clases/funciones públicas
  de esa app. **Siempre agregar las views/services nuevas a estos `__init__.py`**, ya que
  los imports se hacen desde la raíz del paquete.

### Estado actual por app

| App | Estado |
|---|---|
| `dashboard` | KPIs y gráficas (`KpiFacturasView`, `GraficaBarrasView`, `GraficaPastelView`) |
| `facturas` | Listado/detalle, alta manual (+ conceptos), autorizar, pagos (comprobante + PDF descargables), carga/descarga de XML, ingesta IMAP, registra movimientos en historial |
| `proveedores` | Listado (`ProveedoresListView`); antes vivía junto con facturas, se separó por ser módulo propio del frontend |
| `usuarios` | Login, recuperar/actualizar contraseña (flujo por correo), gestión completa (KPI, tabla, CRUD) con generación automática de username |
| `perfil` | Ver/editar datos personales y cambiar contraseña estando logueado |
| `reportes` | KPIs, tabla, generación/programación de `.xlsx` y descarga, dispara notificaciones en ejecución de programaciones |
| `historial` | Auditoría de movimientos: KPI y listado. BD separada (`invoxa_movimientos_db`). Ya consumido por `facturas` en cada mutación de estado. |
| `notificaciones` | Campana de notificaciones internas: listado, marcar leídas. Scheduler genera alertas de vencimiento cada 24h. |
| `configuracion` | Parámetros globales del sistema (razón social, RFC, teléfono, correo, moneda, plazo pago, día corte, antigüedad máxima). |

## Base de datos (`BackEnd/database/`)

El esquema, stored procedures y vistas viven como archivos SQL crudos, aplicados manualmente
vía `docker exec -i invoxa_postgres psql ...` — **no** son migraciones de Django.

La carpeta está **agrupada por tipo de objeto**:

- `esquema/create.sql` — definición de tablas (fuente de verdad de la forma del esquema).
- `esquema/migrate.sql` — cambios incrementales e idempotentes sobre una BD que ya existe.
- `procedimientos/sp.sql` — stored procedures (`sp_insertar_factura`, `sp_insertar_factura_cfdi`,
  `sp_actualizar_persona`, `sp_actualizar_contrasena_perfil`, …).
- `vistas/views.sql` — vistas que alimentan KPIs/gráficas (`VW_Dashboard_KPI`, `VW_Grafica_Barras`,
  `VW_Grafica_Pastel`, `VW_Facturas`, `VW_Proveedores_List`, `VW_Usuarios_KPI`,
  `VW_Usuarios_Detalle_List`, `VW_Reportes_KPI`, `VW_Reportes_List`, `VW_Reportes_Detalle_Facturas`).
- `semillas/insert.sql` — datos semilla/de prueba (estados, roles, usuarios, proveedores, facturas).
- `consultas/query.sql` — queries de referencia ad hoc.
- `consultas/sanity_db.sql` — verificación de solo lectura del estado de la BD.
- `init_db.sql` (raíz) — orquestador de referencia de una instalación desde cero.

`database_movimientos/` sigue el mismo criterio: `esquema/create.sql` y `vistas/views.sql`.

> Al agregar un stored procedure o vista nuevos: agregarlo al `.sql` correspondiente **y
> anotar en el reporte/commit que debe aplicarse a mano** a cualquier BD existente. No hay
> runner de migraciones para esto.
>
> **IMPORTANTE — Cómo aplicar SQL incremental:**
> - **`esquema/create.sql` es SOLO para inicialización desde cero** — contiene `DROP DATABASE`
>   y `CREATE DATABASE` al inicio. **Nunca** correr este archivo contra una BD existente con datos.
> - **Para agregar SQL nuevo a BD existente:** extraer SOLO el bloque de `CREATE TABLE` /
>   `CREATE INDEX` / `CREATE PROCEDURE` correspondiente y pasarlo a `docker exec -i invoxa_postgres psql`.

### Segunda conexión Postgres: `invoxa_movimientos_db`

El módulo `historial` usa una base de datos Postgres separada llamada **`invoxa_movimientos_db`**
(alias de conexión `'movimientos'` en `DATABASES` de `BackEnd/django_invoxa/settings/base.py`),
esquema en `BackEnd/database_movimientos/` (mismo patrón de archivos `.sql` que `database/`).

`HistorialMovimientoService` registra un movimiento en cada mutación de estado en `facturas`
vía `CALL sp_registrar_movimiento(...)`.

### Carga de facturas por XML (CFDI)

`facturas/services/carga_xml_facturas_svc.py` parsea facturas XML CFDI 4.0 con `lxml`. Está
escrito para operar sobre **bytes** del XML crudo, específicamente para que la ingesta por
IMAP pueda reutilizar `registrar_factura_xml()` sin duplicar la lógica de parseo/validación/inserción
— **preservar ese límite** al tocar este archivo.

**Hardening (Fase 1):**
- Parser endurecido con flags de seguridad: `resolve_entities=False`, `no_network=True`, `load_dtd=False`.
- Límite de tamaño: `MAX_BYTES_XML = 5 * 1024 * 1024` (5 MB). `facturas/views/carga_xml_facturas.py`
  valida `archivo.size` ANTES de `archivo.read()`.
- Ingesta por correo: `facturas/services/ingesta_correo_svc.py` valida tamaño antes de parsear.

> **Gaps de CFDI diferidos a propósito** (ver sección "Limitaciones conocidas" en `1-reglas.md`):
> sin dedup por UUID, sin columnas folio/serie, CFDI multi-concepto colapsados en una línea
> sintética. No son bugs que arreglar. **No tocar la carga XML sin que se pida explícitamente.**

### Pago de facturas

`PATCH /api/facturas/pago/` recibe `multipart/form-data` (archivo del comprobante + fecha/monto/cuenta +
lista de facturas + `num_usuario`). Valida proveedor único, monto exacto y estado "Autorizada";
crea el registro `comp_pago` y actualiza las facturas cubiertas.

**Hardening (Fase 1 — H2):**
- Límite de tamaño: `MAX_BYTES_COMPROBANTE = 10 * 1024 * 1024` (10 MB).
- Lista blanca de firmas: PDF, JPEG, PNG, WEBP, GIF, TIFF, BMP.

## Autenticación y control de acceso (RBAC)

Desde la iteración de RBAC, el backend **crea sesiones Django reales** en el login:

- `usuarios/views/querys_login.py` — `LoginView.post()` valida credenciales y escribe en
  `request.session`: `num`, `rol_codigo`, `usuario`.
- `LogoutView` nuevo — `POST /api/logout/`, invoca `request.session.flush()`.
- `CORS_ALLOW_CREDENTIALS = True` en `settings.py`.

**Protección por rol: `core/permisos.py`**
- **`SesionRequerida`** — excepción 401 si no hay sesión o `rol_codigo` es inválido.
- **`TieneRolPermitido`** — `BasePermission` de DRF que revisa sesión y valida rol.
- **`RolRequeridoMixin`** — mixin para `APIView` con `roles_permitidos = [...]`.

25 vistas llevan `RolRequeridoMixin`. Restricciones varían por app (dashboard, facturas, proveedores,
usuarios, reportes, historial, configuracion, etc.).

### Roles en la BD

Tabla `ROL`: `ADM` Administrador, `GGL` Gerente general, `GDA` Gerente de área, `CPP` Cuentas
por pagar.

---

# 3 · Estructura del frontend (`FrontEnd/`)

Vite + React (JavaScript, sin TypeScript), migración completa desde el sistema vanilla anterior.
Se sirve en desarrollo desde `http://localhost:5173` (dev server de Vite); en producción se
compila a `dist/` y se sirve como archivos estáticos.

Dependencias aprobadas: React 18+, react-router-dom, Vite, recharts (gráficas). Nada más sin aprobación explícita.

## Estructura de `src/`

```
FrontEnd/src/
├── main.jsx                   Punto de entrada: monta <App /> en BrowserRouter.
├── App.jsx                    Árbol de rutas completo (públicas + privadas).
│                              Code-splitting con React.lazy + Suspense por ruta.
├── config/
│   └── entorno.js             Constantes globales: VITE_API_URL, CLAVE_SESION, etc.
├── servicios/                 Funciones compartidas (sin estado):
│   ├── api.js                 Cliente HTTP centralizado con fetch, credentials:'include',
│   │                          manejo de 401, helpers: obtener/enviar/parchar/eliminar.
│   ├── endpoints.js           TODAS las rutas de la API en un solo objeto (relativas).
│   ├── errores.js             Función mensajeErrorSeguro(status, mensaje).
│   ├── descargas.js           Función descargarArchivo(ruta, nombre, mensajeSinArchivo).
│   └── fechas.js              Helpers de formato de fecha/hora.
├── contextos/
│   ├── SesionContexto.jsx     React Context con sesión persistida en
│   │                          sessionStorage.invoxa_session (mismo contrato que antes).
│   │                          Expone: iniciarSesion, cerrarSesion, actualizarSesion.
│   └── RefrescoContexto.js    Pub-sub para que facturas/reportes pidan refresco
│                              inmediato del badge de notificaciones y pendientes.
├── hooks/                     Custom hooks (acceso a contextos/estado/API):
│   ├── useSesion.js           Acceso directo a la sesión desde cualquier componente.
│   ├── useApi.js              Hook de carga/error alrededor de ejecutar() (fetch).
│   ├── useRol.js              Acceso a rol_codigo + helper tieneRol(['ADM','GGL']).
│   └── (otros)                helpers más específicos por módulo.
├── componentes/               Componentes compartidos (sin estado, o con estado mínimo):
│   ├── store.js               Pub-sub propio minimalista.
│   ├── Toast.jsx              mostrarToast(mensaje, tipo).
│   ├── Confirmacion.jsx       mostrarConfirmacion(mensaje, opciones).
│   ├── Cargando.jsx           mostrarCargando()/ocultarCargando() — overlay con contador.
│   ├── Modal.jsx              Modal genérico controlado por estado.
│   ├── RutaProtegida.jsx      Envuelve rutas privadas: exige sesión y rol (opcional).
│   └── PlaceholderModulo.jsx  UI mínima de infraestructura.
├── layout/                    Shell de la app autenticada (header + sidemenu + Outlet):
│   ├── Layout.jsx             Componente contenedor principal.
│   ├── Header.jsx / Header.css             Perfil dropdown, logout bilateral, campana de notificaciones.
│   ├── Sidemenu.jsx / Sidemenu.css         Navegación, submenús, badge de pendientes, RBAC.
│   └── IconoNotificacion.jsx  Íconos SVG por tipo de notificación.
├── paginas/                   Una carpeta por módulo/pantalla (implementación real):
│   ├── login/                 Login.jsx, RecuperarContrasena.jsx, NuevaContrasena.jsx.
│   ├── dashboard/             Dashboard.jsx (KPIs, gráficas con recharts).
│   ├── facturas/              Facturas.jsx + modales: Cargar, Agregar, Ver, Comprobante, VistaPendientes.
│   ├── proveedores/           Proveedores.jsx (KPIs, tabla, CRUD en modal).
│   ├── usuarios/              Usuarios.jsx (KPIs, tabla, CRUD en modal, alta en 2 pasos).
│   ├── perfil/                Perfil.jsx (ver/editar datos personales, cambiar contraseña).
│   ├── reportes/              Reportes.jsx (orquestador) + ModalGeneracion, ModalVistaPrevia.
│   ├── historial/             Historial.jsx (auditoría: KPI, tabla, filtro por tipo).
│   └── configuracion/         Configuracion.jsx (formulario: parámetros globales).
├── estilos/
│   └── global.css             CSS global (portado, no duplicado en componentes).
│                              Redefine estilos de componentes compartidos (Toast, Modal,
│                              Cargando, etc) que ahora inyectan markup/estilos dinámicamente.
└── assets/                    Íconos e imágenes reorganizados:
    ├── iconos/
    │   ├── comunes/           Iconos reutilizados.
    │   ├── dashboard/         Iconos del módulo dashboard.
    │   ├── facturas/          Iconos del módulo facturas.
    │   ├── header/            Iconos del header (perfil, logout, notificaciones).
    │   ├── proveedores/       Iconos del módulo proveedores.
    │   ├── reportes/          Iconos del módulo reportes.
    │   ├── sidemenu/          Iconos del sidemenu (navegación, expandir).
    │   └── usuarios/          Iconos del módulo usuarios.
    ├── imagenes/              Imágenes generales (logos, banners).
    └── (cada carpeta con index.js de reexportación).
```

Se importan assets como módulos de Vite (`import { iconoAgregar } from '@/assets/iconos/comunes'`),
nunca por ruta absoluta. Alias `@` → `src/` (configurado en `vite.config.js`).

## Núcleo de ruteo: `App.jsx`

Árbol de rutas con:
- Rutas públicas: login, recuperación de contraseña (sin `RutaProtegida`).
- Rutas privadas: envueltas en `<RutaProtegida>` con rol requerido (opcional).
- **Code-splitting:** cada ruta lazy-loaded con `React.lazy()` + `<Suspense>`.
  - **Excepción:** `Layout`, `Header`, `Sidemenu`, login NO son lazy (camino crítico).
- `<RutaProtegida>` valida sesión y rol, lanza `<Navigate to="/login" />` si no aplica.

## Modales — patrón establecido

Cada módulo grande (`facturas`, `reportes`) sigue el patrón:
- **Orquestador principal** con estado `[modalAbierto, setModalAbierto]`.
- **Componentes separados** por modal, cada uno con su propia lógica.
- **Props bidireccionales:** orquestador pasa `abierto`/`onCerrar`/`onGuardar`; modal notifica cambios.

No hay un componente genérico de modal compartido (cada uno es vanilla React con `<div className="modal-overlay">`).

## Decisiones de UI conservadas (no simplificar)

- **Reportes — rango mensual:** 4 `<select>` de día/mes (Desde/Hasta) porque **no hay año** (es plantilla repetida).
- **Reportes — hora de programación:** 3 `<select>` propios (hora 12h, minutos, AM/PM), no `<input type="time">`.
- **Reportes — checkbox "Generar también ahora":** generación personal + programación en una sola llamada.
- **Usuarios — alta en 2 pasos:** persona (POST), espera 2 s, usuario (POST). Deliberado.
- **Facturas — modal de pago:** asistente en 2 pasos (subir comprobante, capturar fecha/monto/cuenta), validación de monto exacto.
- **Proveedores — restricción de campos para GGL:** ocultos en UI (backend rechaza igual).
- **Facturas — multi-concepto:** tabla editable dentro del modal, agregar/eliminar filas.

---

# Organización del backend — carpetas, funciones y verificación

Cómo se organiza `BackEnd/` y qué funciones usar para trabajar con orden.

## Árbol canónico

```
BackEnd/
├── manage.py                  entry de Django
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
│   └── init_db.sql            orquestador de instalación desde cero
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
3. **Todo view/service nuevo se reexporta en el `__init__.py` de su paquete.**
4. **SQL crudo en `database/`, agrupado por tipo** (`esquema/`, `procedimientos/`,
   `vistas/`, `semillas/`, `consultas/`). `esquema/create.sql` es SOLO para inicialización desde cero.
5. **Las vistas de Postgres no aceptan parámetros**: el `WHERE` parametrizado va en la query del service.
6. **Nombres en español** en todo: tablas, columnas, SPs, vistas, clases, funciones.
7. **DB separada para auditoría**: `database_movimientos/` con alias `'movimientos'` en `BackEnd/django_invoxa/settings/base.py`.
8. **Sin tooling nuevo** (pip, linters, CI) salvo Graphify, que ya está aprobado.
9. **El scheduler es único y compartido**: `core/scheduler.py`; una app nueva con jobs se registra ahí.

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
- Si se afirma que un endpoint responde: probarlo con `runserver` + `curl` con la salida real.
- Si se agregó SP/vista: avisar en el reporte que hay que aplicarlo a mano.
- Si se tocó la ingesta XML: operar sobre **bytes**, preservar `registrar_factura_xml()` reutilizable.

---

# Organización del frontend — carpetas, funciones y verificación

Cómo se estructura `FrontEnd/src/` en React/Vite y qué procedimientos seguir al trabajar.

## Árbol canónico

```
FrontEnd/
├── README.md                  Guía rápida de stack, requisitos, comandos, variables de entorno.
├── DEPENDENCIAS.md            Detalle de librerías y por qué se incluyeron.
├── vite.config.js             Configuración de alias (@), dev server, build.
├── package.json               Dependencias (react, react-router-dom, recharts, vite).
├── .env.example               VITE_API_URL — documenta la única variable.
├── .env.local                 (no versionado) — valores reales en desarrollo.
├── index.html                 HTML shell único (punto de entrada del navegador).
├── public/                    Assets servidos tal cual (favicon, etc).
└── src/
    ├── main.jsx               import React, crea raíz con createRoot + <BrowserRouter>.
    ├── App.jsx                Árbol de rutas + code-splitting + RutaProtegida.
    ├── config/entorno.js      VITE_API_URL + constantes globales.
    ├── servicios/             Funciones sin estado (no hooks):
    │   ├── api.js             fetch centralizado + 401 handling.
    │   ├── endpoints.js       Todas las rutas de la API.
    │   ├── errores.js         mensajeErrorSeguro.
    │   ├── descargas.js       descargarArchivo.
    │   └── fechas.js          Helpers de formato.
    ├── contextos/
    │   ├── SesionContexto.jsx React Context + sessionStorage.
    │   └── RefrescoContexto.js Pub-sub de refrescos inmediatos.
    ├── hooks/                 useSesion, useApi, useRol, (otros).
    ├── componentes/           Compartidos: Toast, Confirmacion, Cargando, Modal, RutaProtegida.
    ├── layout/                Shell de app autenticada (header, sidemenu):
    │   ├── Layout.jsx          Contenedor principal.
    │   ├── Header.jsx / Header.css
    │   ├── Sidemenu.jsx / Sidemenu.css
    │   └── IconoNotificacion.jsx
    ├── paginas/               Una carpeta por módulo/pantalla:
    │   ├── login/             Funcional: Login, recuperación, nueva contraseña.
    │   ├── dashboard/         KPIs, gráficas recharts.
    │   ├── facturas/          Listado + 4 modales + vista pendientes.
    │   ├── proveedores/       KPIs + tabla + CRUD.
    │   ├── usuarios/          KPIs + tabla + CRUD (2 pasos).
    │   ├── perfil/            Autoservicio: datos personales + cambio de contraseña.
    │   ├── reportes/          Orquestador + 1 modal parametrizado + vista previa.
    │   ├── historial/         Auditoría: KPI + tabla + filtro.
    │   └── configuracion/     Formulario: parámetros globales.
    ├── estilos/
    │   └── global.css         CSS global (portado, no duplicado en componentes).
    └── assets/                Íconos + imágenes reorganizados:
        ├── iconos/
        │   ├── comunes/, dashboard/, facturas/, header/, proveedores/, reportes/,
        │   │ sidemenu/, usuarios/  (cada módulo con su carpeta de iconos).
        │   └── (cada carpeta con index.js de reexportación).
        └── imagenes/          Imágenes generales (logos, banners).
```

El proyecto vive en `FrontEnd/` (React, Vite).

## Reglas de organización

1. **Una carpeta = un módulo/pantalla.** Nada de archivos `MiComponente.jsx` sueltos en `src/`.
2. **Modales dentro de la carpeta del módulo,** no un componente genérico compartido.
3. **Lógica compartida → `servicios/`, `hooks/`, `componentes/`:**
   - `servicios/api.js` — fetch con `credentials: 'include'`.
   - `servicios/endpoints.js` — todas las URLs.
   - `hooks/useApi.js` — call wrapper con cargando/error.
   - `hooks/useRol.js` — RBAC.
   - `componentes/Toast.jsx`, `Cargando.jsx`, `Confirmacion.jsx` — UI global.
4. **CSS:** `global.css` para estilos globales; `Modulo.css` en carpeta del módulo si es específico.
5. **Sesión:** `SesionContexto` + `useSesion()` — sessionStorage.invoxa_session (mismo contrato).
6. **Cada fetch → `credentials: 'include'` en `api.js` centralmente.**
7. **Manejo de 401:** `api.js` lo hace automáticamente; componentes NO necesitan validar.
8. **Idioma español** en identificadores, strings, comentarios.

## Procedimientos de trabajo

| Tarea | Cómo hacerlo |
|---|---|
| Agregar una página/módulo nuevo | 1. Crear carpeta `src/paginas/<nombre>/`. 2. `<Nombre>.jsx` + `<Nombre>.css`. 3. Agregar ruta en `App.jsx` con `React.lazy()`. 4. Agregar entrada en sidemenu. 5. Verificar con `npm run dev`. |
| Agregar un modal a un módulo existente | 1. Nuevo archivo `Modal<Nombre>.jsx` en carpeta del módulo. 2. Agregar estado `[<nombre>Abierto, set<Nombre>Abierto]` al orquestador. 3. Pasar props: `abierto`/`onCerrar`/`onGuardar`. 4. Conectar evento que abre. |
| Usar sesión | `const { sesion } = useSesion();` → acceso a `sesion.num`, `sesion.rol_codigo`, etc. |
| Llamar a la API | `const { cargando, error, ejecutar } = useApi();` → `await ejecutar(() => obtener(Endpoints.facturas))`. |
| Mostrar toast/confirmar | `import { mostrarToast } from '@/componentes/Toast';` → `mostrarToast('Guardado', 'exito')`. |
| Descargar archivo | `import { descargarArchivo } from '@/servicios/descargas';` → `descargarArchivo('/facturas/1/descargar-xml/', 'factura.xml')`. |
| RBAC en UI | `const { tieneRol } = useRol(); if (!tieneRol(['ADM'])) return null;` |

## Verificación obligatoria antes de reportar

- **`npm run build` sin errores.** Genera `dist/`.
- **`npm run dev` levanta en `http://localhost:5173`.** Navega por las páginas con backend
  corriendo (localhost:8000). Verifica que no hay 401/red inesperados.
- **Backend debe estar corriendo** para que los fetches funcionen.
- **Sesión en storage:** abre DevTools → Application → sessionStorage → verifica
  `invoxa_session` existe tras login exitoso.
- **Si agregaste async/fetch:** usa `useApi()` hook; no fetch raw en componentes.
- **Si agregaste un módulo nuevo:** check en sidemenu que aparece, RBAC funciona, rutas protegidas rechaza sin sesión.
