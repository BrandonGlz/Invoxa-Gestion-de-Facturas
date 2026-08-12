# Actividad

Bitácora rodante que escribe el **documentador** y lee el **planeador** antes de explorar
código. Entrada más reciente arriba. Formato en `.claude/agents/documentador.md`.

## 2026-08-12 — Dashboard: etiquetas de valores permanentes en gráficas

**Qué cambió:**
- `FrontEnd/Components/dashboard/Methods/dashboard.js` — plugin de Chart.js custom
  `pluginEtiquetasDatos` que dibuja valores numéricos directamente en las gráficas de barras
  ("Facturas por mes") y pastel ("Estado de facturas"), sin necesidad de pasar el mouse.

**Implementación:**
- Constante `pluginEtiquetasDatos` (línea ~67): objeto plugin con hook `afterDatasetsDraw(chart)`
  que itera sobre elementos gráficos (`BarElement`, `ArcElement`) y dibuja valores con `ctx.fillText()`.
- Posición calculada con `elemento.tooltipPosition()` (método nativo Chart.js, funciona para ambos
  tipos de gráfica sin ramificar lógica).
- Filtro: valores en `0`/`null`/`undefined` no se etiquetan (evita ruido visual).
- Colores: blanco en pastel (fondo de color sólido), oscuro (`#2c3550`) en barras (fondo claro).
- Offset: `-4px` vertical en barras para colocar número arriba del gráfico.
- Registrado con `plugins: [pluginEtiquetasDatos]` a nivel raíz del config de `new Chart(...)`,
  tanto en `cargarGraficaBarras()` como en `cargarGraficaPastel()`.

**Verificación realizada:**
- Sintaxis validada con `node --check`.
- Usuario confirmó visualmente en navegador (Dashboard real): ambas gráficas muestran números sin
  hover, tooltip al pasar mouse sigue funcionando idéntico.
- Sin cambios en backend, sin SQL.

**SQL pendiente de aplicar a mano:** Ninguno.

**Detectado, no tocado:**
- `index.html` carga Chart.js desde CDN sin versión pineada (`cdn.jsdelivr.net/npm/chart.js`).
  Una mayor futura podría romper `chart.config.type` o `tooltipPosition()`. No modificado (fuera
  de alcance: pinear la versión toca `index.html`, decisión del proyecto).
- Datos dummy (fallback cuando API falla) con meses en cero no dibujan etiquetas por el filtro
  de ceros — comportamiento correcto, nota informal.

**Estado del módulo:** Dashboard = **operacional** (KPIs + gráficas con etiquetas permanentes,
sin cambios de backend).

**Para el planeador:**
- **Patrón de plugin:** Chart.js ya expone API de plugins (`chart.config.plugins`), así que no
  requiere librerías externas como `chartjs-plugin-datalabels`. Usar `afterDatasetsDraw` (hook
  post-renderizado) para agregar lógica visual es la forma estándar de extender Chart.js sin
  dependencias.
- **Reutilización:** si futuro dashboard agrega más gráficas (líneas, donuts, radares), el mismo
  plugin funciona — `tooltipPosition()` es genérico a todos los tipos de Chart.js v3+.
- **Tooltip coexistencia:** las etiquetas permanentes NO interfieren con el tooltip de hover —
  la configuración `options.plugins` sigue intacta, solo agregamos rendering visual sobre ella.

---

## 2026-08-11 — Cierre completo: implementación + verificación + documentación (2 tandas + 5 fases)

**Resumen ejecutivo:** sesión cerrada, todas las tandas y fases (Fase 5 final) completamente implementadas,
verificadas contra el código real y documentadas. SQL aplicado. Sin pendientes de código, sin SQL pendiente. 
5 de 6 hallazgos de backlog resueltos; 1 investigado (problema de DATOS, no código); 2 hallazgos nuevos 
identificados (bajo impacto, backlog futuro).

### Fase 5: Resolución final de backlog + investigación (5 fixes + 2 hallazgos nuevos)

**Estado:** 5 de los 6 puntos de backlog anterior resueltos con código, punto 6 investigado (problema de DATOS, no código), 2 hallazgos nuevos identificados (login, backlog bajo impacto).

**Implementación — 5 fixes resueltos con código (verificados contra BD/servidor real):**

1. **`BackEnd/notificaciones/services/notificaciones_svc.py`, `crear_notificacion`**: trunca `titulo` a 80 y `descripcion` a 200 caracteres **antes del INSERT** (coinciden con `VARCHAR(80)` y `VARCHAR(200)` de la BD). Evita que texto largo (ej. asunto de correo de ingesta IMAP) reviente el INSERT en silencio con excepciones no capturadas.

2. **Mismo archivo, atomicidad**: INSERT de `notificacion` + `notificacion_usuario` ahora envuelto en `transaction.atomic()`. Evita filas huérfanas si el segundo INSERT falla (guard defensivo contra corrupción de datos).

3. **`BackEnd/notificaciones/services/vencimientos_svc.py`**: notificación `VENCE` (facturas vencidas) ya no se duplica dentro del mismo día — se agregó cláusula `NOT EXISTS ... AND n.fecha::date = %s` a la query. Sigue siendo "recordatorio recurrente" (una vez por día real), pero cada reinicio del servidor de desarrollo hoy **no** genera una nueva notificación si ya existe una para hoy.

4. **`BackEnd/facturas/services/update_facturas_svc.py`**, `AutorizarService.autorizar_factura` y `RechazarService.rechazar_factura`: bloquean la transición si la factura ya está en estado `'PAG'` (lanzan `ServiceError` 400 con mensaje claro). Otras transiciones se permiten (ej. `REA→AUT`). Verificado con curl real contra servidor: autorizar/rechazar una factura pagada → 400 con mensaje correcto, estado de factura no cambia.

5. **`BackEnd/facturas/views/update_facturas.py`**, `AutorizarFacturaView`/`RechazarFacturaView`: capturan `ServiceError` explícitamente antes del `except Exception` genérico, mapean a 400 con `e.mensaje`. Mejora respuestas de error.

6. **`BackEnd/facturas/views/descargar_comprobante.py`**: fix de extensión de archivo vacía (`comprobante_2.` → `.bin` si `archivo_tipo` viene mal formado/vacío). Genera nombres descargables correctos.

**Investigación — punto 6 del backlog anterior ("comprobante de 0 bytes"):**
- Confirmado contra BD real: facturas 1 y 2 tienen comprobantes de 0 bytes en columna `archivo` de tabla `comp_pago`.
- **Causa raíz:** BD real de desarrollo se sembró **ANTES** de que se agregaran las columnas `archivo`/`archivo_tipo` al INSERT en `insert.sql` (2 de agosto). Esas 2 filas nacieron sin archivo y nunca se resembraron. `insert.sql` actual SÍ contiene contenido real (`decode('255044462d312e34','hex')`, 8 bytes de header PDF), pero la BD real no lo refleja — es desalineamiento de DATOS, no un bug de código.
- **Decisión:** No tocado. El usuario debe decidir si re-siembra los datos o sube comprobantes reales.

