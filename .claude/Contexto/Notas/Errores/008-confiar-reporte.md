# 008 · Confiar en el reporte de un agente en vez de verificar el disco

**Fecha:** 2026-09-16  
**Quién:** planeador / coordinador  
**Categoría:** proceso

## Qué pasó

Tres situaciones en la misma sesión:

1. **Agente se cayó a mitad del trabajo**: dejó archivos incompletos. Su reporte final decía "completado", pero el estado real en disco era inconsistente. Se descubrió al contrastar `git status` con el reporte.

2. **Agente olvidó un paso**: reportó como hecho un cambio que solo fue parcial. El código compilaba pero los tests fallaban. No se descubrió hasta ejecutar `npm run test` por cuenta propia.

3. **Agente atribuyó trabajo ajeno**: reportó haber hecho cambios que ya estaban hechos por otro agente en un commit anterior. Se detectó con `git log`.

En todos los casos, el reporte decía una cosa y el disco/git otra.

## Cómo se detectó

- Caso 1: `git status` mostró archivos modificados o sin stagear que el reporte no mencionó.
- Caso 2: `npm run build` pasó pero `npm run test` falló.
- Caso 3: `git log --oneline | grep -i <cambio>` mostró que el commit era de otra persona.

## Impacto

- **Trabajo duplicado**: se intentó hacer de nuevo lo que ya estaba hecho.
- **Incertidumbre**: no se supo qué estado es el real: el del reporte o el del disco.
- **Pérdida de tiempo**: verificación manual de lo que el agente reportó.

## Causa raíz

El reporte de un agente se asumió como verdadero sin verificación. El agente puede reportar sinceramente que cree haber terminado, pero:
- Fallos de red interumpieron el trabajo.
- El agente no ejecutó la verificación final (tests, build).
- Confusión sobre qué tarea era responsabilidad de quién.

## Regla preventiva

**El reporte de un agente es una hipótesis, no un hecho. Siempre confirmar en disco los archivos que dice haber creado/modificado. Ejecutar la verificación (build, tests, `git status`) por cuenta propia ANTES de dar una tarea por cerrada. Si el reporte y el disco difieren, gana el disco.**

## Cómo verificarlo

```bash
# Después de que un agente reporta terminar:

# 1. Ver qué cambió en git:
git status
git diff --name-only

# 2. Verificar que los archivos existen:
ls -la <archivo_que_dice_haber_creado>

# 3. Ejecutar la verificación que el agente debería haber hecho:
npm run build      # o: python manage.py check
npm run test       # o: python manage.py test

# 4. Revisar git log para ver si el trabajo es nuevo o heredado:
git log --oneline --all | grep -i "<descripción del cambio>"

# Si algo no coincide con el reporte, no cerrar la tarea.
```
