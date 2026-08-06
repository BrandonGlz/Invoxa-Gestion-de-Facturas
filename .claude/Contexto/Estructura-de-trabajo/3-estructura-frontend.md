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

El frontend bloquea el acceso a todas las páginas según la clave `invoxa_session` de
`sessionStorage` (ver `Js/Main.js`). Esa clave guarda el **objeto JSON completo** que devuelve
el login (`num`, `usuario`, `nombre_pila`, `prim_apell`, `seg_apell`, `correo`, `rol`), no
solo el `num`.

- La consumen `header.js` (para pintar nombre/rol/correo en el dropdown) y `perfil.js`.
- `header.js` escucha el evento **`invoxa:sesion-actualizada`** en `window` — disparado por
  `perfil.js` tras editar datos personales — para repintarse sin requerir un login nuevo.
- "Cerrar sesión" limpia esa clave antes de navegar a login.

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

## Idioma

Los strings de UI, los comentarios y los identificadores están en español. El código nuevo
sigue esa convención.
