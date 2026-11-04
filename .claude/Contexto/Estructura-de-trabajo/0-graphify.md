# 0 · Graphify — grafo de conocimiento del repo

Graphify mapea el repositorio a un **grafo de conocimiento consultable** (`graphify-out/`):
nodos = símbolos (funciones, clases, archivos, conceptos), aristas = llamadas, imports y
relaciones. Aprobado e instalado por el usuario — ver `1-reglas.md`.

> **Modo 100% local, sin API key.** Invoxa corre Graphify en modo AST-only: Tree-sitter
> extrae estructura (funciones, clases, imports, llamadas, SQL) **en la máquina, sin llamar
> a ningún LLM y sin costo**. No hay extracción semántica (docs/imágenes) ni naming por LLM —
> las comunidades se nombran por su hub (nodo de mayor grado), que es determinista y local.

## Outputs (`graphify-out/`)

- **`GRAPH_REPORT.md`** — resumen humano: god nodes (módulos más conectados, cambiar con
  cuidado), comunidades (módulos auto-detectados), sorpresas (dependencias cruzadas inesperadas).
- **`graph.json`** — el grafo consultable por los comandos de abajo.
- **`graph.html`** — visualización interactiva (abrir en navegador).
- `cache/`, `memory/` — caché incremental y memoria de Q&A; no versionados.

El directorio `graphify-out/` **no se versiona** (gitignore). El hook post-commit de git lo
regenera solo tras cada commit/cambio de rama (AST-only, sin LLM). Si el grafo está
desactualizado o no existe (`git log` reciente posterior a `graphify-out/graph.json`), se
**regenera** con:

```bash
graphify update .          # re-extrae solo lo cambiado, sin LLM, sin API key
```

## Comandos útiles para agentes (todos sin API key)

```bash
graphify query "¿qué facturas tocan historial?"   # BFS: responde con caminos reales
graphify query "..." --budget 1500                # limitar tokens de respuesta
graphify path "FacturasService" "VW_Dashboard_KPI"  # camino exacto entre dos nodos
graphify explain "CargaXmlFacturaView"            # todo lo que el grafo sabe de un nodo
graphify god-nodes --top 15                       # los hubs arquitectónicos del repo
graphify affected "FacturasService"               # qué se rompería si cambio X
graphify hook status                              # verificar que el hook está instalado
```

Todos leen `graphify-out/graph.json` por defecto y **no requieren API key ni llamadas a
ningún LLM** — trabajan sobre el grafo local ya construido.

## Regenerar el grafo desde cero (sin API key)

```bash
graphify extract . --code-only    # AST local: código (Python, JS, SQL) sin LLM
graphify cluster-only .           # agrupa comunidades y nombra por hub, sin LLM
```

- **Nunca** correr `graphify extract .` a secas ni `graphify label .` — en modo sin LLM no
  hay key configurada y esos comandos fallan (o intentarían llamar a un LLM).
- El hook post-commit ya hace el equivalente (`update` + `cluster-only`) solo, tras cada
  commit.

## Cuándo usarlo y cuándo no

| Situación | Qué hacer |
|---|---|
| Entender a qué toca un cambio (dependencias) | `graphify path` / `affected` antes de abrir archivos |
| Ver el panorama del repo al empezar tarea nueva | Leer `GRAPH_REPORT.md` (god nodes y sorpresas) |
| El grafo no existe o quedó atrás de commits recientes | `graphify update .` y usarlo; si falla, grep normal |
| El grafo da una respuesta vaga o marcada *inferred* | Verificar abriendo el archivo citado — no confiar a ciegas |
| Consultas de detalle fino (línea exacta, filtros) | Buscar en código con Grep; el grafo orienta, no reemplaza |

> El grafo es **orientación estructural**: qué nodo toca a qué. Nunca es sustituto de leer el
> código que se va a modificar. Las aristas vienen etiquetadas *extracted* (vista en el código)
> o *inferred* (razonada por estructura/nombres) — confiar en extracted, verificar inferred.

## Detalles técnicos

- Paquete PyPI `graphifyy` (CLI `graphify`), instalado con `uv tool install graphifyy[sql]`
  (binario en `~/.local/bin`). El extra `[sql]` activa Tree-sitter para los `*.sql` de
  `BackEnd/database/`.
- Extracción: **solo Tree-sitter local** (AST: funciones, clases, imports, calls). Sin LLM,
  sin telemetría, sin costo. El modo `--code-only` omite docs/imágenes (requieren LLM).
- Naming de comunidades: determinista por hub (mayor grado), sin LLM.
- Regeneración: hook git post-commit/post-checkout (`graphify hook install`) y
  `graphify update .` manual. El hook PreToolUse de Claude Code recuerda leer
  `GRAPH_REPORT.md` antes de buscar.
- Los comandos `/graphify …` de Claude Code equivalen a los `graphify …` de terminal.