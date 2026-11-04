# 3 · Estructura del frontend (`FrontEnd/`)

Vite + React (JavaScript, sin TypeScript). Se sirve en desarrollo desde `http://localhost:5173` (dev server de Vite); en producción se
compila a `dist/` y se sirve como archivos estáticos. La configuración y dependencias están
documentadas en `FrontEnd/README.md` y `FrontEnd/DEPENDENCIAS.md` — no dupliques su contenido
aquí.

Dependencias aprobadas (única excepción a la regla de no nuevos paquetes): React 18+,
react-router-dom, Vite, recharts (gráficas). Nada más sin aprobación explícita.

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
│   ├── errores.js             Función mensajeErrorSeguro(status, mensaje) — no expone 5xx.
│   ├── descargas.js           Función descargarArchivo(ruta, nombre, mensajeSinArchivo).
│   └── fechas.js              Helpers de formato de fecha/hora (timezones, locales).
├── contextos/
│   ├── SesionContexto.jsx     React Context con sesión persistida en
│   │                          sessionStorage.invoxa_session.
│   │                          Expone: iniciarSesion, cerrarSesion, actualizarSesion.
│   └── RefrescoContexto.js    Pub-sub para que facturas/reportes pidan refresco
│                              inmediato del badge de notificaciones y pendientes.
├── hooks/                     Custom hooks (acceso a contextos/estado/API):
│   ├── useSesion.js           Acceso directo a la sesión desde cualquier componente.
│   ├── useApi.js              Hook de carga/error alrededor de ejecutar() (fetch).
│   ├── useRol.js              Acceso a rol_codigo + helper tieneRol(['ADM','GGL']).
│   └── (otros)                helpers más específicos por módulo.
├── componentes/               Componentes compartidos (sin estado, o con estado mínimo):
│   ├── store.js               Pub-sub propio minimalista (dispara cambios globales).
│   ├── Toast.jsx              mostrarToast(mensaje, tipo) — reemplaza alert().
│   ├── Confirmacion.jsx       mostrarConfirmacion(mensaje, opciones) — reemplaza confirm().
│   ├── Cargando.jsx           mostrarCargando()/ocultarCargando() — overlay con contador.
│   ├── Modal.jsx              Modal genérico controlado por estado (abierto/onCerrar/etc).
│   ├── RutaProtegida.jsx      Envuelve rutas privadas: exige sesión y rol (opcional).
│   └── PlaceholderModulo.jsx  UI mínima de infraestructura (existe pero sin uso actual;
│                              todos los 11 módulos están implementados).
├── layout/                    Shell de la app autenticada (header + sidemenu + Outlet):
│   ├── Layout.jsx             Componente contenedor principal.
│   ├── Header.jsx             Perfil dropdown, logout bilateral, campana de notificaciones.
│   ├── Header.css             Estilos.
│   ├── Sidemenu.jsx           Navegación, submenús, badge de pendientes, RBAC.
│   ├── Sidemenu.css           Estilos.
│   └── IconoNotificacion.jsx  Íconos SVG por tipo de notificación (JSX, no innerHTML).
├── paginas/                   Una carpeta por módulo/pantalla (implementación real):
│   ├── login/                 Login.jsx, RecuperarContrasena.jsx, NuevaContrasena.jsx,
│   │                          ConfirmacionCambio.jsx (completamente implementado).
│   ├── dashboard/             Dashboard.jsx (KPIs, gráficas con recharts).
│   ├── facturas/              Facturas.jsx (listado/tabla) + 4 modales:
│   │   ├── ModalCargarFactura.jsx      Subida de XML CFDI.
│   │   ├── ModalAgregarFactura.jsx     Alta manual + conceptos (multi-concepto).
│   │   ├── ModalVerFactura.jsx         Detalle + botones de acción (autorizar,
│   │   │                               rechazar, pagar), descargas (XML, PDF, comprobante).
│   │   ├── ModalComprobante.jsx        Subida de comprobante de pago.
│   │   ├── VistaPendientes.jsx         Listado de XMLs pendientes.
│   │   ├── utilidadesFacturas.js       Helpers compartidos (validaciones, formato).
│   │   ├── Dropzone.jsx                Componente para drag-drop de archivos.
│   │   └── Facturas.css                Estilos.
│   ├── proveedores/           Proveedores.jsx (KPIs, tabla, CRUD en modal).
│   │   └── Proveedores.css             Estilos.
│   ├── usuarios/              Usuarios.jsx (KPIs, tabla, CRUD en modal, generación
│   │                          automática de username, alta en 2 pasos).
│   │   └── Usuarios.css                Estilos.
│   ├── perfil/                Perfil.jsx (ver/editar datos personales, cambiar contraseña).
│   │   └── Perfil.css                  Estilos.
│   ├── reportes/              Reportes.jsx (orquestador) + componentes:
│   │   ├── ModalGeneracion.jsx         Modal único parametrizado: genera/programa reportes
│   │   │                               (sistema, personal, nivel). Reutilizado para los
│   │   │                               tres niveles (parametrizado por nivel/endpoints).
│   │   ├── ModalVistaPrevia.jsx        Vista previa de tabla antes de generar XLSX.
│   │   ├── utilidadesReportes.js       Helpers (rango, validaciones).
│   │   └── Reportes.css                Estilos.
│   ├── historial/             Historial.jsx (auditoría: KPI, tabla, filtro por tipo).
│   │   └── Historial.css               Estilos.
│   └── configuracion/         Configuracion.jsx (formulario: razón social, RFC,
│       │                      teléfono, correo, moneda, plazo pago, día corte, antigüedad).
│       └── Configuracion.css  Estilos.
├── estilos/
│   └── global.css             CSS global (portado, no duplicado en componentes).
│                              Redefine estilos de componentes compartidos (Toast, Modal,
│                              Cargando, etc) que ahora inyectan markup/estilos dinámicamente.
└── assets/                    Íconos e imágenes reorganizados:
    ├── iconos/
    │   ├── comunes/           Iconos reutilizados (agregar, eliminar, etc).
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

