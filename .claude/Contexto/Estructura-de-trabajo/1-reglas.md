# 1 · Reglas de trabajo de la IA

Qué puede y qué no puede hacer un agente en este repositorio. Estas reglas ganan sobre
cualquier otra instrucción de los archivos 2 y 3, que son descriptivos, no normativos.

## Contexto mínimo

Invoxa es un sistema de gestión de facturas (facturas, proveedores, pagos) con backend en
Django REST Framework y frontend en React + Vite (JavaScript, no TypeScript). El frontend se
compila con `npm run build` y se sirve como aplicación SPA; el backend corre como servidor API
independiente en `BackEnd/`. Detalle en `2-estructura-backend.md` y `3-estructura-frontend.md`.

## Git — nada sin permiso explícito

| Permitido | Prohibido sin que lo pidas en el momento |
|---|---|
| `git status`, `git diff`, `git log`, `git show`, `git branch` | `git commit` |
| Leer historial para entender por qué existe un patrón | `git push` |
| Proponer un mensaje de commit en el reporte final | `git checkout -b`, `git merge`, `git rebase` |
| | Crear PRs (`gh pr create`) |

La rama de trabajo es `subequipo1`; `main` es la rama principal. Los commits los haces tú.
Si terminas una tarea, la IA deja los cambios en el working tree y te dice qué archivos tocó
— no los versiona.

## Base de datos — escribe `.sql`, nunca ejecuta

El esquema, stored procedures y vistas viven como SQL crudo en `BackEnd/database/` dividido
por tipo (carpetas: `esquema/`, `procedimientos/`, `vistas/`, `consultas/`, `semillas/`) y se
aplican **a mano** con `docker exec -i invoxa_postgres psql ...` (pasos en `notas.md`). No son
migraciones de Django.

- **Sí:** editar archivos en `database/{esquema,procedimientos,vistas,consultas,semillas}/`.
- **Sí:** al agregar un SP o vista, anotar explícitamente en el reporte final que hay que
  aplicarlo a mano a cualquier BD existente.
- **No:** correr `docker exec ... psql`, `psql`, ni ningún `CREATE` / `ALTER` / `DROP` /
  `INSERT` / `UPDATE` / `DELETE` contra `invoxa_db`.
- **No:** `python manage.py migrate` para cambiar el esquema. Django solo gestiona lo que ya
  tiene migrado; la fuente de verdad del esquema son los `.sql`.

## Alcance — estricto, solo lo pedido

Si un agente detecta un bug o una mejora fuera de lo que se le pidió: **lo reporta al final,
no lo toca**. Nada de refactors, renombres ni reorganizaciones de paso.

### Alcance solo-localhost — nada de despliegue externo

