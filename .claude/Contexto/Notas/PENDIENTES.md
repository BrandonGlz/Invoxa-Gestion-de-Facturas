# Pendientes de Invoxa

Conjunto de trabajos identificados pero no ejecutados. Última actualización: 2026-09-16 (línea base post-migración React).

## Pruebas en navegador (bloqueante)

**Prioridad:** ALTA — sin verificación visual, no se puede dar por cerrada la migración.

**Estado:** No probado end-to-end contra backend real.

| Flujo | Descripción | Criterio de aceptación |
|---|---|---|
| Asistente de pago (2 pasos) | Subir comprobante + capturar monto/fecha/facturas autorizadas | Monto exacto, descargable el comprobante después |
| Reportes: generar mensual | Rango día/mes, seleccionar proveedores | Genera `.xlsx`, descargable |
| Reportes: programar diario/semanal | Seleccionar hora, generar inmediato si se marca checkbox | Guardados en BD, se ejecutan al siguiente período |
| Reportes: sistema vs. personal | Nivel sistema solo ADM/GDA; personal accesible a cada usuario | Restricciones por rol funcionan |
| Alta de usuarios (2 pasos) | Crear persona (POST 1) → esperar 2s → crear usuario (POST 2) | Username generado automático, rol asignado |

**Bloqueador:** sin estos 5 flujos verificados no se puede confiar en la integración React ↔ backend.

## Código muerto y deuda técnica

| Archivo | Problema | Tipo |
|---|---|---|
| `FrontEnd/src/componentes/PlaceholderModulo.jsx` | Componente definido pero ningún módulo lo importa | Eliminar |
| `BackEnd/reportes/views/generar_reporte.py` | Import a media altura (línea ~12-15) | Reorganizar imports al top |
| `BackEnd/reportes/views/programar_reporte.py` | Import a media altura | Reorganizar imports al top |
| `BackEnd/proveedores/views/gestion_proveedores.py` | Import a media altura | Reorganizar imports al top |

## Validaciones incompletas

| Función | Carencia | Contexto |
|---|---|---|
| `ProveedorInsertView` | No valida que `sucursal` sea válida para el proveedor | Puede permitir sucursales inválidas en la BD |
| Tabla de reportes (vista previa) | Sin accesibilidad por teclado (Shift+Tab salta filas) | A11y, interfaz poco navegable para screen readers |

## Iconos definitivos del módulo historial

**No es un bug ni una regresión** — se verificó que los SVG, el markup y los colores son
idénticos a los del sistema anterior. Es deuda técnica heredada, pendiente desde antes de la
migración a React.

Los cinco iconos de tipo de movimiento (`REC`, `AUT`, `REA`, `PAG`, `MOD`) del componente
`IconoTipo` en `FrontEnd/src/paginas/historial/Historial.jsx` son SVG provisionales. El código
original (`FrontEnd/Components/historial/Methods/historial.js`, commit `49c5afb`) traía el
comentario: *"Iconos en línea (SVG) por tipo de movimiento: todavía no hay assets .png
descargados para este módulo, así que se implementan aquí mismo. Al llegar los definitivos,
basta con cambiar `ICONOS_TIPO` por `<img>` y quitar este bloque."* — ese reemplazo nunca
ocurrió, ni en el sistema anterior ni en la migración a React.

Los que peor comunican son "Registrado" (un sobre) y "Pagado" (una flecha de descarga). El
usuario proporcionará los iconos definitivos más adelante; el resto de módulos ya usa imágenes
propias en `FrontEnd/src/assets/iconos/`.

## Documentación desactualizada

| Archivo | Desfase |
|---|---|
| `FrontEnd/README.md` | Dice "módulos son placeholders" cuando ya están implementados todos (login, dashboard, facturas, etc.) |
| Raíz: `Arquitectura-y-cosas-a-considerar.pdf`, `Migracion-a-React.pdf` | Describen estado anterior a la migración (frontend vanilla). Históricos solo. |

## Notas

- **Validación XML/comprobantes:** Hardening H1/H2 (parser endurecido, límites de tamaño, lista blanca de firmas) está implementado y verificado en tests (34 tests OK).
- **Auditoría y excepciones seguras:** H3/H4 (num_usuario de sesión, respuestas 500 genéricas) implementados.
- **Rate limiting:** H6 (DRF throttle 30/min en login/recuperación) implementado.
- **HTTPS:** H5 se retiró del código por alcance solo-localhost; documentado en `Backend/2-estructura-backend.md` sección "Antes de publicar Invoxa fuera de localhost".
- **Cache multi-worker:** Si algún día se despliega con múltiples workers (gunicorn), el throttle y códigos de recuperación se contarían por worker — queda documentado, no aplicable en localhost.