## Piezas centrales

### `servicios/api.js` — Cliente HTTP centralizado

Unifica todas las llamadas a la API con:
- `credentials: 'include'` (obligatorio para cookie de sesión).
- Manejo de 401 (limpia sesión, redirige a login).
- Helpers: `obtener(url, opciones)`, `enviar(url, datos, opciones)`, `parchar(url, datos)`, `eliminar(url)`.
- Soporte para FormData (multipart en facturas/pagos).

Centraliza en un solo módulo la lógica de fetch, credenciales y manejo de 401 que usan
todos los componentes que llaman a la API.

### `servicios/endpoints.js` — Tabla centralizada de rutas

Todas las URLs relativas de la API en un solo lugar. Cambios en puntos de entrada se actualizan aquí,
no en cada componente.

### `contextos/SesionContexto.jsx` — Sesión persistida

React Context que mantiene la sesión en `sessionStorage.invoxa_session`:
`num`, `usuario`, `nombre_pila`, `prim_apell`, `seg_apell`, `correo`, `rol`, `rol_codigo`.

Expone:
- `iniciarSesion(datos)` — crea la sesión tras login exitoso.
- `cerrarSesion()` — limpia sesión (logout bilateral: POST `/api/logout/` + storage).
- `actualizarSesion(parcial)` — actualiza campos (perfil tras editar datos).

Cualquier componente que consuma el contexto se re-renderiza automáticamente cuando la
sesión cambia.

### `contextos/RefrescoContexto.js` — Pub-sub para refrescos inmediatos

Permite que facturas y reportes pidan refresco del badge de notificaciones y contador de
pendientes sin esperar los 45 segundos del polling.

### `hooks/useRol.js` — RBAC en la UI

```javascript
const { rolCodigo, tieneRol } = useRol();
if (!tieneRol(['ADM', 'GGL'])) return null;  // no renderizar para otros roles
```

Permite render condicional por rol directamente en el componente, sin depender de CSS.

