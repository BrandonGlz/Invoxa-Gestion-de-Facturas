# Banco de memoria de errores — Invoxa

Registro permanente de errores cometidos por los agentes, para evitar que se repitan.

## Diferencia con otros archivos de notas

- **`ACTIVIDAD.md`** — registro transitorio: qué se hizo en cada sesión, se archiva o se poda.
- **`PENDIENTES-*.md`** — registro transitorio: qué falta por hacer, se cierra cuando se completa.
- **`Errores/*.md`** — registro permanente: qué no se debe volver a hacer, la información NO caduca.

Un error documentado aquí es una **regla preventiva** que cualquier agente puede consultar antes de empezar una tarea similar, sin necesidad de releer toda la historia del proyecto.

## Cuándo se escribe una entrada

Se escribe **cuando un agente cometió un error que llegó a disco o a un reporte**, y que no se detecta solo con compilar o pasar tests. Ejemplos:

- ✓ Inventar archivos al documentar (llega a documentación).
- ✓ Documentar código sin verificar el archivo (llega a documentación falsa).
- ✓ Reportar una tarea como hecha sin hacerla (falla la verificación tardía).
- ✓ Propagar datos falsos heredados (se perpetúan errores históricos).
- ✗ Typo corregido en el momento (no llegó a disco en forma final).
- ✗ Error compilación detectado por `manage.py check` (se detecta solo).

## Formato de entrada

Cada archivo nombrado `NNN-<slug>.md` (ej. `001-inventar-archivos.md`) contiene:

```markdown
# NNN · Título corto del error

**Fecha:** AAAA-MM-DD
**Quién:** <rol del agente>
**Categoría:** verificación | alcance | seguridad | proceso

## Qué pasó
[Lo que sucedió, concreto y sin adornos]

## Cómo se detectó
[Qué acción revela el error: diff, grep, ls, prueba manual]

## Impacto
[Qué pasaría si un agente siguiera ese patrón]

## Causa raíz
[Por qué pasó: asunción incorrecta, falta de verificación, etc.]

## Regla preventiva
[Instrucción accionable en imperativo, que alguien pueda seguir sin leer el resto]

## Cómo verificarlo
[Comando concreto: ls, grep, find, que detecta la violación]
```

La sección **Regla preventiva** es la más importante: debe ser una instrucción concisa que se pueda seguir sin releer toda la entrada. La sección **Cómo verificarlo** trae el comando exacto cuando aplique.

## Índice de entradas

| Nro. | Título | Regla preventiva (resumen) |
|---|---|---|
| 001 | Inventar archivos al documentar | Listar cada carpeta con `ls` inmediatamente antes de documentarla; no asumir simetría |
| 002 | Documentar firmas sin abrir archivo | Abrir el archivo y leer la firma real antes de documentar cualquier ejemplo de llamada |
| 003 | Usar fórmulas de duda | Nunca escribir "(si existe)", "probablemente" o equivalentes; verificar o no escribir |
| 004 | Reportar sin completar | Releer el encargo punto por punto y confirmar cada uno antes de entregar |
| 005 | Documentar protección inexistente | Toda afirmación de seguridad se verifica en código; gana el código |
| 006 | Propagar falsedad heredada | Verificar cada ítem heredado contra el código antes de reescribirlo |
| 007 | Referenciar archivo inexistente | Confirmar que archivo referenciado como obligatorio existe con `find` o `ls` |
| 008 | Confiar en reporte sin verificar | Confirmar en disco antes de dar una tarea por cerrada; re-ejecutar verificación |
| 009 | Inventar dependencias como aprobadas | Toda lista de librerías se copia de fuente real (`package.json`, `.env`) nunca de memoria ni convención |
| 010 | Eliminar una advertencia vigente | Antes de quitar una mención, distinguir si es contenido obsoleto o barrera de protección necesaria |
| 011 | Verificar el objetivo de la edición, no la integridad del archivo | Tras editar, comprobar objetivo Y coherencia del archivo por separado: `wc -l` antes/después, `grep -c` de una frase del bloque, revisar duplicados con `sort \| uniq -d` |
| 012 | Ejecutar una instrucción sin verificar sus afirmaciones | Antes de actuar sobre un hecho comprobable que cite el encargo (archivo, ruta, texto literal), verificarlo en disco; si es falso, reportarlo con evidencia en vez de ejecutarlo — no aplica a decisiones de diseño o prioridad |
| 013 | Resucitar código muerto al migrar | Al migrar, portar lo que el sistema renderiza, no lo que su JS/CSS insinúa; estilos o lógica sin elemento que los use es código muerto — no crearle un elemento nuevo, reportarlo |

## Cómo usarla

**Antes de empezar una tarea de un tipo donde ya hay entrada:**
1. Busca en este índice si la categoría de tu tarea tiene errores registrados.
2. Lee la **Regla preventiva** de cada entrada relevante.
3. Lee la entrada completa si algo no queda claro.

**Al detectar un nuevo error:**
1. Propón una entrada nueva con número correlativo (encontrar el máximo actual en el índice).
2. Incluye `{fecha}`, `{rol}`, `{categoría}`, y las 6 secciones de arriba.
3. **Verifica en disco todas las rutas y nombres de archivo que cites** — usa `ls`, `find`, `grep` antes de escribir. El banco no está exento de sus propias reglas de verificación.
4. Actualiza este índice con la nueva entrada.

**No edites estas entradas después de crear las.** Si la información es incorrecta, crea una entrada nueva corrigiendo lo que se sabe y marcan la vieja como "Relacionada:" en la nueva.

**Excepción — rutas y comandos de verificación:** el **contenido** de una entrada (qué pasó, causa raíz, regla preventiva) no se toca nunca. Pero las **rutas de archivo y los comandos de "Cómo verificarlo"** sí se actualizan cuando el repositorio cambia (ej. una carpeta se renombra): si no, el comando deja de ser ejecutable y la entrada deja de ser verificable, que es su propósito. Esto no aplica a una ruta citada como *ejemplo del error mismo* (un archivo inventado, un nombre incorrecto) — esa sigue intacta, porque corregirla borraría el error que la entrada documenta.