**Hallazgo nuevo (7mo), SÍ se corrigió con código:**
- **`BackEnd/facturas/services/descargar_comprobante_svc.py`**, `obtener_comprobante_factura`: ahora trata un `archivo` de 0 bytes (o NULL) igual que "no hay comprobante" (devuelve `None`). La view ya traduce eso a 404. Antes: 200 con cuerpo vacío. Verificado: `GET /api/facturas/2/descargar-comprobante/` ahora responde 404 con mensaje claro; facturas con comprobante real (1, 3, 5) siguen funcionando.
- **`BackEnd/facturas/services/update_facturas_svc.py`**, `PagoService.registrar_pago`: nueva validación `if not archivo_bytes: raise PagoError('El comprobante de pago no puede estar vacío.', 400)`. Evita que en futuro se registre un pago con archivo vacío (que es como nacieron comp_pago 1/2).

**Hallazgos nuevos (detectados durante la sesión, NO corregidos — backlog bajo impacto):**

1. **Contrato de login inconsistente**: `LoginView` (`usuarios/views/querys_login.py`) espera campos `nombre`/`contraseña` (con ñ y tilde), mientras el resto de la API usa convención `usuario`/`contrasena` (sin ñ ni tilde, ej. `UsuarioInsertView`, `PersonaInsertView`). No se tocó — cambiarlo rompería el frontend real (`login.js` ya manda esos campos exactos). Inconsistencia de nombres entre endpoints, bajo impacto funcional.

2. **`LoginView` devuelve 200 con lista vacía `[]` cuando las credenciales son inválidas**, en vez de 401 o 400. El frontend aparentemente detecta eso revisando si la lista viene vacía (antipatrón REST, pero funciona). No se tocó por no ser lo pedido.

**SQL:** sin cambios en esta ronda.

**Verificación realizada:**
- `python manage.py test` → 25/25 en verde en todo momento.
- 7 fixes probados contra servidor real + BD real (`invoxa_db`).
- Punto 6 (comprobante vacío) investigado: confirmado como problema de DATOS.

**Estado del módulo:** notificaciones = **operacional completo** (campana, vencimientos, historial de descargas, XSS corregido, hardening defensivo). Facturas (pagos, descargas) = **operacional** (bloqueo de transiciones inválidas, manejo de 404 correcto).

**Para el planeador:**
- Los 5 fixes de esta fase son defensivos/hardening — evitan casos edge (archivo vacío, estado inválido, text overflow). Patrón: validación temprana + respuestas HTTP apropiadas.
- El punto 6 (comprobante vacío) es un hallazgo de **alineamiento de datos**: el `.sql` es fuente de verdad, pero la BD real es más vieja. No hay código que arreglar, solo decisión del usuario.
- Los 2 hallazgos nuevos del login (contrato inconsistente, respuesta antipatrón) quedan como backlog explícito — bajo impacto, no bloquean flujos reales.

---

### Fase 4a — Diagnóstico: por qué "autorizar factura" no generó notificación

**Investigación realizada:**
- La cadena `AUT` → notificación **NO tenía bug** — insertando y consultando contra la BD real,
  el flujo funciona. `crear_notificacion` se llama correctamente en `update_facturas.py`, los
  inserts van a `NOTIFICACION`/`NOTIFICACION_USUARIO`, y `GET /api/notificaciones/` devuelve
  registros reales.
- **Bug real encontrado y arreglado:** `BackEnd/notificaciones/scheduler.py`, el job
  `notificaciones_vencimiento` se registraba con `scheduler.add_job(_tick, 'interval', hours=24, ...)`
  **sin `next_run_time`**. En APScheduler, jobs `'interval'` NO corren al registrarse: esperan
  un intervalo completo (24h) antes de la primera ejecución. Como `python manage.py runserver`
  reinicia constantemente en desarrollo (autoreloader), ese job nunca llegaba a ejecutarse.
  **Fix:** se agregó `next_run_time=datetime.now()` a `add_job`, para que corra al arrancar
  el proceso.
- **Efecto secundario documentado (interacción de dos decisiones válidas, no un bug):** con el
  fix, cada reinicio del servidor de desarrollo dispara el job de vencimientos, y como las
  facturas vencidas se re-notifican en cada corrida (regla de producto ya tomada), en desarrollo
  esto genera una notificación `VENCE` nueva por cada reload del autoreloader. En producción
  (proceso estable, sin reinicios frecuentes) no se repite con esa frecuencia. Detectado e
  informado al usuario; no pidió cambios.
- **Verificado end-to-end:** `GET /api/notificaciones/` respondió 200 con notificaciones reales
  (los primeros intentos dieron 500 porque el SQL aún no se había aplicado completamente; tras
  aplicar las tablas, funciona).

### Fase 4b — Feature nueva: descargas generan notificación persistente en la campana

**Decisión del usuario:** antes solo generaban toast pasajero, ahora también quedan registradas
en la campana (historial persistente de descargas). Se agregó nuevo tipo `DESCARGA`:

**Implementación (5 puntos de enganche):**
- `BackEnd/facturas/views/descargar_xml_factura.py` (`DescargaXmlFacturaView`) — llama
  `crear_notificacion('DESCARGA', 'Descarga de XML', ...)`.
- `BackEnd/facturas/views/descargar_pdf_factura.py` (`DescargaPdfFacturaView`).
- `BackEnd/facturas/views/descargar_comprobante.py` (`DescargaComprobanteFacturaView`).
- `BackEnd/facturas/views/xml_pendientes.py` (`DescargaXmlPendienteView`, `modulo='pendientes'`).
- `BackEnd/reportes/views/descargar_reporte.py` (`DescargaReporteView`, `modulo='reportes'`).

**Frontend:**
- `FrontEnd/Components/header/Methods/header.js` — ícono `DESCARGA` agregado a
  `ICONOS_NOTIFICACION` (ícono de descarga).

**Verificación end-to-end:**
- 3 descargas reales por API generaron sus notificaciones correctas en `NOTIFICACION_USUARIO`.
- 3 caminos 404 probados (URL inexistente, sin archivo) → **NO** generaron notificación (comportamiento
  correcto).
- Colateral: descargas reales desde el navegador (fetch en vivo) también generaron sus
  notificaciones, confirmando que la ruta real de UI funciona sin desajustes.

### Hallazgos detectados hoy, NO corregidos (backlog explícito)

1. **Comprobante vacío:** factura num 2 descarga comprobante con 0 bytes — probable dato de
   semilla incompleto en `insert.sql`, no un bug de código.

