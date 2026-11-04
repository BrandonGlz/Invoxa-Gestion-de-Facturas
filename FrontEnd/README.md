# Invoxa — Frontend (React)

Reemplazo en React del frontend vanilla de Invoxa. Sin TypeScript.
El frontend anterior vive en el historial de git (commit `7cade78`, carpeta `FrontEnd/`; es solo referencia).

## Estado

Los **11 módulos** están implementados y funcionando: login (+ recuperar/nueva
contraseña), dashboard, facturas, proveedores, usuarios, perfil, reportes,
historial, configuración, más el header (con la campana de notificaciones) y
el sidemenu. No quedan páginas placeholder — todo consume la API real del
backend a través de `src/servicios/`.

## Stack

- **Vite** (build/dev server) + **React** (JavaScript).
- **react-router-dom** para ruteo.
- **recharts** para gráficas (dashboard).
- Cliente HTTP: `fetch` envuelto en `src/servicios/api.js` — sin axios.
- Estilos: CSS plano portado del frontend viejo — sin Tailwind, sin CSS-in-JS.

Detalle de cada dependencia (versión instalada y para qué se usa) en
[`DEPENDENCIAS.md`](./DEPENDENCIAS.md) — no se duplica aquí.

Ver `.claude/Contexto/Estructura-de-trabajo/1-reglas.md` (sección "Dependencias
y tooling") para el alcance exacto de la excepción que autorizó este stack:
solo estas dependencias, nada más sin aprobación explícita.

## Requisitos

- Node.js 20+ y npm.
- El backend Django corriendo en `http://localhost:8000` (ver
  `../BackEnd/` o `Backend/2-estructura-backend.md`). Sin backend arriba,
  todas las llamadas a la API fallan (401/red). El CORS del backend
  (`django_invoxa/settings/local.py`, `CORS_ALLOWED_ORIGINS`) ya incluye
  `http://localhost:5173` y `http://127.0.0.1:5173`, así que no hace falta
  tocar nada del lado del backend para desarrollar en local.

## Cómo levantarlo

```bash
cd FrontEnd
npm install
npm run dev       # http://localhost:5173
```

## Build de producción

```bash
npm run build      # genera dist/
npm run preview    # sirve dist/ localmente para probar el build
```

**Verificado:** `npm run build` corre limpio (701 módulos transformados) y
genera el code-splitting por ruta esperado (ver más abajo). **No verificado:**
no se probó la app en navegador contra un backend real en esta sesión —
verificarlo manualmente (`npm run dev` + backend en `:8000`, login con un
usuario real) antes de confiar en que cada módulo funciona de punta a punta.

## Variables de entorno

`VITE_API_URL` — URL base de la API (sin barra final). Se lee en
`src/config/entorno.js`. Vite carga `.env.local` (no versionado) en
desarrollo; `.env.example` documenta la variable. Si falta, se usa
`http://localhost:8000/api` por defecto (mismo valor que traía hardcodeado
cada componente del frontend viejo).

```
VITE_API_URL=http://localhost:8000/api
```

## Estructura de `src/`

```
src/
├── main.jsx                Punto de entrada: monta <App/> dentro de BrowserRouter.
├── App.jsx                 Árbol de rutas completo (públicas + privadas), con
│                           code-splitting por ruta vía React.lazy()/<Suspense>.
├── config/entorno.js        Lee VITE_API_URL y expone constantes (CLAVE_SESION, etc).
├── servicios/
│   ├── api.js               Cliente HTTP central: credentials:'include', manejo de 401,
│   │                        helpers obtener/enviar/parchar/eliminar, soporte FormData.
│   ├── endpoints.js          TODAS las rutas de la API en un solo lugar (relativas).
│   ├── errores.js            mensajeErrorSeguro(status, mensaje) — no exponer errores 5xx.
│   └── descargas.js          descargarArchivo(ruta, nombre, mensajeSinArchivo) para PDFs/XML.
├── contextos/
│   └── SesionContexto.jsx    Sesión en sessionStorage.invoxa_session (mismo contrato de
│                             siempre) vía Context, con iniciarSesion/cerrarSesion/actualizarSesion.
├── hooks/
│   ├── useSesion.js          Atajo sobre el contexto de sesión.
│   ├── useApi.js              cargando/error/ejecutar alrededor de una llamada a la API.
│   └── useRol.js              rolCodigo + tieneRol(['ADM','GGL']) — RBAC en UI.
├── componentes/               Compartidos entre módulos:
│   ├── store.js                Pub-sub mínimo propio para disparar UI global desde
│   │                           módulos que no son componentes (ver Toast/Cargando).
│   ├── Toast.jsx                mostrarToast(mensaje, tipo) — reemplaza alert().
│   ├── Confirmacion.jsx          mostrarConfirmacion(mensaje, opciones) — reemplaza confirm().
│   ├── Cargando.jsx              mostrarCargando()/ocultarCargando() — overlay con contador.
│   ├── Modal.jsx                  Modal genérico controlado por estado (abierto/onCerrar).
│   └── RutaProtegida.jsx          Exige sesión (y rol opcional) para una ruta privada.
├── layout/                    Shell de la app autenticada:
│   ├── Layout.jsx               header + sidemenu fijos + <Outlet/> del contenido.
│   ├── Header.jsx / Header.css   Perfil, logout bilateral, campana de notificaciones
│   │                             (polling cada 45s, badge de no leídas, marcado masivo).
│   ├── Sidemenu.jsx / Sidemenu.css  Navegación, submenús, badge de pendientes, RBAC.
│   └── IconoNotificacion.jsx     Íconos SVG por tipo de notificación (JSX, no innerHTML).
├── paginas/                   Un módulo por carpeta, todos implementados:
│   ├── login/                   Login, RecuperarContrasena, NuevaContrasena, ConfirmacionCambio.
│   ├── dashboard/                KPIs + gráficas (recharts: barras y pastel, con etiquetas).
│   ├── facturas/                  Listado, modales de carga XML / alta manual / ver factura /
│   │                             comprobante de pago, vista de XMLs pendientes.
│   ├── proveedores/                Listado, alta/edición, sucursales.
│   ├── usuarios/                    Gestión de usuarios (alta en 2 pasos, edición, RBAC de campos).
│   ├── perfil/                      Datos personales + cambio de contraseña.
│   ├── reportes/                    KPIs, tabla, generación/programación (modal de generación,
│   │                               vista previa), descarga de .xlsx.
│   ├── historial/                   Auditoría de movimientos (KPI + tabla filtrable).
│   └── configuracion/                Parámetros globales del sistema (formulario, solo ADM).
└── estilos/global.css         CSS global (diseños portados, estilos optimizados).
```

`componentes/PlaceholderModulo.jsx` sigue en el árbol pero ya no lo importa
ningún módulo — era el marcador usado mientras dashboard/facturas/etc. no
estaban migrados; quedó como código sin uso, no se tocó en esta revisión de
README por estar fuera de alcance.

`src/assets/` guarda íconos e imágenes en `iconos/<módulo>/` (con `iconos/comunes/` para los que se
repetían idénticos entre módulos) e `imagenes/`, cada carpeta con su propio
`index.js` de reexportación. Se importan como módulos de Vite
(`import { iconoAgregar } from '@/assets/iconos/comunes'`), nunca por ruta
absoluta. El alias `@` apunta a `src/` (configurado en `vite.config.js`).

## Code-splitting por ruta

`App.jsx` carga los ocho módulos de negocio (dashboard, facturas,
proveedores, usuarios, perfil, reportes, historial, configuración) con
`React.lazy()` + `<Suspense>`, uno por ruta — `Layout`/`Header`/`Sidemenu` y
el flujo de login se quedan con import estático porque son el camino crítico
de entrada. Antes de dividir el bundle, el chunk único rondaba **813 kB**; con
el split, el chunk inicial (`index-*.js`) quedó en **~297 kB** (verificado
con `npm run build` en esta sesión: 296.81 kB, gzip ~100 kB), y cada módulo
baja como su propio chunk bajo demanda (el más pesado hoy es
`Dashboard-*.js`, por recharts).