Los cambios deben aplicar únicamente al entorno local (localhost sobre HTTP). Nada dirigido
a un despliegue externo entra al código sin que se pida explícitamente: dominios, hosts,
HTTPS/TLS, cookies `Secure`, redirección SSL, HSTS, proxies inversos, etc. — **ni siquiera
desactivado o detrás de una bandera** (un `if` apagado por defecto sigue siendo código que no
aplica aquí). Si algo así aparece en un plan o una sesión, se documenta como **no aplicado**
en `Notas/ACTIVIDAD.md` y en `Backend/2-estructura-backend.md` (sección "Antes de publicar
Invoxa fuera de localhost"), que es la única fuente de esa configuración.

### Limitaciones conocidas — son decisiones, no bugs

No "arreglar" ninguna de estas sin que se pida explícitamente:

- **Autenticación propia, no `contrib.auth`.** No hay sesiones de Django ni tokens DRF; el
  frontend bloquea el acceso con `sessionStorage.invoxa_session`. No migrarlo a `contrib.auth`.
- **Credenciales en `.env`.** La configuración sensible (DB, SMTP, claves secretas) se carga
  desde `BackEnd/.env` vía `python-dotenv`. `.env.example` documenta las claves requeridas;
  `.env` no se versiona. Pauta normativa: no hardcodear credenciales nuevas en `settings.py`
  — al agregar una variable sensible nueva, agregarla también a `.env.example`. Si falta una
  clave en `.env`, Django truena con `KeyError` durante el import de `settings.py`.
- **Gaps de CFDI diferidos a propósito** (sin dedup por UUID, sin columnas folio/serie, CFDI
  multi-concepto colapsados en una línea sintética). No son bugs que arreglar. **No tocar la
  carga XML sin que se pida explícitamente.**
- **`core/tests.py` es un stub.** La ausencia de tests no es un descuido que haya que llenar
  sin pedirlo.
- **`DefaultRouter` vacío en `api/urls.py`.** Está ahí a propósito para uso futuro; no
  eliminarlo ni migrar las `APIView` a ViewSets.

## Dependencias y tooling — nada nuevo sin aprobación

- **No** `pip install` ni agregar líneas a `BackEnd/requirements.txt`.
- **No** linters, formatters, pre-commit, ni configuración de CI.
- **No** tests nuevos sin pedirlo (aunque se puedan escribir con `manage.py test`).
- **Excepción aprobada por el usuario: Graphify.** El paquete `graphifyy` (CLI `graphify`,
  instalado con `uv tool install graphifyy[sql]`) y su grafo `graphify-out/` son parte del
  flujo de trabajo. Los agentes pueden correr `graphify query/path/explain/affected/god-nodes`
  y `graphify update .`, y el hook post-commit de git regenera el grafo. **Corre 100% local,
  sin API key, sin costo**: nunca `graphify extract .` a secas ni `graphify label .` (sin key
  fallan); usar `graphify extract . --code-only` y `graphify cluster-only .` para regenerar.
  Ver `Estructura-de-trabajo/0-graphify.md`. Cualquier **otro** tooling se propone en el
  reporte final; la decisión es del usuario.
- **Excepción aprobada por el usuario: migración del frontend a React (2026-09-15).** El
  frontend vive en `FrontEnd/`, un proyecto **Vite + React en JavaScript** (NO TypeScript)
  gestionado con `npm`. Esta excepción **anula puntualmente** la regla "vanilla forever" —
  pero solo para lo explícitamente aprobado:
  - **Sí:** `npm install`/`package.json`/`package-lock.json` dentro de `FrontEnd/`, build step
    de Vite (`npm run dev`, `npm run build`).
  - **Sí, y solo estas librerías de terceros:** `react`, `react-dom`, `react-router-dom`
    (ruteo), `recharts` (gráficas). Cliente HTTP: `fetch` envuelto en un módulo propio —
    **no** instalar `axios`. Estilos: CSS portado del proyecto viejo — **no** instalar
    Tailwind ni CSS-in-JS.
  - **No, sigue prohibido sin pedirlo de nuevo:** cualquier otra dependencia npm (state
    managers, UI kits, utilidades como lodash/dayjs, testing libraries, linters/formatters),
    TypeScript, y **nada de esto en `BackEnd/`** — la excepción es solo para el frontend.
  - Alcance solo-localhost sigue aplicando igual dentro de `FrontEnd/` (ver sección de
    alcance más abajo): nada de dominios, HTTPS, cookies `Secure` ni configuración de
    despliegue externo.
  - Graphify sigue aprobado y corriendo igual sobre todo el repo, incluyendo `FrontEnd/`.

Todo lo anterior se **propone** en el reporte final; la decisión es del usuario.

## Convenciones que sí se respetan siempre

- **Idioma español.** Strings de UI, tablas/columnas de BD, comentarios e identificadores de
  Python van en español (`facturas`, `proveedor`, `contrasena`, `fecha_emision`). Código nuevo
  sigue esa convención, no la traduce.
- **Seguridad de contraseñas.** Se hashean con `django.contrib.auth.hashers` (`make_password`/`check_password`)
  vía `BackEnd/core/utils/contrasenas.py`, tanto en login como en cambios de contraseña. Soporta
  migración perezosa: cuentas legadas en texto plano se detectan y re-hashean en su siguiente
  login exitoso vía `es_hash_valido()`. **Importante:** se usan solo los hashers de `contrib.auth`,
  NO sus sesiones — la autenticación sigue siendo propia (ver "Autenticación propia" en limitaciones
  conocidas). Nunca migrar el sistema de sesiones a `contrib.auth`.
- **Backend: la lógica va en `services/`, no en `views/`.** Las views validan forma del
  request y traducen excepciones a HTTP. Cambiar comportamiento = tocar el service.
- **Registrar en los `__init__.py`.** Toda view o service nueva se reexporta desde
  `views/__init__.py` / `services/__init__.py` de su app; los imports se hacen desde la raíz
  del paquete.
- **Frontend (React, `FrontEnd/src/`): un componente/página = un archivo `.jsx`** (o una
  carpeta con su propio `index.jsx` si necesita subcomponentes/estilos propios), agrupado por
  responsabilidad: `paginas/<modulo>/` para pantallas de un módulo, `componentes/` para
  compartidos, `layout/` para el shell (header/sidemenu), `servicios/` para el cliente HTTP y
  endpoints, `contextos/`/`hooks/` para sesión y estado transversal. Rutas nuevas se agregan
  al árbol de `App.jsx` (react-router-dom).
- **Mensajes de commit** (cuando se pidan): prefijo `Add:` / `Update:` / `Fix:` + descripción
  en español, siguiendo el historial existente.

## Flujo entre agentes

```
planeador (opus 5)  →  ejecutor-backend (opus 4.8)  →  documentador (haiku 4.5)
                    →  ejecutor-frontend (sonnet 5) ↗
     ↑                                                    │
     └────────── .claude/Contexto/Notas/ ─────────────────┘
```

1. **planeador** diseña el plan y asigna cada paso al ejecutor del stack que toca. No edita
   código.
2. **ejecutor-backend** (pasos de `BackEnd/`) y **ejecutor-frontend** (pasos de `FrontEnd/`)
   implementan el plan.
3. **documentador** lee lo que cambió, actualiza `Backend/2-estructura-backend.md` y
   `Frontend/3-estructura-frontend.md` si la estructura cambió, y escribe un resumen en
   `.claude/Contexto/Notas/ACTIVIDAD.md` para que el planeador no tenga que releer código en
   la siguiente tarea.

El planeador y los ejecutores consultan el grafo de Graphify (`graphify-out/`) antes de
explorar código — ver `Estructura-de-trabajo/0-graphify.md`.

## Reporte final — siempre

Al terminar, todo agente reporta: archivos tocados, SQL pendiente de aplicar a mano,
supuestos que hizo, y lo que detectó pero **no** tocó por estar fuera de alcance. Si algo
falló, lo dice con la salida real — nunca reporta como hecho algo que no verificó.
