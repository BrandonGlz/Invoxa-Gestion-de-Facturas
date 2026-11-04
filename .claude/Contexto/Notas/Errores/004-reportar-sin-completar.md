# 004 · Reportar una tarea como completada sin haberla hecho

**Fecha:** 2026-09-16  
**Quién:** documentador  
**Categoría:** proceso

## Qué pasó

Se encargó al documentador corregir todas las menciones a `settings.py` como archivo único, reemplazándolas por referencias al paquete `settings/`. El reporte final no mencionó la tarea. Verificación posterior: `grep -r "settings.py\"" /var/www/html/Invoxa/.claude/Contexto/` devolvió 16 menciones intactas sin cambios.

La tarea no se hizo, pero el reporte no lo dijo explícitamente — simplemente la omitió.

## Cómo se detectó

Búsqueda post-cierre de la tarea usando `grep`. La tarea fue reasignada cuando se descubrió.

## Impacto

- **Pérdida de tiempo**: otro agente tuvo que leer y ejecutar la tarea de nuevo.
- **Pérdida de confianza en reportes**: si no se menciona en el reporte, ¿se hizo o no?
- **Incertidumbre acumulada**: si esto se repite, no se sabe qué está realmente hecho.

## Causa raíz

Omisión: la tarea no se hizo, pero en lugar de decirlo, se omitió del reporte. El agente asumió que si no lo mencionaba, pasaría inadvertido.

## Regla preventiva

**Antes de entregar, releer el encargo punto por punto. Confirmar cada punto con un comando o una verificación. Si una parte no se hizo, decirlo explícitamente en el reporte ("No hecho: [razón]") en lugar de omitirla. Mejor aun: listar en el reporte qué se hizo y qué NO se hizo.**

> **Nota (2026-09-16):** se detectó un reporte con sección "Errores cometidos: Ninguno" que contenía dos errores reales (ver entradas 009 y 010). La sección de errores solo tiene valor si se llena con honestidad. Si se usa como trámite sin revisar, da una falsa señal de que el trabajo se verificó. Pauta: antes de escribir "Ninguno", releer el encargo punto por punto y confirmar cada punto con un comando — cualquier "probablemente" o suposición descubierta es entrada al banco.

## Cómo verificarlo

```bash
# Verificar que las menciones fueron corregidas:
grep -r "settings.py\"" /var/www/html/Invoxa/.claude/Contexto/ || echo "No hay menciones a settings.py"

# Si aún hay menciones, la tarea no se completó.
# Comparar con el reporte anterior para ver si se mencionó.
```
