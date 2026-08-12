# 3 · Estructura del frontend (`FrontEnd/`)

Sin framework, sin build step, sin paquetes npm — módulos ES planos cargados directamente por
el navegador. Se sirve como archivos estáticos (p. ej. con XAMPP). `index.html` es la única
página shell; todo lo demás se inyecta en tiempo de ejecución.

> **No introducir bundlers, `package.json`, ni librerías de terceros** (ni por CDN). Ver
> `1-reglas.md`.

## Piezas centrales (`Js/`)

- **`Js/Url.js`** — la tabla de ruteo: mapea el nombre lógico de un componente (`dashboard`,
  `facturas`, `proveedores`, …) a su carpeta bajo `Components/`. Agregar una sección nueva
  implica agregar una entrada aquí.
- **`Js/Servicios.js`** (`Componentes()`) — el loader de componentes. Dado un entry
  `{parent, url}`, hace fetch de `Components/<name>/<name>.html`, lo inyecta en `#<parent>`,
  y luego hace `import()` dinámico de `Components/<name>/Methods/<name>.js` llamando a su
  `init()` exportado si existe. Agrega parámetros de cache-busting en cada carga.
- **`Js/Main.js`** — arranca la app en `window load`: revisa la clave `invoxa_session` de
  `sessionStorage` (redirige a login y lanza excepción si no existe), luego carga
  `header`/`sidemenu`/`dashboard` en sus contenedores. También exporta
  `cargarComponente(nombre)`, usado por los clics de navegación para cambiar la sección
  `#content`.
- **`Js/Alertas.js`** — utilidades UI: `mostrarToast(mensaje, tipo)`, `mostrarConfirmacion(titulo, descripcion, callback)`.
  Inyecta markup dinámico en DOM, estilos en `StyleGeneral.css`.
- **`Js/Cargando.js`** nuevo — overlay global de carga: `mostrarCargando()`, `ocultarCargando()`.
  Mantiene contador interno para llamadas concurrentes (si hay 3 llamadas simultáneas, solo desaparece
  cuando el contador llega a 0). Inyecta markup dinámico, estilos en `StyleGeneral.css`. Envuelto en
  try/catch propio (fase 2) para que un DOM inesperado nunca deje el contador desincronizado.
- **`Js/Descargas.js`** nuevo — helper centralizado `descargarArchivo(url, nombreArchivo, mensajeSinArchivo)`:
  fetch→blob, maneja 404 con `mostrarToast`, muestra overlay de `Cargando.js` mientras descarga.
  Reutilizado por `facturas.js` y `reportes.js` (elimina duplicación de código blob). **Fase 2:**
  `mostrarCargando()` trasladado dentro del try (estaba fuera, dejaba overlay pegado si fallaba),
  y `<a download>` ahora se adjunta/desadjunta del DOM (fix cross-navegador).

## Anatomía de un componente

Cada carpeta `Components/<feature>/` sigue la misma forma:

```
Components/<feature>/
├── <feature>.html          fragmento de markup (NO una página completa)
├── Methods/<feature>.js    exporta init(); conecta eventos del DOM y llama a la API
└── Styles/                 CSS acotado a ese feature
```

`Api/` contiene **assets estáticos** (imágenes/íconos) organizados por el feature que los usa
— no respuestas de API, pese al nombre.

### Agregar una página nueva

1. Crear `Components/<name>/{<name>.html, Methods/<name>.js, Styles/}`.
2. Agregar la entrada en `Js/Url.js`.
3. Agregar un trigger de navegación que llame a `cargarComponente('<name>')`.

## Modales

Los modales son **markup plano ya presente en el `.html` del feature** (un `div` overlay que
se activa/desactiva con la clase `invoxa-modal-abierto`), no un componente de modal
genérico/compartido.

`Components/facturas/Methods/facturas.js` es la **implementación de referencia**: cada modal
(cargar factura, agregar factura manual, ver factura) tiene su propio trío
`abrirModalX` / `cerrarModalX` / `configurarModalX`, conectado desde `init()`. Seguir ese
patrón al agregar modales nuevos.

## Sesión y navegación

