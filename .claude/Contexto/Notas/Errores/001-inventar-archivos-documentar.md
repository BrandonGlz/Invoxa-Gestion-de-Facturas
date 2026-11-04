# 001 · Inventar archivos al documentar, completando árboles por simetría

**Fecha:** 2026-09-16  
**Quién:** documentador  
**Categoría:** verificación

## Qué pasó

Al documentar `FrontEnd/src/`, se listaron archivos inexistentes como si fueran reales:
- `paginas/reportes/ModalProgramacion.jsx` (el real es `ModalGeneracion.jsx`).
- `paginas/reportes/ModalConfiguracion.jsx` (inexistente).
- `paginas/reportes/VistaPreviaPdf.jsx` (el real es `ModalVistaPrevia.jsx`).
- `servicios/notificaciones.js` (inexistente).
- Carpetas `assets/iconos/historial/` y `assets/iconos/notificaciones/` (inexistentes).

El patrón: como el módulo `facturas` tenía varios modales listados en la documentación anterior, se asumió que `reportes` tendría una estructura equivalente y se "completó" la simetría sin verificar.

## Cómo se detectó

Contrastar `ls /var/www/html/Invoxa/FrontEnd/src/paginas/reportes/` con lo documentado reveló discrepancias inmediatas. Los nombres inventados no existían en disco.

## Impacto

Un agente que hubiera seguido esa documentación habría intentado:
- Importar módulos inexistentes: `import { ModalProgramacion } from "..."`  → error de build.
- Crear rutas a carpetas de iconos que no existen.
- Basarse en esa estructura falsa para agregar código nuevo, propagando la confusión.

## Causa raíz

Asunción de simetría: si `facturas` tenía X, entonces `reportes` también. No se verificó contra el disco antes de escribir. La documentación se completó "lógicamente" en lugar de empiricamente.

## Regla preventiva

**Listar cada carpeta con `ls` inmediatamente antes de documentarla. Si tiene 5 archivos, documentar 5; si tiene 3, documentar 3. Nunca completar simetría por suposición.**

## Cómo verificarlo

```bash
# Comparar lo que documentaste contra lo que existe:
ls /var/www/html/Invoxa/FrontEnd/src/paginas/reportes/
ls /var/www/html/Invoxa/FrontEnd/src/assets/iconos/

# Buscar referencias a archivos que no existen:
grep -r "ModalProgramacion\|ModalConfiguracion\|VistaPreviaPdf" /var/www/html/Invoxa/FrontEnd/src/
# (Si devuelve algo, el archivo debería existir; si no devuelve nada, no existe)
```
