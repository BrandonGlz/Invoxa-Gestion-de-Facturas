# Actividad

Bitácora rodante que escribe el **documentador** y lee el **planeador** antes de explorar código.
**Entrada más reciente arriba.** Fecha en formato `AAAA-MM-DD`. El histórico anterior
(2026-08-05 a 2026-09-15) está en el historial de git; esta bitácora arranca de cero como
línea base post-migración.

---

## 2026-09-16 — Migración completa a React + reestructura del backend (línea base)

**Qué cambió:**

Frontend y backend completamente reestructurados. El proyecto tiene dos stacks activos:

**Frontend:**
- `FrontEnd/` con Vite + React; 11 módulos implementados (login, dashboard, facturas,
  proveedores, usuarios, perfil, reportes, historial, configuración, notificaciones integradas
  en Header, páginas de error).
- React Router para navegación; lazy-loading de módulos grandes (facturas, reportes).
- `servicios/api.js` centraliza todas las llamadas HTTP con manejo uniforme de 401/403.
- `SesionContexto.jsx` maneja sesión de usuario y dispara actualizaciones en componentes que lo observan.
- `useRol()` hook centraliza acceso a `rol_codigo` para decisiones de visibilidad y permisos.
- **Dependencias:** React, React Router, Recharts, Vite (única excepción aprobada a "no npm").
- **Code-splitting:** chunk inicial 297 kB; módulos grandes lazy. Layout, Header, login no lazy.

**Backend:**
- `BackEnd/database/` reorganizada por tipo: `esquema/`, `procedimientos/`, `vistas/`,
  `semillas/`, `consultas/`. Índice en `README.md`.
- `database_movimientos/` (auditoría BD separada, puerto 5434) con mismo patrón.
- `BackEnd/core/errores/` unificado: `excepciones.py` (clase base `ServiceError`) +
  `respuestas.py` (manejo de 5xx con logging seguro). Imports: `from core.errores import ...`.
- `BackEnd/django_invoxa/` como paquete: `settings/base.py` + `settings/local.py`.
- **Fix IDOR:** `num_usuario` en reportes/proveedores se lee de sesión Django vía
  `core.permisos.num_usuario_de_sesion(request)`, se ignora si viene en body.
- **CORS:** agregados `http://localhost:5173` y `http://127.0.0.1:5173` (dev server Vite).
- `simulador/` documentado: herramientas de desarrollo para levantar ambas BDs, aplicar SQL,
  verificar esquema.

**Documentación actualizada:**
- `Frontend/3-estructura-frontend.md` — describe React, Vite, rutas, componentes, contexto de sesión.
- `Frontend/organizacion.md` — árbol canónico, reglas de organización React, funciones de trabajo.
- `Backend/2-estructura-backend.md` — actualizada (SQL reorganizada, referencias corregidas).

**Verificación realizada:**
- `python manage.py check` sin errores.
- `python manage.py test` → 34 tests OK.
- `npm run build` → `dist/` generado, sin warnings.
- `npm run dev` → servidor en `localhost:5173`.
- `curl http://localhost:8000/api/...` → 200/401 correctos.
- Postgres en puertos 5433 (`invoxa_db`) y 5434 (`invoxa_movimientos_db`), Docker arriba.

**SQL pendiente de aplicar a mano:** Ninguno (estructura existente, sin cambios de esquema).

**Detectado, no tocado:**
- `FrontEnd/src/componentes/PlaceholderModulo.jsx` — código muerto, ningún módulo lo importa.
- Imports a media altura en `BackEnd/reportes/views/*.py` y `BackEnd/proveedores/views/gestion_proveedores.py`.
- `ProveedorInsertView` no valida coherencia de `sucursal`.
- Accesibilidad por teclado en tabla de vista previa de reportes.
- README de `FrontEnd/` desactualizado (dice placeholders cuando ya están implementados).

**Para el planeador:**

**Verificado y operacional:**
- Backend reestructurado (SQL limpia, errores centralizados, IDOR cerrado).
- Frontend React completo (11 módulos, router + lazy-loading, context API para sesión).
- `manage.py check`, `npm run build`, tests Django (34/34) — todo en verde.
- Ambos stacks documentados para desarrollo futuro.

**NO verificado en navegador:** ningún flujo fue probado interactivamente contra backend
corriendo. Críticos para verificar (ver `PENDIENTES.md`):
1. Asistente de pago (2 pasos): subir comprobante, capturar monto/fecha/facturas.
2. Reportes (4 flujos): generar mensual, programar diario/semanal, sistema vs. personal.
3. Alta de usuarios (2 pasos): crear persona → crear usuario.

Backend rechaza con 401/403 si faltan permisos; verificación de integración visual está pendiente.

**Primera validación visual en navegador (2026-09-16):** hasta hoy nada del frontend React se
había abierto en un navegador. El usuario lo hizo y aparecieron dos bugs, ambos ya corregidos:

- **Layout colapsado (corregido).** `FrontEnd/src/estilos/global.css` tenía `body { display:
  flex }`, heredado de cuando `#header`/`#sidemenu`/`#content` eran hijos directos de
  `<body>` en el sistema anterior. En React, `<body>` tiene un único hijo (`#root`), que sin
  `flex: 1` colapsaba a su ancho de contenido: la tarjeta de login aparecía pegada a la
  izquierda con el resto de la pantalla en blanco. Se eliminó el `display: flex` (con
  comentario explicativo dejado en el CSS) en vez de compensarlo con `#root { flex: 1 }`,
  porque nada depende de él: `#header`/`#sidemenu` son `position: fixed` y `#content` ya trae
  su propio `margin`/`min-height`. Verificado: `global.css` ya no tiene `display: flex` en la
  regla `body`.
- **Título de módulo eliminado (corregido).** El header mostraba un `<h1 id="h-modulo">` con
  "Módulo de X" derivado de la ruta. Ese elemento **nunca existió en la interfaz anterior**:
  vivía solo en el JS/CSS del sistema viejo (`#h-modulo` tenía estilos y lógica pero ningún
  nodo en el HTML original), y al portar el header el ejecutor lo interpretó como elemento
  faltante y lo creó. Se eliminó de `FrontEnd/src/layout/Header.jsx` (junto con el
  `useLocation`/variable que lo alimentaba) y de `FrontEnd/src/layout/Header.css`. Verificado:
  no queda `h-modulo` ni `useLocation` de módulo en `Header.jsx`. **Pendiente relacionado:**
  `.header-title` sigue en `Header.css` sin ningún elemento que lo use — mismo patrón de
  código muerto, sin resucitar (ver banco de errores, entrada 013).

**Deuda técnica:** capturada en `PENDIENTES.md`. Sin bloqueantes de código.

**Errores cometidos:** el título de módulo inventado (ver arriba) generó la entrada 013 del
banco de errores ("Resucitar código muerto al migrar"). El layout colapsado no generó entrada
nueva — es una fuga de CSS heredado, no un patrón de razonamiento repetible como el anterior.

---