El frontend mantiene una sesión en `sessionStorage.invoxa_session` que guarda el **objeto JSON
completo** devuelto por el login: `num`, `usuario`, `nombre_pila`, `prim_apell`, `seg_apell`,
`correo`, `rol`, **`rol_codigo`** (nuevo en RBAC: la clave del rol, ej. `'ADM'`, `'GGL'`, etc.).

### Lectura y consumo de sesión

- `Js/Main.js` revisa que exista `invoxa_session` al cargar; si falta, redirige a login.
- `header.js` la consume para pintar nombre/rol/correo en el dropdown.
- `perfil.js` la consume y, tras editar datos personales, dispara el evento
  **`invoxa:sesion-actualizada`** en `window` para que `header.js` se refresque sin requerir login
  nuevo.
- Todos los componentes que llaman a la API (`facturas.js`, `proveedores.js`, `usuarios.js`,
  `reportes.js`, `perfil.js`, `configuracion.js`, `dashboard.js`, `historial.js`) incluyen
  `credentials: 'include'` en sus opciones de fetch, obligatorio para que el navegador envíe la
  cookie de sesión con cada request.

### Logout real (RBAC)

Desde RBAC (2026-08-09):

- **`header.js`** — el botón de cerrar sesión ahora es un `<a>` con `e.preventDefault()`. Antes
  de limpiar `sessionStorage` y navegar, hace `POST /api/logout/` con `credentials: 'include'`,
  que invoca `request.session.flush()` en el backend. El logout es ahora **bilateral** (sesión
  servidor + storage cliente).

### Manejo de 401 y redirect a login

Los 8 componentes que llaman a la API (`facturas.js`, `proveedores.js`, `usuarios.js`,
`reportes.js`, `perfil.js`, `configuracion.js`, `dashboard.js`, `historial.js`) validan en
cada fetch `response.status === 401`: si se recibe 401, limpian `sessionStorage.invoxa_session`
y redirigen a `Components/login/login.html` (la ruta real del componente, no un redirect HTTP).
**Uniforme desde fase 2 (2026-08-11):** `dashboard.js` e `historial.js` ahora tienen el mismo
patrón que los otros 6.

### Ocultamiento de UI por rol

Desde RBAC, la visibilidad de elementos depende de `rol_codigo`:

- **`header.js`** — `#enlace-configuracion` (icono de engrane) oculto (`hidden = true`) si
  `sesion.rol_codigo !== 'ADM'` (protección secundaria; el backend ya lo rechaza).
- **`sidemenu.js`** — `button[contenido="usuarios"]` oculto para no-ADM; `button[contenido="proveedores"]`
  + `button[contenido="historial"]` + sub-item "Pendientes" (`#btnExpandirFacturas` y su flecha)
  ocultos para CPP (solo ADM/GGL/GDA ven esos módulos).
- **`facturas.js`** — `#btnAgregar` (cargar factura) oculto para CPP; los botones de acción por
  fila (Autorizar, Rechazar, Pagar) validan rol (`ROLES_AUTORIZAR`, `ROLES_PAGAR`) antes de
  pintar.
- **`proveedores.js`** — `#btnAgregarProveedor` oculto para no-ADM; en modal de editar, campos
  nombre/RFC/estado/sucursal + `#btnNuevaSucursal` deshabilitados (`disabled = true`) para GGL
  (espeja la restricción real del backend: GGL solo edita contactos).
- **`reportes.js`** — `#btnConfig` (engrane de configuración nivel-sistema) oculto excepto ADM/GDA
  (`ROLES_CONFIG_SISTEMA`).

### CSS global y componentes — estilos

**Fix de `[hidden]` atributo:**
El atributo nativo `[hidden]` del navegador no sobrescribía reglas CSS existentes tipo
`.invoxa-btn { display:inline-flex }`. Se agregaron reglas explícitas en:

- `FrontEnd/Css/StyleGeneral.css`: `.invoxa-btn[hidden] { display:none }`,
  `.invoxa-btn-filtro[hidden] { display:none }`.
