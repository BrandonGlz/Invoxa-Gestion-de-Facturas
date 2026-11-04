# 006 · Propagar una afirmación falsa heredada sin re-verificarla

**Fecha:** 2026-09-16  
**Quién:** documentador  
**Categoría:** verificación

## Qué pasó

La lista de "gaps de CFDI" en `2-estructura-backend.md` incluía:

> "sin ingesta IMAP automática"

Es falso desde hace tiempo. El archivo `facturas/services/ingesta_correo_svc.py` implementa IMAP desde hace meses, con `imaplib.IMAP4_SSL`, y hay un job `ingesta_correo_facturas` registrado en el scheduler que ejecuta cada N minutos.

El dato se copió de una versión anterior sin contrastarlo contra el código actual.

## Cómo se detectó

Lectura del código en `ingesta_correo_svc.py` reveló que la ingesta IMAP existe completamente implementada. La línea en documentación era heredada de hace varios meses.

## Impacto

- **Información obsoleta**: documentación desactualizada permanentemente.
- **Decisiones malas**: alguien leyendo "sin ingesta IMAP" podría decidir implementarla de nuevo, duplicando trabajo.
- **Confusión sobre el estado del proyecto**: si algunos gaps son falsos, ¿cuáles más?

## Causa raíz

Copiar sin verificar: el documentador copió la lista de gaps de una versión anterior, asumiendo que todavía eran válidos, sin abrir el código y confirmar.

## Regla preventiva

**Al heredar una lista de limitaciones, pendientes o gaps, verificar cada ítem contra el código antes de reescribirlo. "Heredado" no es equivalente a "verificado". Si el código cambió, la documentación cambia — no se copia a ciegas.**

## Cómo verificarlo

```bash
# Buscar IMAP en el código:
grep -r "IMAP\|imaplib" /var/www/html/Invoxa/BackEnd/facturas/services/

# Buscar el job en el scheduler:
grep -A 5 "ingesta_correo_facturas" /var/www/html/Invoxa/BackEnd/core/scheduler.py

# Si existen, la afirmación "sin ingesta IMAP" en documentación es falsa.
```