2. **Nombre de descarga sin extensión:** `DescargaComprobanteFacturaView` calcula extensión con
   `archivo_tipo.split('/')[-1]`, que genera nombres tipo `comprobante_2.` (sin extensión) si
   `archivo_tipo` viene vacío de la BD.

3. **`crear_notificacion` no es atómica:** Django en `autocommit` — si el `INSERT` en
   `NOTIFICACION_USUARIO` falla después de insertar en `NOTIFICACION`, queda una fila huérfana.
   Sugerencia futura: envolver en `transaction.atomic()` anidado (savepoint). Riesgo bajo hoy
   (ningún flujo actual usa transacciones explícitas), pero podría quebrar si futuro código adopta
   `atomic()`. Usuario informado, decidió NO aplicar por ahora.

4. **Validación de estado incompleta:** `AutorizarService.autorizar_factura` no valida el estado
   de origen antes de actualizar — una factura ya `'PAG'` podría volver a `'AUT'`. Detectado durante
   diagnóstico, fuera del alcance pedido.

5. **Campos SQL estrechos:** `NOTIFICACION.titulo VARCHAR(80)` y `descripcion VARCHAR(200)` son
   insuficientes para texto proveniente de correos largos (asunto + cuerpo) — riesgo de truncamiento
   silencioso vía `except` en `crear_notificacion`. No corregido.

6. **Duplicación de VENCE en desarrollo:** con el fix de `next_run_time`, cada reinicio del servidor
   dispara notificaciones de vencimiento nuevas (si hay facturas vencidas). Comportamiento correcto
   en producción; en desarrollo es ruido, no un error.

### Resumen de Fase 4

**SQL:** sin SQL nuevo en esta fase. Todo lo de tablas/índices ya estaba aplicado desde fase 2.

**Código:** 1 fix real (scheduler `next_run_time`), 1 feature (5 views de descarga + tipo
`DESCARGA` en notificaciones), todo verificado end-to-end contra la BD real.

**Estado del módulo:** notificaciones = **operacional completo** (campana, notificaciones
internas, scheduler de vencimientos, historial de descargas, sin SQL pendiente).

---

## 2026-08-11 — Verificación docs vs código + sincronización de pendientes

**Qué se hizo:**
- Verificación puntual (grep/lectura) de los archivos de las tandas 1-2 y fases 2-3 contra
  el código real: `Cargando.js`/`Descargas.js` (try/catch + `appendChild` antes de
  `.click()`), 0 `alert(` reales (solo comentarios en `Alertas.js`), `textContent` en
  panel de notificaciones (XSS mitigado), `white-space: pre-line` en
  `.invoxa-toast-mensaje` (`StyleGeneral.css:815-821`), `cache-busting v=2` en
  `index.html:7`, `MOD` en `TITULOS_POR_TIPO` de `movimientos_svc.py`, tablas
  `NOTIFICACION`/`NOTIFICACION_USUARIO` + `idx_notif_usuario_leida` en `create.sql`
  (líneas 203-225). **Todo coincide con lo documentado.**
- `PENDIENTES-2026-08-11.md` reescrito: corregida la instrucción SQL (antes sugería correr
  `create.sql` completo, que inicia con `DROP DATABASE` — sustituido por "extraer solo
  líneas 203-225"), cache-busting `v=1` → `v=2`, y quitado lo ya confirmado (bug de
  descarga resuelto).

**Pendientes reales (todo del lado del usuario, sin cambios respecto a lo anotado):**
1. Aplicar a mano a la BD real las líneas 203-225 de `create.sql` (tablas
   `NOTIFICACION`/`NOTIFICACION_USUARIO` + índice) — **bloqueante** para la campana.
2. Verificar si las columnas `num_usuario`/`justificacion` de `COMP_PAGO`
   (`create.sql:42-43,76`) ya están aplicadas a la BD real (sesión anterior, sin confirmar).
3. Probar flujos reales tras el SQL: autorizar/rechazar/pagar, ingesta de correo,
   reportes programados → confirmar notificaciones.
4. Decidir la deuda técnica de `crear_notificacion` con `transaction.atomic()`
   (savepoint anidado, opcional, bajo riesgo).

**Para el planeador:** no hay código pendiente por hacer; el siguiente trabajo es
acciones manuales del usuario (SQL + pruebas). Si el usuario reporta que la campana
falla con `relation "notificacion" does not exist`, es el SQL de la sección 2 de
`PENDIENTES-2026-08-11.md`, no un bug de código.

---

## 2026-08-11 — CORRECCIÓN: instrucción SQL incorrecta corregida

Durante la sesión (tandas y fases de la entrada principal de hoy), se sugirió repetidamente
en `ACTIVIDAD.md` aplicar SQL nuevo vía `docker exec -i invoxa_postgres psql ... <
BackEnd/database/create.sql` — **INCORRECTO Y RIESGOSO.**

`create.sql` empieza con `DROP DATABASE IF EXISTS invoxa; CREATE DATABASE invoxa;` — es un
script de **inicialización desde cero**, no para agregar SQL incremental a BD existente con
datos. Correr el archivo completo contra `invoxa_db` existente causaría cascada de errores
"relation already exists" y podría abortar antes de crear las tablas nuevas del final.

**Corrección aplicada:**
- Reemplazadas todas las menciones en "SQL pendiente" de tanda 2 y fase 2 (líneas ~117-144 y
  ~220-230) para especificar: extraer SOLO las líneas 203-225 de `create.sql` (bloques
  `CREATE TABLE NOTIFICACION`, `NOTIFICACION_USUARIO`, `CREATE INDEX idx_notif_usuario_leida`)
  y pasarlas a psql; **nunca** el archivo completo.
- Agregada aclaración en `2-estructura-backend.md` (sección "Base de datos") sobre este
  riesgo, para evitar repetición en futuras sesiones.

**Contexto del descubrimiento:** el usuario reportó `relation "notificacion" does not exist`
tras varias tandas de implementación, indicando que las tablas no se había aplicado a la BD.
El planeador revisó `create.sql`, descubrió el `DROP DATABASE` y el misalineamiento de nombre
de BD, y pidió esta corrección de documentación.

---

## 2026-08-11 — UI/UX + Sistema de notificaciones internas (dos tandas)

### Tanda 1: Refactores de UI/UX y consolidación de helpers

**Qué cambió:**

**1. Frontend — helpers globales nuevos**
- `FrontEnd/Js/Cargando.js` nuevo: overlay de carga global con `mostrarCargando()`/`ocultarCargando()`,
  contador interno para llamadas concurrentes (mismo patrón de inyección en DOM que `Alertas.js`).
- `FrontEnd/Js/Descargas.js` nuevo: `descargarArchivo(url, nombreArchivo, mensajeSinArchivo)`,
  fetch→blob centralizado, maneja 404 con `mostrarToast`, muestra overlay de carga mientras descarga.
  Reutilizado por `facturas`, `reportes` (elimina duplicación de fetch→blob).

