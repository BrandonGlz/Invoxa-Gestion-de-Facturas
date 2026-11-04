# 005 · Documentar una protección de seguridad que no existe en el código

**Fecha:** 2026-09-16  
**Quién:** documentador / planeador  
**Categoría:** seguridad

## Qué pasó

`2-estructura-backend.md` afirmaba:

> Los endpoints de `reportes` leían `num_usuario` "siempre de `request.session.get('num')`, nunca del body".

El código real en las vistas `reportes/views/generar_reporte.py` y `reportes/views/programar_reporte.py` hacía lo opuesto: `num_usuario` estaba en `CAMPOS_REQUERIDOS` del body (validado por la view) y se usaba tal cual sin validación contra sesión. Un usuario podía enviar `num_usuario` ajeno en el body y generar reportes a su nombre (IDOR — Insecure Direct Object Reference).

La documentación afirmaba una protección de seguridad que no existía. **El fallo estaba en la capa de views**, que debería resolver `num_usuario` de la sesión, no pedirlo al cliente. Los services nunca tuvieron la culpa: recibían `num_usuario` ya resuelto (mal) desde la view.

## Cómo se detectó

Leer el código de las vistas `reportes/views/generar_reporte.py` y `reportes/views/programar_reporte.py` reveló que `CAMPOS_REQUERIDOS` incluía `num_usuario`, y se usaba directamente de `datos.get("num_usuario")` sin validación contra sesión. Contrastar con la documentación mostró la discrepancia.

## Impacto

- **Falsa seguridad**: quien leyera la documentación creería que estaba protegido contra IDOR.
- **Riesgo real**: si la documentación se usaba para auditoría o para autorizar un despliegue, la debilidad pasaría desapercibida.
- **Confusión futura**: agentes nuevos confiarían en la documentación por sobre el código.

## Cómo se corrigió

Se introdujo `core/permisos.py` con una función helper `num_usuario_de_sesion(request)` que extrae el `num` de `request.session.get('num')`. Todas las vistas que necesitaban `num_usuario` fueron actualizadas para usarlo en lugar de pedirlo al cliente. El mismo patrón se aplicó después a `proveedores/views/gestion_proveedores.py` (restricción de campos para GGL). **La regla es: identidad auditable (`num_usuario`, `rol_codigo`) siempre viene de sesión, nunca del body.**

## Causa raíz

Se escribió lo que "debería estar" protegido, asumiendo que estaba implementado, sin verificar en el código.

## Regla preventiva

**Toda afirmación de seguridad en la documentación se verifica en el código antes de escribirla. Si documentación y código difieren, gana el código. Corrige el código o la documentación según corresponda — nunca dejes la discrepancia sin resolver.**

## Cómo verificarlo

```bash
# Buscar todas las afirmaciones de seguridad en la documentación:
grep -n "IDOR\|proteg\|seguridad\|validación.*sesión" /var/www/html/Invoxa/.claude/Contexto/Backend/2-estructura-backend.md

# Para cada afirmación, verificar en el código de views (donde se resuelven los parámetros):
grep -A 5 "CAMPOS_REQUERIDOS\|num_usuario" /var/www/html/Invoxa/BackEnd/reportes/views/generar_reporte.py
grep -A 5 "CAMPOS_REQUERIDOS\|num_usuario" /var/www/html/Invoxa/BackEnd/reportes/views/programar_reporte.py

# Verificar que las views usan num_usuario_de_sesion:
grep "num_usuario_de_sesion\|request.session.get" /var/www/html/Invoxa/BackEnd/reportes/views/*.py

# Si la afirmación no se refleja en el código, hay error.
```