- `FrontEnd/Components/sidemenu/Styles/sidemenu.css`: `.sidemenu-container button[hidden]`,
  `.sidemenu-btn-expandir[hidden]`, `.invoxa-badge-contador[hidden]` (este último fix del badge
  de "Pendientes" que mostraba "0" en vez de desaparecer).
- `FrontEnd/Components/header/Styles/header.css`: `.dropdown-item[hidden]` (para el engrane de
  configuración).

**Cambios en `StyleGeneral.css` (tanda de UI/UX 2026-08-11, fase 2 y 3):**
- `.invoxa-modal-cerrar` rediseñado: de "×" gris sin fondo a botón circular 36px con fondo/borde.
- `.invoxa-btn-secondary` mejorado: texto más oscuro (`#2c3550`), mejor contraste, borde definido.
- **Nuevos estilos para helpers:**
  - `.invoxa-toast-*` (contenedor, título, descripción, botón cerrar) — estilos para toasts de `Alertas.js`.
    - **`.invoxa-toast-mensaje`** — agregado `white-space: pre-line;` (fase 3) para que saltos de
      línea `\n` de mensajes migrados desde `alert()` se rendericen como saltos reales.
  - `.invoxa-confirm-*` (modal de confirmación, botones) — estilos para confirmaciones.
  - `.invoxa-cargando-*` (overlay, spinner, texto) — estilos para overlay de carga de `Cargando.js`.
    - **`.invoxa-cargando-overlay`** — refactorizado (fase 2): cambió de toggle `display:none/flex` a
      `visibility/opacity/pointer-events` (siempre `display:flex`, invisible sin clase
      `.invoxa-cargando-visible`); con `top/right/bottom/left:0` y `width/height:100%` explícitos
      para mejor renderizado cross-navegador.
  - **Gap cerrado:** antes `Alertas.js` inyectaba markup con esas clases, pero CSS no estaba en
    ningún `.css` del proyecto. Ahora todo en `StyleGeneral.css`.

**Cambios en `Components/facturas/Styles/facturas.css`:**
- `.invoxa-det-regresar` ("Regresar" del modal "Ver factura"): pasó de texto plano gris a botón
  secundario con fondo/borde (consistente con otros botones).

**Cambios en `Components/header/Styles/header.css` (campana):**
- Estilos nuevos para `.notificaciones-container`, `.notificaciones-boton`, `.invoxa-badge-contador`,
  `#dropdown-notificaciones` (encabezado, lista, pie). Panel abre hacia izquierda (análogo a
  `.dropdown-perfil` pero para notificaciones).

## Componente `reportes` — decisiones de UI deliberadas

`Components/reportes/` tiene varias decisiones que **no** hay que "simplificar" a controles
nativos:

- **El rango mensual usa 4 `<select>`** (día/mes de "Desde" y "Hasta", precargados hoy →
  hoy+1 mes por defecto, ambos editables) en vez de `<input type="date">`, porque **no hay año
  que capturar**: es una plantilla de día/mes que se repite cada ciclo.
- **La hora de las programaciones diario/semanal usa 3 `<select>` propios** (hora 1-12,
  minutos, AM/PM) en vez de `<input type="time">`: el formato 12h/24h de ese input depende del
  navegador y `lang="en-US"` no lo fuerza de forma confiable (se probó y Brave lo sigue
  mostrando en 24h).
- Los checks "Diaria o semanal" / "Mensual" son **mutuamente excluyentes** y controlan qué
  bloque de campos se muestra.
- El checklist de proveedores (`GET /api/proveedores/`) es **compartido entre los cuatro
  flujos**, con un checkbox maestro "Todos los proveedores".
- La validación del rango (máximo un mes de diferencia) se hace aquí **y también** en el
  backend — la duplicación es intencional, no se quita de ningún lado.
- **Descarga de reportes:** `descargarReporte()` reutiliza `descargarArchivo()` de `Js/Descargas.js`
  (elimina código duplicado con `facturas.js`).

## Componente `facturas` — cambios en descargas y módulo de pendientes

`Components/facturas/` (módulo principal de gestión de facturas) tiene varios cambios:

