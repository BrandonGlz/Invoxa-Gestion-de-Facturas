# Dependencias del frontend (React)

Inventario de todo lo que trae `FrontEnd/package.json` a la fecha de este documento, leído
directo del `package-lock.json` real (no de memoria). Pensado para alguien que llega al repo
por primera vez y quiere saber qué hay instalado, para qué se usa concretamente en Invoxa, y
qué se decidió NO instalar.

Es el único directorio del proyecto con `package.json`/`node_modules`: `BackEnd/` sigue siendo Django puro.

## Entorno de construcción

Construido y verificado con:

```
node -v   # v24.18.0
npm -v    # 11.16.0
```

(Node 18+ debería bastar para Vite 8, pero la versión verificada es la de arriba — si algo no
compila con una versión más vieja, probar primero con esta.)

## Dependencias de producción

Van al bundle final que se sirve al navegador.

| Paquete | Versión instalada | Para qué se usa en Invoxa |
|---|---|---|
| [`react`](https://www.npmjs.com/package/react) | `19.3.0` | El framework de UI en sí: todos los componentes de `src/componentes/`, `src/layout/` y `src/paginas/`. |
| [`react-dom`](https://www.npmjs.com/package/react-dom) | `19.3.0` | Monta el árbol de React en el DOM real (`src/main.jsx`, `createRoot`). |
| [`react-router-dom`](https://www.npmjs.com/package/react-router-dom) | `7.18.4` | Árbol de rutas de `src/App.jsx` (`<Routes>`/`<Route>`), navegación con `<NavLink>` en `Header.jsx`/`Sidemenu.jsx`, las rutas protegidas por rol (`RutaProtegida.jsx`, espejo de `RolRequeridoMixin` del backend), y el code-splitting por ruta: cada página se carga con `React.lazy()` y se resuelve dentro del árbol de `<Routes>`. |
| [`recharts`](https://www.npmjs.com/package/recharts) | `3.10.1` | Las dos gráficas de `paginas/dashboard/Dashboard.jsx` (barras "Facturas por mes" y pastel "Estado de facturas"), incluidas las etiquetas de valor siempre visibles sobre cada barra/rebanada (`<LabelList>` y un render propio: blanco sobre el pastel, oscuro sobre las barras, sin etiqueta en ceros). |

## Dependencias de desarrollo

Solo se usan para construir el proyecto; no viajan al navegador.

| Paquete | Versión instalada | Para qué se usa en Invoxa |
|---|---|---|
| [`vite`](https://www.npmjs.com/package/vite) | `8.3.0` | Servidor de desarrollo (`npm run dev`) y el build de producción (`npm run build`, Rollup por debajo). También resuelve el alias `@` → `src/` (ver `vite.config.js`) y hace el code-splitting por ruta que usa `React.lazy()` en `App.jsx`. |
| [`@vitejs/plugin-react`](https://www.npmjs.com/package/@vitejs/plugin-react) | `6.1.1` | Plugin oficial que le enseña a Vite a transformar JSX/Fast Refresh; sin esto Vite no sabe compilar los `.jsx` del proyecto. |

## Decisiones deliberadas: qué NO se instaló

- **axios** — no hace falta. Todas las llamadas HTTP pasan por el cliente propio en
  `src/servicios/api.js` (`peticion`/`obtener`/`enviar`/`parchar`/`eliminar`, sobre `fetch`
  nativo), que ya centraliza `credentials: 'include'`, el manejo uniforme de 401 (limpia la
  sesión y redirige a `/login`) y el mapeo de errores de negocio vs. 5xx
  (`src/servicios/errores.js`). Agregar axios encima de eso solo duplicaría lo que ya
  funciona en los 10 módulos migrados.
- **Un state manager (Redux/Zustand/Jotai/etc.)** — no hace falta. El estado de sesión vive en
  `src/contextos/SesionContexto.jsx` (Context de React); el estado que necesita ser
  "imperativo" (disparado desde módulos que no son componentes, o entre componentes que no
  comparten árbol) usa el store mínimo propio de `src/componentes/store.js`
  (`crearStore` + `useSyncExternalStore`, ya usado por `Toast.jsx`, `Cargando.jsx` y, desde
  esta tanda, `contextos/RefrescoContexto.js` para el refresco inmediato de notificaciones y
  el badge de pendientes). Es deliberadamente mínimo: no hay reducers, ni acciones, ni
  middleware — un objeto con `obtenerEstado`/`actualizar`/`suscribir`.
- **Un UI kit (MUI, Chakra, Ant Design, etc.)** — no hace falta. El CSS de cada componente está
  portado con estilos actualizados (mismas clases `invoxa-*`), y `src/estilos/global.css`
  concentra lo compartido (botones, modales, tablas, KPIs, toasts). Meter un UI kit encima
  reescribiría un sistema visual que ya existe y ya se probó.
- **Tailwind o CSS-in-JS (styled-components, emotion, etc.)** — no hace falta, mismo motivo
  que el punto anterior: el CSS ya está escrito y organizado por componente
  (`paginas/<modulo>/<Modulo>.css`, `layout/*.css`), no hay necesidad de un sistema de
  utilidades ni de generar CSS en runtime.
- **TypeScript** — decisión explícita del usuario de mantener JavaScript plano (`.jsx`) en
  esta migración, igual que el frontend viejo era JS plano sin tipos.
- **Nada bajo la autorización de instalar dependencias adicionales dada durante esta
  sesión** — se revisaron las tres tareas de esta tanda (migración de `reportes`, refresco
  inmediato de notificaciones/pendientes, code-splitting por ruta) y ninguna necesitó algo
  fuera de lo ya aprobado: `reportes` se resolvió con el cliente HTTP y los componentes ya
  existentes; el refresco inmediato reutiliza `componentes/store.js`; el code-splitting usa
  `React.lazy()` + `<Suspense>`, nativos de React. No se instaló ningún paquete nuevo.

## Comandos básicos

```bash
# Desde FrontEnd/
npm install       # instala las dependencias de package-lock.json
npm run dev        # servidor de desarrollo de Vite, con recarga en caliente
npm run build       # build de producción a dist/
npm run preview     # sirve dist/ localmente, para probar el build de producción
```

El backend (Django) debe estar corriendo aparte en `http://localhost:8000` — ver
`BackEnd/2-estructura-backend.md` para levantarlo (`docker-compose up -d` para Postgres,
`python manage.py runserver`). La URL de la API se lee de `VITE_API_URL` en `.env.local`
(ver `.env.example`); si no está definida, `src/config/entorno.js` usa
`http://localhost:8000/api` por defecto.
