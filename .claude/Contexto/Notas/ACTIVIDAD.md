# Actividad

Bitácora rodante que escribe el **documentador** y lee el **planeador** antes de explorar
código. Entrada más reciente arriba. Formato en `.claude/agents/documentador.md`.

## 2026-08-05 — Cierre sesión: merge de pagos, unificación de schedulers, helpers, auditoría

**Qué cambió:**

**1. Merge de `subequipo1-yadi` → `subequipo1` (commit `7f5f0cf`, rama origen borrada)**
- `BackEnd/facturas/`: pagos (asistente 2 pasos), `PagoFacturaView`, `PagoService.registrar_pago`, BD: tabla `comp_pago` con columnas `archivo` (BYTEA), `archivo_tipo` (VARCHAR).
- `BackEnd/facturas/services/`: `descargar_pdf_svc.py`, `descargar_comprobante_svc.py` (mismo patrón que `descargar_xml_svc.py`).
- `BackEnd/facturas/services/`: ingesta IMAP incompleta (`ingesta_correo_svc.py`, `xml_pendientes_svc.py`), `FacturaXmlPendiente` (tabla `factura_xml_pendiente`).
- `FrontEnd/Js/Alertas.js` nuevo: `mostrarToast()`, `mostrarConfirmacion()` (UI propia en vez de `alert()`/`confirm()`).
- `FrontEnd/Components/facturas/`: botón "Agregar en form" movido al interior del modal.
- **Decisión del usuario:** `BackEnd/facturas/tests.py` (suite 334 líneas) y patrón `.env`/`python-dotenv` en `settings.py` (solo para `GMAIL_INGESTA_*`, resto hardcodeado) — ambos anotados pero no tocados; `core/migrations/0001_initial.py` es squash único, historial intencional.

**2. Unificación de schedulers (backend)**
- `BackEnd/core/scheduler.py` nuevo: `obtener_scheduler()`, un solo `BackgroundScheduler` para todo el proceso.
- `BackEnd/reportes/scheduler.py`, `BackEnd/facturas/scheduler.py`: registran sus jobs en el scheduler compartido, no crean instancia propia.

**3. Frontend — refactor descargas**
- `FrontEnd/Components/facturas/Methods/facturas.js`: nueva `descargarArchivo(url, nombreArchivo, mensajeSinArchivo)`, centraliza fetch→404→blob→descarga. `descargarXml`, `descargarPdf`, `descargarComprobante`, `descargarXmlPendiente` son wrappers.
- `descartarXmlPendiente`: confirmación vía `mostrarConfirmacion()`, toasts vía `mostrarToast()`.

**4. Frontend — tipografía global**
- `FrontEnd/Css/StyleGeneral.css`, `body { font-family }`: stack de fuentes de sistema (sin dependencias externas).

**5. Backend — helpers compartidos**
- `BackEnd/core/utils/db.py` nuevo: `dictfetchall(cursor)`. Reemplazó 20 ocurrencias duplicadas de `columns = [...]; dict(zip(...))` en 16 archivos de `dashboard`, `facturas`, `proveedores`, `reportes`, `usuarios` (deliberadamente NO tocó 7 `fetchone()` que habrían cambiado tipo de retorno).
- `BackEnd/core/errors.py` nuevo: `class ServiceError(Exception)` con `.mensaje`/`.status`. 6 excepciones de apps heredan de ella (en vez de duplicar `__init__`).
- `BackEnd/core/utils/archivos.py` nuevo: `obtener_columna_binaria(tabla, columna, pk_columna, pk_valor)`, `respuesta_archivo(bytes_, content_type, filename)`. `descargar_xml_svc.py`, `descargar_pdf_svc.py` delegan; views delegan en `respuesta_archivo`.

**6. Backend — limpieza de código muerto**
- Eliminados: `core/serializers.py` (sin imports), `core/utils/mailer.py`, `core/utils/codigo_store.py` (importados en `usuarios/views/updates_login.py` pero nunca usados; flujo real usa `django.core.cache` + `django.core.mail` directo). Quitados 2 imports muertos de `updates_login.py`.
- `requirements.txt` quedó con `yagmail` sin uso (no se tocó; anotado para revisión futura).