**2. Frontend — cambios en componentes**
- `FrontEnd/Components/dashboard/Methods/dashboard.js` — `kpi-pendientes` ahora consulta
  `GET /api/facturas/xml-pendientes/` en lugar de `facturas_pendientes` de `VW_Dashboard_KPI`,
  sincroniza con el badge del submenú de sidemenu (nueva función `cargarKpiPendientes()`).
- `FrontEnd/Components/facturas/Methods/facturas.js` — se elimina función local `descargarArchivo`,
  ahora importa de `Js/Descargas.js`; 3 strings de módulo pendientes cambiaron ("XML" → "factura(s)"):
  vacío tabla, confirmación descarte, toast éxito. Sin cambios en ids/funciones.
- `FrontEnd/Components/reportes/Methods/reportes.js` — `descargarReporte()` reutiliza
  `descargarArchivo` de `Js/Descargas.js` (elimina `alert()` nativo con `'¿Hay error?'`).
- `FrontEnd/Components/historial/historial.html` + `Methods/historial.js` — tipo de movimiento
  `MOD` ("Modificación de factura") agregado a `ICONOS_TIPO` (ícono lápiz) y `<select>` filtro.
  **Infraestructura solamente:** hoy no existe flujo de edición que dispare este tipo.
  
**3. Backend — cambios menores en servicios**
- `BackEnd/historial/services/movimientos_svc.py` — `TITULOS_POR_TIPO` incluye `'MOD': 'Modificación de factura'`.
- `BackEnd/facturas/services/ingesta_correo_svc.py` — `_procesar_correo` ahora registra movimiento
  de historial (`HistorialMovimientoService.registrar_movimiento('REC', ...)`) tras cada ingesta
  exitosa, propietario "Sistema" (sin `num_usuario`). Antes: ningún rastro en historial.

**4. Frontend — CSS mejorados**
- `FrontEnd/Css/StyleGeneral.css` — `.invoxa-modal-cerrar` rediseñado (botón circular 36px con
  fondo/borde, antes "×" gris sin fondo); `.invoxa-btn-secondary` más contraste (texto `#2c3550`);
  bloques CSS nuevos para toasts (`.invoxa-toast-*`), confirmación (`.invoxa-confirm-*`), overlay
  cargando (`.invoxa-cargando-*`) — antes `Alertas.js` usaba esas clases sin CSS en ningún archivo
  (gap cerrado).
- `FrontEnd/Components/facturas/Styles/facturas.css` — `.invoxa-det-regresar` pasó de texto gris
  a botón secundario con fondo/borde.

**SQL pendiente de aplicar a mano:** Ninguno en esta tanda.

**Detectado y NO tocado:**
- `alert()` nativos siguen en `facturas.js` (ej. línea ~262, autorizar) aunque importa `mostrarToast`.
- `dashboard.js` e `historial.js` sin manejo de 401 → redirect (inconsistencia ya documentada).
- `usuarios/views/querys_login.py` usa `contraseña` con ñ (inconsistencia preexistente vs. resto `contrasena`).
- 4 tests preexistentes en `facturas/tests.py` siguen fallando (fuera de alcance).

**Para el planeador:**
- **Patrón de helpers:** `Cargando.js` y `Descargas.js` siguen el modelo de `Alertas.js`
  (inyección dinámica en DOM, estado global mantenido por módulo). Reutilizar en futuros
  flujos de descarga/carga.
- **Tipo MOD en historial:** es solo infraestructura — cuando exista flujo de edición de
  facturas (futura feature), se llamará a `registrar_movimiento('MOD', ...)`.
- **KPI Pendientes:** ahora consulta lo mismo que el badge del submenú (fuente única de verdad),
  evita divergencia visual.

---

### Tanda 2: Sistema de notificaciones internas (campana, scheduler, alertas de vencimiento)

**Qué cambió:**

**1. Backend — app nueva `notificaciones`**
- `BackEnd/notificaciones/` nuevo: app Django con patrón views→services→SQL, sin `models.py`/migraciones.
- `BackEnd/notificaciones/apps.py` — `NotificacionesConfig`, arranca scheduler en `ready()`.
- `BackEnd/notificaciones/scheduler.py` — job `notificaciones_vencimiento` registrado en scheduler
  compartido (`core/scheduler.py`), corre cada 24 horas.
- `BackEnd/notificaciones/services/notificaciones_svc.py`:
  - `crear_notificacion(tipo, titulo, descripcion, modulo, referencia_num=None, roles=None, num_usuario=None)`
    — resuelve destinatarios por rol/usuario, nunca lanza (atrapa excepciones internas).
  - `obtener_notificaciones(num_usuario)` — últimas 50 + conteo no leídas.
  - `marcar_leidas(num_usuario, num_notificacion=None)` — marca una o todas como leídas.
- `BackEnd/notificaciones/services/vencimientos_svc.py`:
  - `generar_notificaciones_vencimiento(hoy, umbral_dias=7)` — consulta `FACTURA.limite_pago`
    directamente (NO usa estado `'VEN'` porque hoy no se asigna ese estado en código; hallazgo
    documentado). Próximas a vencer (ventana 7 días): notifican UNA VEZ. Vencidas: notifican en
    cada corrida mientras sigan sin pagar/rechazar. Destinatarios: ADM, CPP.
- `BackEnd/notificaciones/views/notificaciones.py` — `NotificacionesListView` (GET, lee `num_usuario`
  de sesión, NO del body/URL), `MarcarLeidasNotificacionesView` (PATCH).
- `BackEnd/notificaciones/{services,views}/__init__.py` — reexportan todo.

**2. Registro en Django**
- `BackEnd/django_invoxa/settings.py` — `'notificaciones'` agregado a `INSTALLED_APPS`.
- `BackEnd/api/urls.py` — rutas:
  - `GET /api/notificaciones/` (`NotificacionesListView`)
  - `PATCH /api/notificaciones/leidas/` (`MarcarLeidasNotificacionesView`)

**3. Puntos de enganche (6 eventos generan notificaciones)**
- `BackEnd/facturas/services/ingesta_correo_svc.py` — tipos `XML_PEN` (XML nuevo pendiente,
  roles ADM/GGL) y `FACT_AUTO` (factura registrada automáticamente, roles ADM/GGL).
- `BackEnd/facturas/views/update_facturas.py` — tipos `AUT`/`REA` (roles ADM/CPP) y `PAG`
  (roles ADM/GGL/GDA), junto a llamadas existentes a `HistorialMovimientoService`.
