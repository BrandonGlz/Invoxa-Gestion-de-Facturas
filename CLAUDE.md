# CLAUDE.md

Índice de contexto para Claude Code en el repositorio **Invoxa**. El contenido real vive en
`.claude/Contexto/` y se importa abajo — editar ahí, no aquí.

Invoxa es un sistema de gestión de facturas (facturas, proveedores, pagos):
backend Django REST Framework + Postgres (lógica en SQL crudo), frontend React con Vite.
La raíz tiene `BackEnd/` y `FrontEnd/` (React actual).

| Archivo | Qué contiene |
|---|---|
| `Estructura-de-trabajo/1-reglas.md` | Qué puede y qué no puede hacer la IA. **Manda sobre los demás.** |
| `Estructura-de-trabajo/0-graphify.md` | Uso del grafo de conocimiento Graphify (`graphify query/path/explain`) |
| `Backend/2-estructura-backend.md` | Comandos, apps de Django, patrón views→services→SQL, BD, CFDI, reportes |
| `Backend/organizacion.md` | Árbol canónico de carpetas del backend, funciones y verificación |
| `Frontend/3-estructura-frontend.md` | Componentes React, ruteo, estado, estilos, servidor dev Vite |
| `Frontend/organizacion.md` | Árbol canónico de carpetas del frontend, funciones y verificación |
| `Notas/Errores/` | **Banco permanente** de errores — qué no se debe repetir (con reglas preventivas) |

@.claude/Contexto/Estructura-de-trabajo/1-reglas.md
@.claude/Contexto/Estructura-de-trabajo/0-graphify.md
@.claude/Contexto/Backend/2-estructura-backend.md
@.claude/Contexto/Backend/organizacion.md
@.claude/Contexto/Frontend/3-estructura-frontend.md
@.claude/Contexto/Frontend/organizacion.md

### Diferencia entre registros de notas

- **`ACTIVIDAD.md`** — registro transitorio: qué se hizo en esta sesión (se archiva o se poda).
- **`PENDIENTES-*.md`** — registro transitorio: qué falta por hacer (se cierra cuando se completa).
- **`Errores/`** — registro permanente: errores cometidos que no se deben repetir (con reglas preventivas).

## READMEs de punto de entrada

Antes de tocar código, consulta el README correspondiente:

- **`README.md`** (raíz) — visión general de Invoxa, estructura de directorios y decisiones arquitectónicas.
- **`BackEnd/README.md`** — puesta en marcha, scripts de BD, dependencias, estructura de Django.
- **`FrontEnd/README.md`** — setup de React/Vite, componentes, estado, servidor dev.
- **`BackEnd/database/README.md`** — organización del SQL por tipo (esquema, procedimientos, vistas, etc.), cómo aplicar cambios.

## Agentes

Cuatro subagentes en `.claude/agents/`, encadenados
**planeador → ejecutor (uno por stack) → documentador**:

| Agente | Modelo | Rol |
|---|---|---|
| `planeador` | Opus 5 | Diseña el plan y asigna cada paso al ejecutor del stack correspondiente. No edita código. |
| `ejecutor-backend` | Opus 4.8 | Implementa pasos que tocan `BackEnd/` (Django, services, SQL crudo, SPs, vistas). |
| `ejecutor-frontend` | Sonnet 5 | Implementa pasos que tocan `FrontEnd/` (componentes React, hooks, estado, estilos). |
| `documentador` | Haiku 4.5 | Lee diffs, actualiza `Backend/2-estructura-backend.md` y `Frontend/3-estructura-frontend.md`, escribe `.claude/Contexto/Notas/ACTIVIDAD.md`. |

El planeador lee `ACTIVIDAD.md` y consulta el grafo de Graphify (`graphify-out/`) antes de
explorar código, para no releer lo que el documentador ya resumió.

## Graphify — consulta el grafo antes de buscar

Este proyecto tiene un grafo de conocimiento en `graphify-out/` (god nodes, comunidades y
relaciones entre archivos). **Antes de leer archivos crudos con grep, glob o abrir varios
archivos para entender la arquitectura, consulta primero el grafo:**

```bash
graphify query "<tu pregunta>"      # "quién llama a X", "quién depende de Y", "dónde vive Z"
graphify path "<A>" "<B>"           # relación entre dos nodos
graphify explain "<concepto>"       # todo lo que el grafo sabe de un nodo
graphify affected "<X>"             # qué se rompería si cambio X
graphify god-nodes --top 15         # hubs arquitectónicos (nodos dios)
```

Reglas:
1. Si el repo no tiene `graphify-out/graph.json`, corre `graphify extract . --code-only`
   (fuera del asistente, **sin API key**, AST local) o `/graphify .` (skill del asistente)
   antes de empezar cualquier tarea que requiera entender relaciones entre archivos.
2. Prefiere `graphify query` sobre leer archivos completos cuando la pregunta es estructural.
   Las respuestas traen etiquetas: **EXTRAÍDO** (viene del código real, confiable),
   **INFERIDO** (razonado, hay que confirmarlo en el código) o **AMBIGUO**. Si es INFERIDO o
   AMBIGUO, dilo explícitamente antes de actuar sobre esa información.
3. Si vas a modificar un **nodo dios** (muy conectado), avisa qué tan lejos se propaga el
   cambio antes de tocarlo.
4. Grep/Read directo solo para archivos que ya sabes exactamente dónde están (por nombre o
   ruta exacta). Para explorar estructura, siempre el grafo primero.
5. `graphify-out/GRAPH_REPORT.md` solo para revisión general de arquitectura, o cuando
   query/path/explain no basten.
6. Tras modificar código, corre `graphify update .` para mantener el grafo al día
   (AST-only, sin costo de API). El hook post-commit ya lo hace solo en cada commit.
7. **Graphify corre sin API key** (modo 100% local, AST-only): nunca correr
   `graphify extract .` a secas ni `graphify label .` — sin key esos comandos fallan.