## Núcleo de ruteo: `App.jsx`

Árbol de rutas con:
- Rutas públicas: login, recuperación de contraseña (sin `RutaProtegida`).
- Rutas privadas: envueltas en `<RutaProtegida>` con rol requerido (opcional).
- **Code-splitting:** cada ruta lazy-loaded con `React.lazy()` + `<Suspense>`.
  - **Excepción:** `Layout`, `Header`, `Sidemenu`, login NO son lazy (camino crítico).
- `<RutaProtegida>` valida sesión y rol, lanza `<Navigate to="/login" />` si no aplica.

Chunks generados (verificado con `npm run build`):
- `index-XXX.js` — chunk de entrada.
- `XX.js` (módulos grandes) — facturas, reportes (tienen modales y lógica compleja).
- Otros chunks minificados.

## Modales — patrón establecido

Cada módulo grande (`facturas`, `reportes`) sigue el patrón:
- **Orquestador principal** (`Facturas.jsx`, `Reportes.jsx`) con estado `[modalAbierto, setModalAbierto]`.
- **Componentes separados** por modal (`ModalCargarFactura.jsx`, etc.), cada uno con su propia lógica.
- **Props bidireccionales:** orquestador pasa `abierto`/`onCerrar`/`onGuardar`; modal notifica cambios.

No hay un componente genérico de modal compartido (cada uno es vanilla React con `<div className="modal-overlay">`
+ manejo de escape/overlay-click propio).

Decidir con `show && <ModalX />` (no condicional en el JSX por rendimiento en módulos grandes).

## Decisiones de UI conservadas (no simplificar)

- **Reportes — rango mensual:** 4 `<select>` de día/mes (Desde/Hasta) porque **no hay año** (es plantilla repetida).
- **Reportes — hora de programación:** 3 `<select>` propios (hora 12h, minutos, AM/PM), no `<input type="time">`.
- **Reportes — checkbox "Generar también ahora":** generación personal + programación en una sola llamada.
- **Usuarios — alta en 2 pasos:** persona (POST), espera 2 s, usuario (POST). Deliberado.
- **Facturas — modal de pago:** asistente en 2 pasos (subir comprobante, capturar fecha/monto/cuenta), validación de monto exacto.
- **Proveedores — restricción de campos para GGL:** ocultos en UI (backend rechaza igual).
- **Facturas — multi-concepto:** tabla editable dentro del modal, agregar/eliminar filas.

## Componentes compartidos — ejemplos de uso

### Toast
```javascript
import { mostrarToast } from '@/componentes/Toast';
mostrarToast('Factura guardada', 'exito');  // tipos: exito, error, info
```

### Cargando
```javascript
import { mostrarCargando, ocultarCargando } from '@/componentes/Cargando';
mostrarCargando();
// ... llamada a la API
ocultarCargando();
```
Mantiene contador interno: 3 llamadas = 3 incrementos, 3 decrementos = overlay desaparece.

### Confirmacion
```javascript
import { mostrarConfirmacion } from '@/componentes/Confirmacion';
mostrarConfirmacion('¿Autorizar factura?', {
  aceptar: () => { /* enviar */ },
  cancelar: () => { /* cerrar */ }
});
```

## Sesión y autenticación

- `SesionContexto` proporciona `useSesion()` hook.
- Cada componente con llamadas a la API valida `response.status === 401` en el try-catch de `api.js`.
- Si 401, la sesión se limpia automáticamente y el usuario se redirige a login vía React Router.
- El logout bilateral (POST `/api/logout/` + storage) se ejecuta desde `Header.jsx`.

## Idioma

Todos los strings de UI, comentarios e identificadores en español. Mismo convención que el
backend.

## Verificación antes de reportar cambios

- `npm run build` sin errores (genera `dist/`).
- `npm run dev` levanta en `http://localhost:5173`.
- Los módulos con `React.lazy()` se cargan bajo demanda (inspeccionar Network en DevTools).
- No verificación end-to-end en navegador (se asume que será realizada por el usuario).
