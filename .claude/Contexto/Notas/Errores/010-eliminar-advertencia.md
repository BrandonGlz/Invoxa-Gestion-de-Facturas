# 010 · Eliminar una advertencia vigente creyendo que es contenido obsoleto

**Fecha:** 2026-09-16  
**Quién:** documentador  
**Categoría:** proceso

## Qué pasó

Durante una reescritura de archivos de agentes (`.opencode/` → `.claude/`), se eliminaron
menciones explícitas sobre código congelado/histórico sin verificar si eran barreras de
protección vigentes o solo referencias desactualizadas. Ejemplo real detectado: una advertencia
sobre "no editar código vanilla pre-React" desapareció durante la consolidación de agentes,
aunque era una barrera crítica de alcance.

Presentado como "limpieza de referencias obsoletas", cuando en realidad se eliminó una **defensa
contra errores de alcance**.

## Cómo se detectó

Comparación entre versión anterior y nueva de un archivo de agentes: la primera tenía una
advertencia explícita sobre límites de edición; la segunda no. Verificación: ¿es la advertencia
obsoleta o sigue siendo vigente? Respuesta: vigente — el código congelado ya no forma parte de
la rama principal, pero **el patrón de "código de referencia solo lectura"** aplica a cualquier
código futuro que se congele.

## Impacto

Pérdida de una barrera de protección. Sin advertencias explícitas sobre límites de alcance, un
ejecutor podría:
- Intentar "mejorar" código viejo que debería estar congelado (fuera de scope).
- Editar código fuera de `FrontEnd/` cuando el plan dice que toque solo `FrontEnd/src/`.
- Confundir "código histórico" (informativo) con "código fuera de alcance" (prohibición).

## Causa raíz

Confundir actualización/consolidación de un archivo con "limpieza de contenido obsoleto".
Las advertencias de **alcance** no son contenido, son **guardarraíles normativas**. Decisión
incorrecta de qué es "refresco de documentación" vs. "barrera de protección necesaria".

## Regla preventiva

**Ante una reescritura o consolidación de archivo, distingue si una mención es:**
1. **Descripción obsoleta** (se actualiza/quita): Información fáctica que cambió (ej. "código
   corría en Node v14" → "código corría en Node v20").
2. **Advertencia vigente de alcance** (se conserva): Prohibición/restricción que sigue siendo
   vigente, aunque el contexto cambió (ej. "no editar directorio X sin autorización", "módulo
   Y es solo lectura").

Ante la duda: si la advertencia expresa un **límite de qué puede hacer un agente**, conserva.
Buscar palabras clave: `no editar`, `solo lectura`, `fuera de alcance`, `prohibido`, `congelado`.

## Cómo verificarlo

```bash
# Buscar términos de barreras en archivos que se consolidan/actualizan:
grep -r "no editar\|solo lectura\|fuera de alcance\|congelado\|prohibido" \
  .claude/agents/ BackEnd/organizacion.md Frontend/organizacion.md

# Comparar versiones antes/después si están disponibles en git:
git diff <commit-antes> <commit-despues> -- .claude/agents/ejecutor-backend.md | \
  grep -E "^\+|^\-" | grep -i "alcance\|solo\|editar\|prohibido"

# Si la reescritura elimina palabras clave de alcance, revisar si la barrera sigue siendo vigente.
```

---

**Nota:** la lección fue detectada durante migración React (2026-09-16). El patrón es
**universal**: cualquier reescritura de docs debe preservar advertencias de alcance
aunque actualice el resto del contenido.