**7. Corrección crítica de documentación**
- **`historial` YA NO está vacía** (era así en la entrada anterior pero cambió en commit previo `49c5afb`). Tiene BD Postgres separada (`invoxa_movimientos_db`, alias `'movimientos'` en `settings.py`), `views/services/` implementados (`KpiHistorialView`, `HistorialDetalleListView`, `HistorialMovimientoService`), endpoints en `api/urls.py`, y ya consumida por `facturas` (cada mutación registra movimiento vía `HistorialMovimientoService.registrar_movimiento`).

**SQL pendiente de aplicar a mano:** Ninguno. El único SQL (del merge de yadi) ya lo aplicó el usuario.

**Estado de módulos:**
- `historial`: **funcional** (listado + KPI, auditoría de movimientos, BD separada).
- `configuracion`: **vacía** (sigue igual).
- Todas las apps de `facturas`: ahora exponen descargas PDF/comprobante, pago 2-pasos, e ingesta IMAP (incompleta).

**Para el planeador:**
- **Patrón establecido:** helpers en `core/utils/` (db, archivos, errors) reutilizados por todas las apps; scheduler único en `core/scheduler.py`; excepciones heredan de `ServiceError` (simétrico al patrón de bases de datos con BD segunda en `movimientos`).
- **Decisiones preservadas:** `historial` usa conexión separada `'movimientos'` (explícito en `settings.py`), no tablas en `invoxa_db`; ingesta IMAP dejada incompleta (su propia lógica en `facturas`, no hay futura integración planeada, solo el stack inicial).
- **Backlog completo, NO ejecutado (requiere aprobación explícita):**
  - Riesgo medio, mayor valor: lógica de recuperación de contraseña (`usuarios/views/{querys_login,updates_login}.py`) vive en view en vez de service — único caso que contradice la regla "lógica en services/".
  - Bajo riesgo: clase base `ApiView` para centralizar `try/except → 500` (duplicado en ~25 vistas).
  - Bajo riesgo: renombrar `SpFacturasView`/`SpFacturasService` (por implementación, no dominio), dividir `update_facturas*.py` (mezcla autorizar/rechazar/pago).
  - Bajo riesgo: dividir `usuarios/services/{querys,updates}_login_svc.py` por responsabilidad real.
  - Bajo riesgo: extraer guard del autoreloader de `facturas/apps.py`/`reportes/apps.py` (ya parcialmente resuelto por scheduler unificado, pero guard del autoreloader sigue duplicado).

**Fuera de alcance / ya decidido:**
- No migrar auth a `contrib.auth` (autenticación propia es decisión arquitectónica).
- No tocar `.env` en `settings.py` más allá del stack de yadi (credenciales de desarrollo versionadas, no secretos).
- No agregar tests nuevos sin pedirlo (aunque se puedan).

## 2026-08-05 — Configuración inicial de agentes y contexto

**Qué cambió:** solo configuración (`.claude/` y `CLAUDE.md`); ningún archivo de `BackEnd/`
ni `FrontEnd/` fue tocado.

- `CLAUDE.md` (raíz) — recreado como índice; importa los 3 archivos de estructura vía `@`.
- `.claude/Contexto/Estructura-de-trabajo/` — el CLAUDE.md anterior se dividió en
  `1-reglas.md` (nuevo), `2-estructura-backend.md` y `3-estructura-frontend.md`.
- `.claude/agents/` — `planeador.md` (sonnet), `ejecutor.md` (opus), `documentador.md`
  (haiku).
- `.claude/skills/` — `frontend-design` y `accessibility` instaladas vía `npx autoskills`.

**SQL pendiente de aplicar a mano:** Ninguno.

**Estado del módulo:** sin cambios. `historial` y `configuracion` siguen siendo apps
registradas con `views/` y `services/` vacíos.

**Fuera de alcance / pendiente:**
- `notas.md` de la raíz no se revisó ni se sincronizó con la documentación nueva.

**Para el planeador:** el contenido de `2-estructura-backend.md` y `3-estructura-frontend.md`
refleja el estado del repo al commit `49c5afb` (último módulo: historial). Ya está todo en tu
contexto vía `CLAUDE.md`, así que no necesitas volver a leer esos archivos — solo esta
bitácora para lo que cambió después.
