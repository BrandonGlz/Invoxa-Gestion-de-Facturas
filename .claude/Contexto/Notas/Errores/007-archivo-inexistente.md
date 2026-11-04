# 007 · Referenciar un archivo que no existe

**Fecha:** 2026-09-16  
**Quién:** documentador / planeador  
**Categoría:** proceso

## Qué pasó

`BackEnd/database/notas_pendientes_xml.md` estaba citado como lectura obligatoria en:
- `CLAUDE.md` (en la raíz del proyecto).
- `1-reglas.md` (instrucciones de trabajo).
- Tres archivos de `.claude/agents/*.md`.
- Dos docstrings en código Python (`BackEnd/facturas/services/carga_xml_facturas_svc.py`).

**El archivo no existe en el repositorio.** Su contenido se perdió, probablemente deletado sin actualizar las referencias.

Documentación completa que depende de un archivo que no existe.

## Cómo se detectó

Búsqueda: `find /var/www/html/Invoxa/BackEnd/database -name "*notas*"` devolvió nada. Las referencias permanecían en 5 lugares diferentes.

## Impacto

- **Ruptura de referencias**: agentes enviados a "leer `notas_pendientes_xml.md`" no encuentran nada.
- **Pérdida de conocimiento**: las decisiones de diseño documentadas en ese archivo se perdieron.
- **Confusión**: si alguien intenta recrear el archivo, no sabe qué contenía.
- **Redundancia**: las mismas decisiones pueden vivir en múltiples lugares si no están centralizadas.

## Causa raíz

El archivo se eliminó en algún momento (posiblemente por cleanup), pero las referencias no se actualizaron. Se asumió que si el archivo no estaba, las referencias se borrarían también, pero no ocurrió.

## Regla preventiva

**Al citar un archivo como lectura obligatoria, confirmar que existe con `find` o `ls` ANTES de escribir la cita. Si el archivo documenta decisiones importantes, que esas decisiones vivan TAMBIÉN en otro lugar (no depender de un solo archivo). Al eliminar un archivo, buscar y actualizar todas sus referencias.**

## Cómo verificarlo

```bash
# Verificar que el archivo existe:
find /var/www/html/Invoxa -name "notas_pendientes_xml.md" 2>/dev/null || echo "No existe"

# Buscar todas las referencias:
grep -r "notas_pendientes_xml" /var/www/html/Invoxa/

# Cada referencia debe ser eliminada o reemplazada con un archivo que exista.
```
