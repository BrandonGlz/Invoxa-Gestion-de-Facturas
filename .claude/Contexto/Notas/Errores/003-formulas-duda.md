# 003 · Usar fórmulas de duda en lugar de verificar

**Fecha:** 2026-09-16  
**Quién:** documentador  
**Categoría:** verificación

## Qué pasó

Se escribió en documentación: `servicios/notificaciones.js (si existe)`. El archivo no existe.

Otras apariciones de patrones como:
- "probablemente en…"
- "debería contener…"
- "se supone que…"
- "creo que…"

La excusa: "no pude verificar ahora". El resultado: incertidumbre permanente en la documentación.

## Cómo se detectó

Búsqueda del archivo real: `find /var/www/html/Invoxa/FrontEnd/src -name notificaciones.js` devolvió nada. La fórmula de duda ("si existe") fue un indicador: si tienes dudas, debería haber una verificación clara, no un paréntesis.

## Impacto

Quien lea "servicios/notificaciones.js (si existe)" tiene dos opciones malas:
- Asumir que existe y buscar importarlo → error.
- Asumir que no existe y recrearlo → código duplicado.

La duda queda permanente. La documentación pierde credibilidad.

## Causa raíz

Presión de velocidad o falta de tiempo para verificar. Se escribió "lo que probablemente hay" en lugar de "lo que verificé que hay".

## Regla preventiva

**Nunca escribir "(si existe)", "probablemente", "debería", "se supone", "creo que" o equivalentes. Verificar o no escribir. Si no está verificado, di explícitamente "no verificado" en una nota aislada, no mezclado con hechos.**

## Cómo verificarlo

```bash
# Buscar la fórmula de duda en documentación:
grep -r "(si existe)\|probablemente\|debería\|se supone\|creo que" /var/www/html/Invoxa/.claude/Contexto/Notas/

# Si encuentras alguna, verifica el archivo referenciado:
find /var/www/html/Invoxa -name "notificaciones.js" 2>/dev/null
# Si no aparece, hay error en la documentación.
```