- `BackEnd/reportes/services/programar_reporte_svc.py` — tipo `REPORTE` tras ejecución de
  programación diaria/semanal: personal → solo usuario dueño; sistema → roles ADM/GDA.
  (Reportes de generación INMEDIATA no notifican — usuario ve resultado en pantalla.)

**4. Frontend — campana del header**
- `FrontEnd/Components/header/header.html` — botón campana envuelto en `.notificaciones-container`
  con badge de contador y panel desplegable `#dropdown-notificaciones` (estructura análoga a
  `.dropdown-perfil`).
- `FrontEnd/Components/header/Styles/header.css` — estilos del panel y badge; panel abre hacia
  IZQUIERDA (`right: 0`).
- `FrontEnd/Components/header/Methods/header.js`:
  - Polling cada 45 segundos (`GET /api/notificaciones/`), siempre activo (decisión de producto).
  - Pinta badge + lista de notificaciones.
  - `mostrarToast` solo para tipos críticos (`XML_PEN`, `VENCE`) nuevos desde último poll.
  - Marca TODAS como leídas al abrir panel ("leído al ver", patrón WhatsApp).
  - Clic en notificación: la marca leída + navega al módulo relacionado (nuevo helper `navegarAModulo()`).

**SQL aplicado a mano — ya sincronizado con BD real:**
- `BackEnd/database/create.sql`: tablas `NOTIFICACION` y `NOTIFICACION_USUARIO` (líneas ~203-225),
  **ya aplicadas a BD real** (`invoxa_db`). Usuario aplicó manualmente: las tablas existen, `/api/notificaciones/`
  funciona. **Lección aprendida documentada:** nunca correr `create.sql` completo (tiene `DROP DATABASE`
  al inicio); siempre extraer solo el bloque de `CREATE TABLE`/`CREATE INDEX` nuevo e inyectarlo vía psql.

**Detectado y NO tocado:**
- **Riesgo XSS sin resolver:** panel pinta `descripcion` con `innerHTML` sin escapar en `header.js`.
  Nombres de proveedor y asuntos de correo vienen de fuera — malicioso puede inyectar HTML/JS.
  Recomendado: usar `textContent` o `escaparHtml()` (existe en `facturas.js` como referencia).
- `marcar_leidas` propaga excepciones (500 si falla), a diferencia de `crear_notificacion`
  (degrada silenciosamente). Intencional pero inconsistente.
- Sin índice `NOTIFICACION_USUARIO(usuario, leida)` — irrelevante hoy, pero futuro table scan.

**Para el planeador:**
- **Arquitectura de notificaciones:** centralizada en app nueva, scheduler cada 24h para
  vencimientos, polling cada 45s en frontend. Tipos extensibles (`tipo` + `titulo` + `descripcion`);
  destinatarios por rol (lista o usuario específico). Patrón: `crear_notificacion` atrapa sus
  excepciones (nunca deja de ejecutar una mutación solo porque falló la notificación).
- **Vencimientos:** decide ventana + destinatarios en el backend (no en SQL ni en scheduler);
  consulta `limite_pago` de `FACTURA` directamente (NO usa estado `'VEN'` porque hoy no se usa).
- **Polling frontend:** 45s es balance entre reactividad y carga. Siempre activo (sin pause en
  segundo plano) a pedido explícito del usuario.
- **Extensión futura:** al agregar nuevos tipos de evento (ej. recepción de pago, factura
  duplicada), instanciar `crear_notificacion` en el punto de enganche, pasar `roles` de
  destinatarios.

**SQL sincronizado:** Tablas `NOTIFICACION`, `NOTIFICACION_USUARIO` + índice ya aplicadas a BD real (`invoxa_db`).
Usuario confirmó aplicación manual. `/api/notificaciones/` operacional.

---

### Fase 2: Fix real del bug de descarga + limpieza de alert() + hardening de notificaciones

**Qué cambió:**

**1. Bug de descarga de archivos — causas raíz y fixes**
- **`FrontEnd/Js/Descargas.js`** — `mostrarCargando()` estaba FUERA del `try`; si esa función
  fallaba (DOM inesperado), la excepción nunca llegaba al `catch`/`finally`, dejando el overlay
  atascado visible y sin descarga ni toast de error. **Fix:** trasladado `mostrarCargando()` dentro
  del `try`. Además, el `<a download>` ahora se adjunta al DOM antes de `.click()` 
  (`document.body.appendChild(enlace); enlace.click(); enlace.remove();`) — bug cross-navegador:
  un `<a download>` no adjunto al documento no siempre dispara la descarga.
- **`FrontEnd/Js/Cargando.js`** — `mostrarCargando()` y `ocultarCargando()` envueltas en
  try/catch propio, para que un DOM inesperado nunca deje `contadorCargando` desincronizado
  (fallback defensivo).
- **`FrontEnd/Css/StyleGeneral.css`** (~línea 866, `.invoxa-cargando-overlay`) — cambió toggle de
  `display:none/flex` a `visibility/opacity/pointer-events` (siempre `display:flex`, invisible
  cuando NO está clase `.invoxa-cargando-visible`), con `top/right/bottom/left:0` + 
  `width/height:100%` explícitos en vez de solo `inset:0`. Mejora renderizado en navegadores
  con issues de reflow.
- **`FrontEnd/index.html`** línea 7 — cache-busting `Css/StyleGeneral.css?v=2`.
- **Confirmado por el usuario con captura posterior:** bug ya no se reproduce (layout completo,
  sin franja blanca).

**2. Migración de 36 `alert()` nativos a `mostrarToast()`**
- Usuario reportó: confundía `alert()` nativos ("diálogos de localhost") con la campana de
  notificaciones. Resultado: **36 `alert()` migrados:**
  - `FrontEnd/Components/perfil/Methods/perfil.js` (7 `alert()`)
  - `FrontEnd/Components/reportes/Methods/reportes.js` (9 `alert()`)
  - `FrontEnd/Components/proveedores/Methods/proveedores.js` (7 `alert()`)
  - `FrontEnd/Components/usuarios/Methods/usuarios.js` (6 `alert()`)
  - `FrontEnd/Components/facturas/Methods/facturas.js` (6 `alert()`)
  - Los primeros 4 componentes no importaban `Js/Alertas.js`, se agregó el import.
  - **Verificado con grep:** 0 `alert(` reales restantes en todo el frontend (solo 2 menciones
    en comentarios dentro de `Alertas.js`).

**3. Inconsistencia de 401 sin manejar — resuelta**
- **`FrontEnd/Components/dashboard/Methods/dashboard.js`** y
  **`FrontEnd/Components/historial/Methods/historial.js`** — agregado el patrón de validar
  `response.status === 401` que ya existía en los otros 6 componentes principales. Ahora los
  8 componentes que llaman a la API manejan uniformemente 401 (limpian `sessionStorage.invoxa_session`
  + redirigen a login).

