# CLAUDE.md

Índice de contexto para Claude Code en el repositorio **Invoxa**. El contenido real vive en
`.claude/Contexto/Estructura-de-trabajo/` y se importa abajo — editar ahí, no aquí.

Invoxa es un sistema de gestión de facturas (facturas, proveedores, pagos):
backend Django REST Framework + Postgres (lógica en SQL crudo), frontend JS/HTML/CSS puro sin
build step. `BackEnd/` y `FrontEnd/` en la raíz.

| Archivo | Qué contiene |
|---|---|
| `1-reglas.md` | Qué puede y qué no puede hacer la IA. **Manda sobre los otros dos.** |
| `2-estructura-backend.md` | Comandos, apps de Django, patrón views→services→SQL, BD, CFDI, reportes |
| `3-estructura-frontend.md` | Loader de componentes, `Url.js`/`Main.js`, modales, sesión |

@.claude/Contexto/Estructura-de-trabajo/1-reglas.md
@.claude/Contexto/Estructura-de-trabajo/2-estructura-backend.md
@.claude/Contexto/Estructura-de-trabajo/3-estructura-frontend.md

## Agentes

Tres subagentes en `.claude/agents/`, encadenados
**planeador → ejecutor → documentador**:

| Agente | Modelo | Rol |
|---|---|---|
| `planeador` | Sonnet 5 | Diseña el plan. No edita código. |
| `ejecutor` | Opus 5 | Implementa el plan. |
| `documentador` | Haiku 4.5 | Actualiza los archivos 2 y 3 y escribe `.claude/Contexto/Notas/ACTIVIDAD.md`. |

El planeador lee `ACTIVIDAD.md` antes de explorar código, para no releer lo que el
documentador ya resumió.
