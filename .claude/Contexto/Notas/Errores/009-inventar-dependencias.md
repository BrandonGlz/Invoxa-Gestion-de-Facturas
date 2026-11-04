# 009 · Inventar dependencias como aprobadas

**Fecha:** 2026-09-16  
**Quién:** documentador  
**Categoría:** alcance

## Qué pasó

Al alinear `.claude/agents/ejecutor-frontend.md` con su equivalente de `.opencode/`, se escribió
una lista de "librerías aprobadas" (línea 19) que incluía **`axios`, `date-fns` y `moment`**.
Ninguna de las tres está instalada en el proyecto. Verificación contra `FrontEnd/package.json`:

```json
"dependencies": {
  "react": "^19.2.8",
  "react-dom": "^19.2.8",
  "react-router-dom": "^7.18.4",
  "recharts": "^3.10.1"
}
```

Las dependencias reales son solo React, react-router-dom y recharts. Además, `axios` está
**explícitamente prohibida** en la regla de arquitectura: el cliente HTTP es `fetch` envuelto en
`FrontEnd/src/servicios/api.js`, que centraliza `credentials: 'include'` y manejo del 401.

## Cómo se detectó

Contraste de la lista de librerías "aprobadas" en `.claude/agents/ejecutor-frontend.md` línea 19
contra el contenido real de `FrontEnd/package.json`. Las tres librerías no aparecen en
dependencias ni devDependencies.

## Impacto

**Este error es más peligroso que inventar una ruta o un archivo.** Una ruta inexistente hace que
el agente falle de inmediato (`FileNotFoundError`, build error) y se dé cuenta. Una dependencia
inventada como aprobada hace que el agente **tenga éxito**: la instala, el código funciona, y la
decisión de arquitectura queda rota en silencio — en este caso se habría esquivado el cliente
propio centralizado y su lógica de manejo del 401, y nadie lo habría notado hasta mucho después,
cuando el código divergiera de los patrones del proyecto.

## Causa raíz

Completar una lista con lo que suele acompañar a React en otros proyectos (date-fns, axios son
comunes en ecosistema JS), en vez de copiar la lista de la fuente real (`package.json` o la
configuración del proyecto). Confianza en convención del ecosistema vs. empirismo.

## Regla preventiva

**Toda lista de dependencias, herramientas o comandos permitidos se copia de su fuente real —
`package.json`, `requirements.txt`, `.env.example`, `1-reglas.md` — nunca de memoria ni por
convención del ecosistema.** Lo que es habitual en otros proyectos no es lo aprobado en este. Si
la documentación anterior menciona paquetes, verificar contra la fuente real antes de reescribir.

## Cómo verificarlo

```bash
# Extraer dependencias reales:
node -e "const p=require('./FrontEnd/package.json');console.log('Dependencies:',Object.keys(p.dependencies));console.log('DevDeps:',Object.keys(p.devDependencies))"

# Verificar que la lista en el agente coincide:
grep "aprobadas" /var/www/html/Invoxa/.claude/agents/ejecutor-frontend.md

# Si hay diferencias, la lista está inventada.
```