**Refactor de descargas (tanda 1) + fix del bug de descarga (fase 2):**
- Función local `descargarArchivo(url, nombreArchivo, mensajeSinArchivo)` eliminada (tanda 1).
- Ahora importa `descargarArchivo` de `Js/Descargas.js` centralizado (tanda 1).
- Funciones wrapper (`descargarXml`, `descargarPdf`, `descargarComprobante`, `descargarXmlPendiente`)
  siguen igual, solo delegan a la función central (tanda 1).
- **Bug de descarga corregido (fase 2):** `Js/Descargas.js` ahora adjunta el `<a download>` al DOM
  antes de `.click()` y lo remueve después (cross-navegador: un enlace no adjunto no siempre dispara
  descarga). Además, `mostrarCargando()` se trasladó DENTRO del `try` para que excepciones de DOM
  no dejen el overlay pegado.

**Módulo de XMLs pendientes:**
- 3 strings de UI cambiaron: "XML" → "factura(s)" (vacío de tabla, confirmación de descarte,
  toast de éxito descarte). Sin cambios en ids, funcionalidad ni lógica de negocio.

## Componente `dashboard` — KPI Pendientes sincronizado + etiquetas en gráficas

`Components/dashboard/` (panel de inicio con KPIs y gráficas):

**Cambio en KPI "Pendientes":**
- Antes: consumía `facturas_pendientes` de la vista `VW_Dashboard_KPI`.
- Ahora: consulta `GET /api/facturas/xml-pendientes/` (nueva función `cargarKpiPendientes()`),
  mismo número que el badge "Pendientes" del submenú de sidemenu (fuente única de verdad).
- Reduce divergencia visual entre KPI y submenú.

**Etiquetas permanentes en gráficas (2026-08-12):**
- Plugin de Chart.js custom `pluginEtiquetasDatos` dibuja valores numéricos directamente en las
  gráficas ("Facturas por mes" en barras, "Estado de facturas" en pastel) sin necesidad de hover.
- Hook `afterDatasetsDraw(chart)` itera sobre elementos gráficos y dibuja con `ctx.fillText()`,
  usando `elemento.tooltipPosition()` (nativo de Chart.js, genérico a todos los tipos de gráfica).
- Colores: blanco en pastel (fondo sólido), oscuro (`#2c3550`) en barras. Filtro de ceros para
  evitar ruido. No interfiere con tooltip de hover (`options.plugins` intacta).
- **Sin librerías externas:** reutiliza API de plugins que Chart.js v3+ ya expone.

## Componente `configuracion` — parámetros globales

`Components/configuracion/` implementa un formulario para editar los parámetros globales del
sistema (razón social, RFC, teléfono, correo, moneda, plazo pago, día corte, antigüedad máxima).
Layout: toolbar vacío + card con formulario. Peculiaridades:

- **`dia_corte` es automático por defecto:** si es NULL en la BD, el backend lo resuelve al
  último día del mes actual (se muestra calculado en el campo). Al guardar, si se deja vacío,
  se manda NULL para volver a modo automático.
- **`max_antiguedad_dias` también es opcional:** sin límite si es NULL.
- **Update parcial:** solo se actualizan los campos que se tocan; el formulario no manda campos
  vacíos innecesariamente.

## Componente `historial` — auditoría de movimientos

`Components/historial/` (toolbar + KPI + tabla + filtro por tipo de movimiento) muestra la
auditoría de cambios en facturas desde la BD separada `invoxa_movimientos_db`. Tipos de movimiento:

| Tipo | Descripción |
|---|---|
| `REC` | Factura registrada: carga manual de XML CFDI o ingesta automática desde correo (mismo tipo, origen distinguido en descripción del movimiento) |
| `AUT` | Factura autorizada |
| `REA` | Factura rechazada |
| `PAG` | Factura pagada (pago registrado) |
| `MOD` | Modificación de factura (infraestructura, sin emisor todavía — para uso futuro) |

El `<select>` de filtro incluye todas estas opciones. Cada tipo tiene un ícono asociado en
`ICONOS_TIPO` (cartel azul, check, prohibido, dinero, lápiz). Cambios recientes:
- Tipo `MOD` agregado a infraestructura (sin flujo que lo dispare hoy).

## Componente `header` — campana de notificaciones