**4. Hardening de notificaciones — XSS corregido + índice + logging mejorado**
- **`FrontEnd/Components/header/Methods/header.js`**, `pintarListaNotificaciones()` reescrita
  con `document.createElement()` + `textContent` para `titulo`/`descripcion`/`hora` (datos
  externos: nombre de proveedor, asunto de correo) en vez de template string con `innerHTML`.
  El ícono SVG sigue usando `innerHTML` porque viene de constante local fija (`ICONOS_NOTIFICACION`),
  no de datos externos. **XSS mitigado.**
- **`BackEnd/database/create.sql`** — índice nuevo agregado (línea 225):
  `CREATE INDEX idx_notif_usuario_leida ON NOTIFICACION_USUARIO(usuario, leida);`
  Mejora performance de queries al marcar leídas en masa. **SQL ya aplicado a mano a BD real.**
- **`BackEnd/notificaciones/services/notificaciones_svc.py`**, `marcar_leidas()`** — envuelta en
  try/except con log (patrón idéntico a `crear_notificacion`), así que un fallo de BD no
  devuelve 500 al cliente. Consistente y robusto.
- **`FrontEnd/Components/header/Styles/header.css`** — `.notificaciones-link:hover` pasó de
  `text-decoration: underline` a fondo pintado (`#f4f7fb` + `border-radius`), igual que
  `.dropdown-item:hover` del menú de perfil (visual coherente).

**5. Tests arreglados**
- **`BackEnd/facturas/tests.py`**, clase `ProcesarBandejaEntradaTests` (4 tests que fallaban
  desde antes) — ajustados los mocks/fixtures para que también cubran `parse_cfdi` (antes solo
  mockeaban `registrar_factura_xml`, y el XML de prueba reventaba antes de llegar a lógica real).
  `python manage.py test` completo → 25/25 en verde.

**6. Investigación: campo `contraseña` con ñ — NO tocado (decisión deliberada)**
- **`BackEnd/usuarios/views/querys_login.py`** usa `contraseña` con ñ (nombre de columna real
  en Postgres, vive en `BackEnd/database/create.sql`).
- Investigación: el nombre está usado consistentemente en 6+ archivos SQL/Python y en el login
  del frontend. **Decisión:** NO renombrarlo (habría quebrado login o requerido DDL contra BD).
  **Aclaración importante para futura documentación:** no es un typo, es el nombre real de la
  columna. El resto del código usa `contrasena` sin ñ; esta inconsistencia es histórica/deliberada.

**SQL aplicado a mano — esta sesión:**
- Tablas `NOTIFICACION` y `NOTIFICACION_USUARIO` + índice `idx_notif_usuario_leida` (tanda 2 y fase 2).
- **Ya sincronizadas con BD real de desarrollo** (`invoxa_db`). Usuario aplicó manualmente en sesión anterior.
- Confirmación: `/api/notificaciones/` operacional, campana muestra notificaciones, persistencia funciona.
- **Lección aprendida preservada:** nunca correr `create.sql` completo (contiene `DROP DATABASE`
  al inicio — es script de inicialización desde cero). Siempre extraer y aplicar solo el bloque
  SQL nuevo (`CREATE TABLE`/`CREATE INDEX`).

**Detectado (preexistente, sin aplicar en esta sesión):**
- Nuevas columnas en `COMP_PAGO`: `num_usuario INT NULL`, `justificacion TEXT NULL` + FK a `USUARIO`.
  Estas fueron agregadas en una sesión anterior (probablemente en el merge de yadira o trabajo de
  múltiples conceptos) y siguen en el working tree sin commitear. No son parte de esta sesión.

**Detectado y NO tocado:**
- Deuda técnica: `marcar_leidas` dentro de `transaction.atomic()` puede envenenar la transacción
  si el INSERT falla (comportamiento normal de Postgres, pero frágil si el futuro código muta
  estados dentro de transacciones). Tests de Django usan `transaction.atomic()` automático, por
  eso se destapó. **Riesgo:**  bajo hoy (ningún flujo actual usa `atomic()`), pero podría ser
  problema si `PagoService` o similar adoptan transacciones. **Fix sugerido (NO aplicado):**
  envolver INSERT de notificación en savepoint anidado. Decisión de user.

**Para el planeador:**
- **Pattern bug fix:** el overlay de carga tiene varios puntos de fallos potenciales que podrían
  dejarla "pegada" — todas las interacciones con DOM ahora envueltas en try/catch. Reutilizar
  este patrón en futuros helpers.
- **Migración alert() → toast:** uniformó UX completamente. `alert()` y `confirm()` nativos
  han desaparecido del código producción.
- **XSS en notificaciones:** patrón: cualquier dato que venga del usuario/BD (nombres,
  asuntos, descripciones) debe usar `textContent`, no `innerHTML`. Íconos/plantillas fijas
  (constantes locales) pueden usar `innerHTML`. Aplicar a nuevas features.
- **Índice DB:** tabla `NOTIFICACION_USUARIO` necesita índice `(usuario, leida)` para marcar
  leídas en masa (hoy 50 notificaciones × 1 usuario, pero scale-y mejora performance).

---

### Fase 3: Toasts multilínea

**Qué cambió:**

