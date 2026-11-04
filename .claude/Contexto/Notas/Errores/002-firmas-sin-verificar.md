# 002 · Documentar firmas de funciones sin abrir el archivo

**Fecha:** 2026-09-16  
**Quién:** documentador  
**Categoría:** verificación

## Qué pasó

Se documentaron llamadas de función con firmas incorrectas:

1. **`useApi()`**: Documentado como `ejecutar(endpoints.obtenerFacturas(filtros))` cuando la firma real es `ejecutar(() => obtener(Endpoints.facturas))` — `Endpoints` es un objeto, no un conjunto de funciones.

2. **`descargarArchivo(url, 'nombre.pdf')`**: Documentado con dos parámetros cuando la firma real es `descargarArchivo(url, nombreArchivo, mensajeSinArchivo)` — tiene tres parámetros; el tercero es el mensaje de 404.

Se escribieron ejemplos sin abrir los archivos fuente.

## Cómo se detectó

Leer el código de `FrontEnd/src/servicios/descargas.js` y `FrontEnd/src/hooks/useApi.js` reveló que las firmas en documentación no coincidían con las reales. La diferencia era estructural, no cosmética.

## Impacto

Un agente integrando código nuevo habría:
- Pasado parámetros mal formados a `useApi()`, causando errores en runtime.
- Olvidado el tercer parámetro de `descargarArchivo()`, sin manejo de 404 cuando un archivo no existe.
- Copiado ejemplos incorrectos que se habrían propagado a más código.

## Causa raíz

Se escribieron firmas "lógicas" o "esperadas" sin abrir el archivo y leer la implementación real. Asunción: "una función de fetch se usa así" sin verificación.

## Regla preventiva

**Abrir el archivo y leer la firma real antes de documentar cualquier llamada de ejemplo. Copiar la firma del código, no inventarla.**

## Cómo verificarlo

```bash
# Extraer la firma de una función:
grep -A 3 "export.*function descargarArchivo\|const descargarArchivo\|export async function descargarArchivo" /var/www/html/Invoxa/FrontEnd/src/servicios/descargas.js
grep -A 3 "export.*useApi\|const useApi" /var/www/html/Invoxa/FrontEnd/src/hooks/useApi.js

# Si lo que documentaste no coincide exactamente, hay error.
```