`Components/header/` ahora incluye una campana de notificaciones internas (sistema de alertas
para eventos críticos). Cambios en estructura y lógica:

- **HTML:** botón campana envuelto en `.notificaciones-container` con badge de contador (`.invoxa-badge-contador`)
  y panel desplegable `#dropdown-notificaciones` (estructura análoga a `.dropdown-perfil`). Panel abre
  hacia IZQUIERDA (`right: 0` explícito).
- **CSS (`header.css`):** estilos nuevos para `.notificaciones-container`, `.invoxa-badge-contador`,
  `#dropdown-notificaciones` (encabezado, `<hr>`, lista de ítems, `<hr>`, pie). Panel análogo a
  `.dropdown-perfil`. Hover corregido (fase 2): `.notificaciones-link:hover` ahora usa fondo pintado
  `#f4f7fb` + `border-radius` en vez de `text-decoration: underline`.
- **JS (`header.js`):**
  - **Polling cada 45 segundos** (`GET /api/notificaciones/`), siempre activo (incluso si la pestaña
    está en segundo plano — decisión de producto).
  - Pinta badge con contador de no leídas + lista de últimas 50 notificaciones ordenadas reciente primero.
  - **Toast crítico:** solo dispara `mostrarToast()` para tipos `XML_PEN` ("XML pendiente") y `VENCE`
    ("Factura próxima a vencer") si son nuevos desde el último poll (detecta delta).
  - **Marca leídas al abrir:** patrón WhatsApp — al abrir el panel, marca TODAS las notificaciones del
    usuario como leídas (`PATCH /api/notificaciones/leidas/` sin parámetro).
  - **Navegación:** clic en una notificación individual → la marca leída + navega al módulo relacionado
    (helper nuevo `navegarAModulo(tipo_modulo)` reutiliza `Componentes()` existente).
  - **XSS corregido (fase 2):** `pintarListaNotificaciones()` ahora usa `document.createElement()` +
    `textContent` para `titulo`/`descripcion`/`hora` (datos externos: nombres de proveedores, asuntos
    de correo) en vez de template string con `innerHTML`. Ícono SVG sigue usando `innerHTML` (constante
    local fija, segura).

## Componente `usuarios` — gestión y peculiaridades

`Components/usuarios/` está completamente implementado, siguiendo el mismo patrón que
`proveedores` (toolbar + KPIs + tabla + modal CRUD). Particularidades de diseño:

- **Alta de usuario es una transacción 2-pasos en el frontend** (pero secuencial, no paralelo):
  1. `POST /api/usuarios/persona/` crea la persona, espera 2 segundos (`ESPERA_ENTRE_PERSONA_Y_USUARIO_MS = 2000`).
  2. `POST /api/usuarios/insert/` crea el usuario con `num_persona`.
  - El delay es explícito a pedido del usuario: "porque sin la persona no existe un usuario".
  - El botón muestra estado ("Guardando persona…" → "Guardando usuario…").
  - **No** hay endpoint de "crear usuario automático"; ambos pasos son deliberados.

- **El campo "Contraseña" cambia de label en modo edición:** "Contraseña" al agregar, "Nueva
  contraseña (opcional)" al editar. Si se deja vacío en edición, no se actualiza. Si se llena,
  exige `contrasena_actual` (campo condicional `#filaContrasenaActual`, oculto por default,
  se muestra solo si editas Y escribes algo en nueva contraseña).

- **`formatearUltimoAcceso(valor)`**: Fix de timezone — el backend devuelve `TIMESTAMP` en
  JSON sin designador de zona (`Z`/offset). Si no lo trae, se le agrega `Z` antes de `new
  Date(...)` para que el navegador lo interprete como UTC y lo convierta a hora local. Sin
  este fix se mostraría UTC crudo como si fuera local (ej. 10:52pm en lugar de 3:57pm).

- **Validación de correo en vivo**: regex `REGEX_CORREO`, clase `.invoxa-input-invalido`
  (borde rojo). La clase fue promovida a `StyleGeneral.css` porque la comparten proveedores
  Y usuarios.

## Idioma

Los strings de UI, los comentarios y los identificadores están en español. El código nuevo
sigue esa convención.
