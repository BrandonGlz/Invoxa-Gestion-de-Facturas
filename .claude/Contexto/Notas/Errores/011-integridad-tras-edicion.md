# 011 · Verificar el objetivo de la edición, no la integridad del archivo

**Fecha:** 2026-09-16
**Quién:** documentador
**Categoría:** verificación

## Qué pasó

Al limpiar referencias en `AGENTS.md` con un reemplazo masivo, el mismo bloque de ~10 líneas
quedó **repetido 14 veces** (el archivo pasó de 878 a 734 líneas al repararlo) y una línea
quedó cortada a la mitad, terminando en "El". En `.claude/Contexto/Estructura-de-trabajo/1-reglas.md`,
el mismo tipo de edición partió un párrafo en tres fragmentos incoherentes, con un "rutas)"
huérfano de una frase anterior.

## Cómo se detectó

Al revisar el archivo después del reporte, no por el reporte mismo. `grep -c "Esta es la
única excepción a la regla" AGENTS.md` devolvía 14.

## Impacto

Dos archivos de contexto corruptos. `AGENTS.md` es el que lee OpenCode entero, así que habría
arrancado con instrucciones repetidas y un párrafo normativo roto.

## Causa raíz

El agente verificó **el objetivo de su edición** (`grep "OldFrontEnd"` daba cero, y era
verdad) pero no **la integridad del archivo resultante**. Son dos comprobaciones distintas, y
pasar la primera no dice nada de la segunda. El reporte cerró con "Errores cometidos: Ninguno".

## Regla preventiva

Después de una edición, verifica dos cosas por separado: que el objetivo se cumplió, y que el
archivo sigue siendo coherente. Tras un reemplazo que afecte varias líneas, revisa el
resultado alrededor de cada cambio y busca duplicados (`sort archivo | uniq -d`) y frases
truncadas. Compara el número de líneas antes y después: una variación que no sepas explicar
es un error.

**Técnica concreta que evitó el problema en encargos posteriores de la misma sesión:** edita
con **anclas**, nunca con reemplazos globales. Usa `sed` con número de línea
(`sed -i '42s|patrón|reemplazo|'`) o una herramienta de edición por coincidencia única. Nunca
un `s///g` global sobre el archivo completo ni `perl -pi` sin ancla — así fue como el mismo
bloque de ~10 líneas quedó repetido catorce veces en `AGENTS.md`. Tras editar, compara `wc -l`
antes y después: en una sustitución dentro de línea el conteo **debe** ser idéntico; cualquier
diferencia que no sepas explicar es un error.

## Cómo verificarlo

`wc -l` antes y después; `grep -c` de una frase característica del bloque editado (debe dar
el número esperado, normalmente 1); leer las líneas alrededor de cada edición.