**`FrontEnd/Css/StyleGeneral.css`**, regla `.invoxa-toast-mensaje` (línea ~815) — agregado
`white-space: pre-line;` para que los saltos de línea `\n` en mensajes migrados desde `alert()`
(ej. advertencias multi-línea de CFDI en `facturas.js` tipo "Proveedor no registrado.\nRFC no
coincide.") se rendericen como saltos de línea reales en vez de colapsar en un renglón.
Ej. texto `"Línea 1\nLínea 2"` ahora se ve:
```
Línea 1
Línea 2
```

**Confirmación de funcionamiento:** toasts de "Descarte de XML" que tienen 2-3 líneas ahora
se ven correctamente formateados.

**No se hizo `git commit`**: todo sigue en working tree sin versionar.

## 2026-08-09 — RBAC: implementación completa backend + frontend, verificado en vivo

**Qué cambió:**

**1. Backend: control de acceso real (core/permisos.py)**
- `BackEnd/core/permisos.py` nuevo: `SesionRequerida` (excepción 401), `TieneRolPermitido`
  (permission class de DRF), `RolRequeridoMixin` (para `APIView`). Patrón: `roles_permitidos`
  por vista, validación antes de ejecutar.
- `usuarios/services/querys_login_svc.py` + `usuarios/views/querys_login.py`: login ahora crea
  sesión real (`request.session['num']`, `['rol_codigo']`, `['usuario']`). `LoginService`
  trae `rol_codigo` de `ROL.codigo`.
- `LogoutView` nuevo (`POST /api/logout/`), hace `request.session.flush()`.
- `django_invoxa/settings.py`: `CORS_ALLOW_CREDENTIALS = True` (permite cookie en requests).
- 25 vistas llevan `RolRequeridoMixin`: protección granular (25 filas en tabla endpoint→rol en
  `2-estructura-backend.md`). 4 vistas de login/recuperar/logout siguen públicas.
- `proveedores/services/gestion_proveedores_svc.py`: `actualizar_proveedor(rol)` ignora
  nombre/RFC/estado/sucursal para GGL, permite solo contactos (restricción de campos a nivel
  service).

**2. Frontend: sesión real + logout bilateral + ocultamiento por rol**
- Todos los `fetch` a API (6 componentes: facturas, proveedores, usuarios, reportes, perfil,
  configuracion; más dashboard, historial) incluyen `credentials: 'include'`.
- Manejo de 401: los 6 principales limpian `sessionStorage.invoxa_session` y redirigen a login
  si reciben 401.
- `header.js`: `POST /api/logout/` real antes de limpiar sesión y navegar.
- Ocultamiento de UI por `rol_codigo`:
  - `header.js`: configuración (engrane) oculta para no-ADM.
  - `sidemenu.js`: usuarios oculto para no-ADM; proveedores + historial + Pendientes ocultos para
    CPP.
  - `facturas.js`: botones de acción por rol (Autorizar, Pagar, etc.) + agregar oculto para CPP.
  - `proveedores.js`: agregar oculto para no-ADM; campos deshabilitados para GGL en edición.
  - `reportes.js`: config sistema oculta para no-(ADM/GDA).
- Fix CSS: agregadas reglas explícitas `[hidden] { display:none }` en StyleGeneral.css,
  sidemenu.css, header.css (sobrescribe `.display:flex` etc., resuelve issue donde `hidden=true`
  visualmente no ocultaba nada). Fix secundario: `.invoxa-badge-contador[hidden]` en sidemenu
  (badge de "Pendientes" que mostraba "0" en vez de desaparecer).

**SQL pendiente de aplicar a mano:** Ninguno. No hubo cambios en `database/*.sql`.

**Estado del módulo:** RBAC **operacional**. Todos los 4 roles (ADM, GGL, GDA, CPP) funcionan:
acceso real a backend bloqueado por rol, 401 para falta de sesión, 403 para rol insuficiente,
ocultamiento de UI en frontend.

**Verificación realizada (smoke test en vivo, 4 roles):**
- Probado con curl + cookie jar contra servidor real + BD real:
  - Sin sesión: 401 en endpoints protegidos, redirige a login.
  - ADM: acceso total (GET facturas ✓, GET usuarios ✓, GET configuracion ✓, PATCH reportes
    sistema ✓, PATCH pago ✓).
  - GGL: acceso parcial (GET facturas ✓, GET proveedores ✗ 403, PATCH reportes sistema ✓
    sin `[GDA]` → 403 en prueba pura sin body válido, estado OK), rechaza usuarios ✗ 403.
  - GDA: acceso parcial (GET facturas ✓, PATCH reportes sistema ✓, rechaza usuarios ✗ 403).
  - CPP: acceso parcial (GET facturas ✓, GET proveedores ✗ 403, PATCH pago ✓, rechaza usuarios
    ✗ 403). Nota: `facturas/xml-pendientes/` requiere sesión válida (tests ajustados en
    `facturas/tests.py` setUp con `session['rol_codigo']='ADM'`).

**Backlog explícito para próxima iteración (NO ejecutado):**
1. **`num_usuario` en el body** — varios endpoints (pago, generar/programar reportes,
   crear/editar proveedores) reciben `num_usuario` en el body/multipart en vez de leerlo de
   `request.session['num']`. Riesgo: usuario logueado puede falsificar `num_usuario` de otro y
   quedar mal atribuido en auditoría. Solución: leer de sesión, descartar del body (amplía
   protección real).
2. **CSRF no se aplica** — las sesiones guardan solo `num`/`rol_codigo`/`usuario`, no
   `_auth_user_id` de `contrib.auth`, así que `SessionAuthentication` de DRF nunca activa
   enforcement. `SameSite=Lax` lo mitiga parcialmente. Decisión: no tocar por ahora (riesgo
   conocido, mitigado, no urgente).
3. **401/redirect inconsistente** — `dashboard.js` e `historial.js` no manejan 401 → login (a
   diferencia de los otros 6 componentes). Inconsistencia menor, no funcional.
4. **Campos deshabilitados en GGL/proveedores** — en el modal de edición, `guardarProveedor()`
   sigue leyendo `.value` de los inputs deshabilitados y mandándolos en PATCH. El backend los
   ignora correctamente (restricción a nivel service), pero el payload es engañoso. Bajo riesgo,
   cosmético.

**Para el planeador:**
- **Arquitectura RBAC:** patrón `RolRequeridoMixin` + `TieneRolPermitido` en backend, `roles_permitidos`
  lista por vista. Excepciones propias (`SesionRequerida` → 401) no heredan de DRF para evitar
  degradación a 403 de respuesta. Sesión real en Django (cookies `httpOnly`, `sameSite=Lax`),
  no solo `sessionStorage` (que es forjable).
- **Restricción de campos:** `GestionProveedoresService.actualizar_proveedor(rol)` es el patrón
  para "role puede hacer X pero no Y" a nivel service (no duplicar en view). Reutilizable para
  futuras restricciones granulares.
- **Ocultamiento frontend:** usa `rol_codigo` de `sessionStorage`, NO se basa en respuestas de
  API. Es defensa de UI, no seguridad (backend es la fuente de verdad). Patrón: `hidden = true`
  + CSS con `[hidden]` explícito, no confiar en cascada predeterminada.
- **Inconsistencia conocida:** dashboard e historial no manejan 401 como los otros componentes.
  Si se centraliza el error 401, se uniforme ahí.
- **Decisión tomada:** `CORS_ALLOW_CREDENTIALS + SameSite=Lax` + localhost siempre → CSRF mitigado
  sin `CsrfViewMiddleware` (que requeriría tokens en forms). No es perfecto, pero es la arquitectura
  actual: sesiones propia, no `contrib.auth`.

**No se hizo `git commit`**: todo sigue en working tree sin versionar.

## 2026-08-06 — Módulo usuarios completado + fixes de CSS en proveedores

**Qué cambió:**

**1. Módulo usuarios (backend): gestión completa, end-to-end**
- `BackEnd/core/models.py`: `Usuario.ultimo_acceso` (DateTimeField, null=True).
- `BackEnd/database/create.sql`: tabla `USUARIO` ganó columna `ultimo_acceso TIMESTAMP NULL`.
- `BackEnd/database/views.sql`: nuevas vistas `VW_Usuarios_KPI` (total, activos, habilitados,
  deshabilitados) y `VW_Usuarios_Detalle_List` (num, usuario, nombre, correo, estado, rol,
  ultimo_acceso).
- `BackEnd/usuarios/services/`: `UsuariosKpiService`, `UsuariosDetalleService`, más
  `GestionUsuariosService` (obtener_usuario, crear_persona, crear_usuario, actualizar_usuario)
  + `UsuarioError` (hereda de `core.errors.ServiceError`). Username generado automáticamente:
  inicial+apellido, ASCII normalizado, con dedup numérico (`MGarcia`, `MGarcia2`...).
- `BackEnd/usuarios/services/querys_login_svc.py`: `LoginService.registrar_acceso(num_usuario)`
  nuevo — actualiza `usuario.ultimo_acceso` tras login exitoso.
- `BackEnd/usuarios/views/`: `PersonaInsertView` (POST), `UsuarioInsertView` (POST),
  `UsuarioUpdateView` (GET/PATCH), `KpiUsuariosView` (GET).
- `BackEnd/api/urls.py`: rutas nuevas: `kpis/usuarios/`, `usuarios/tabla/`,
  `usuarios/persona/`, `usuarios/insert/`, `usuarios/<int:num>/`.
- `BackEnd/usuarios/services/__init__.py` y `views/__init__.py`: reexportan todo nuevo.

**2. Módulo usuarios (frontend): componente completo**
- `FrontEnd/Components/usuarios/usuarios.html` — toolbar (busqueda+agregar), 4 KPIs (azul,
  gris, verde, rojo), tabla (Nombre|Último acceso|Email|Estado|Rol|Acciones), modal CRUD.
- `FrontEnd/Components/usuarios/Methods/usuarios.js`:
  - Alta en 2 pasos: `POST /api/usuarios/persona/` → esperar 2 seg → `POST /api/usuarios/insert/`.
  - Edición: PATCH con `contrasena` opcional + `contrasena_actual` si se toca contraseña.
  - `formatearUltimoAcceso()`: fix de timezone (agrega `Z` si no lo trae, para UTC→local).
  - Validación de correo en vivo (regex `REGEX_CORREO`, clase `.invoxa-input-invalido`).
- `FrontEnd/Components/usuarios/Styles/usuarios.css` — mismo patrón que proveedores.

**3. Módulo configuracion (backend + frontend): implementación básica**
- `BackEnd/configuracion/services/configuracion_svc.py` nuevo: `ConfiguracionService` con
  `obtener_configuracion()` (devuelve fila única de CONFIGURACION_SISTEMA, resuelve `dia_corte`
  a último día del mes si es NULL) y `actualizar_configuracion(datos)` (partial update vía
  `sp_actualizar_configuracion_sistema`).
- `BackEnd/configuracion/views/configuracion.py` nuevo: `ConfiguracionView` (GET/PATCH).
- `BackEnd/configuracion/services/__init__.py` y `views/__init__.py`: reexportan.
- `BackEnd/database/sp.sql`: `sp_actualizar_configuracion_sistema` (ya existía, se invoca desde
  el service).
- `FrontEnd/Components/configuracion/`: `configuracion.html`, `/Methods/configuracion.js`,
  `/Styles/` — formulario con campos (razón social, RFC, teléfono, correo, moneda, plazo pago,
  día de corte, antigüedad máxima). Layout: toolbar vacío + card con formulario.
- `api/urls.py`: ruta `path('configuracion/', ConfiguracionView.as_view())` ya estaba (se
  importó y registró).

**4. Otras cambios menores**
- `BackEnd/facturas/management/commands/revisar_buzon_facturas.py` nuevo: comando de Django
  (utilidad, no cambia estructura).
- `FrontEnd/Api/sidemenu/pendientes.png` nuevo: ícono (assets estático).

**5. CSS — fixes y reutilización**
- `FrontEnd/Css/StyleGeneral.css`: `.invoxa-oculto { display: none !important }` (fix de
  cascada que rompía toggle de campos en modal de reportes).
- `FrontEnd/Css/StyleGeneral.css`: `.invoxa-input-invalido { border-color: var(--rojo-peligro)
  !important }` (promovido a global porque lo usan proveedores Y usuarios).
- `FrontEnd/Components/proveedores/Styles/proveedores.css`: clases nuevas `.invoxa-btn-filtro-oscuro`
  (fondo café para botón "+") y `.invoxa-proveedores-icono-oscuro` (cuadrado, no circular).
- Íconos blancos invisibles en proveedores: reemplazados con imágenes reales (`eliminar.png`,
  `arriba.png`, `abajo.png`) en `Api/content/proveedores/`.
- Botones "Guardar" en modal proveedores: cambiaron de azul a café (`invoxa-btn-agregar`).

**SQL pendiente de aplicar a mano:**
- `VW_Usuarios_KPI` y `VW_Usuarios_Detalle_List` en `BackEnd/database/views.sql` (ya
  confirmado por el usuario que fue aplicado a BD real; se validó con transacciones + rollback).

**Estado de módulos:**
- `usuarios`: **completamente funcional** (KPI, tabla, CRUD con gestión de persona+usuario,
  login + auditoría de acceso).
- `configuracion`: **funcional** (formulario GET/PATCH para parámetros globales: razón social,
  RFC, teléfono, correo, moneda, plazo pago, día corte, antigüedad máxima).
- `proveedores`: ya estaba completo; esta sesión solo fixes visuales (CSS, íconos).

**Validación realizada:**
- Todo el backend fue probado contra BD real con transacciones envueltas + rollback forzado
  (sin dejar datos de prueba). Se probaron: alta persona+usuario, dedup de username, obtener
  detalle, update sin tocar contraseña, update con `contrasena_actual` incorrecta (401), update
  con `contrasena_actual` correcta, update sobre usuario inexistente (404), login+registrar_acceso.
- El usuario confirmó visualmente en el navegador que funciona "al 100%".

**Para el planeador:**
- **Patrón establecido**: usuarios sigue la estructura de proveedores (KPI + tabla + modal CRUD),
  pero con pecularidad: alta en 2 pasos en frontend, delay intencional de 2 segundos. La
  generación automática de username (inicial+apellido normalizado a ASCII) está centralizada en
  `GestionUsuariosService._generar_nombre_usuario()`.
- **Fix importante**: `.invoxa-oculto { display: none !important }` resuelve issue de cascada
  CSS que rompía el toggle condicional de campos (ej. mostrar "Contraseña actual" solo si editas).
- **Timezone**: la conversión `TIMESTAMP → JSON → hora local en navegador` requiere el fix
  explícito en `formatearUltimoAcceso()` porque Postgres/Django envía sin `Z`.
- **CSS reutilizada**: `.invoxa-input-invalido` es ahora global (StyleGeneral.css), no solo
  para usuarios — úsalo en cualquier campo que necesite validación visual.

**No se hizo `git commit`**: todo sigue en el working tree sin versionar.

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
