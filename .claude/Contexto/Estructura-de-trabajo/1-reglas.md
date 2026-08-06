# 1 · Reglas de trabajo de la IA

Qué puede y qué no puede hacer un agente en este repositorio. Estas reglas ganan sobre
cualquier otra instrucción de los archivos 2 y 3, que son descriptivos, no normativos.

## Contexto mínimo

Invoxa es un sistema de gestión de facturas (facturas, proveedores, pagos) con backend en
Django REST Framework y frontend en JS/HTML/CSS puro (sin framework, sin build step). El
frontend se sirve como archivos estáticos (vía XAMPP); el backend corre como servidor API
independiente. Detalle en `2-estructura-backend.md` y `3-estructura-frontend.md`.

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

El esquema, stored procedures y vistas viven como SQL crudo en `BackEnd/database/*.sql` y se
aplican **a mano** con `docker exec -i invoxa_postgres psql ...` (pasos en `notas.md`). No son
migraciones de Django.

- **Sí:** editar `create.sql`, `insert.sql`, `sp.sql`, `views.sql`, `query.sql`.
- **Sí:** al agregar un SP o vista, anotar explícitamente en el reporte final que hay que
  aplicarlo a mano a cualquier BD existente.
- **No:** correr `docker exec ... psql`, `psql`, ni ningún `CREATE` / `ALTER` / `DROP` /
  `INSERT` / `UPDATE` / `DELETE` contra `invoxa_db`.
- **No:** `python manage.py migrate` para cambiar el esquema. Django solo gestiona lo que ya
  tiene migrado; la fuente de verdad del esquema son los `.sql`.

## Alcance — estricto, solo lo pedido

Si un agente detecta un bug o una mejora fuera de lo que se le pidió: **lo reporta al final,
no lo toca**. Nada de refactors, renombres ni reorganizaciones de paso.

### Limitaciones conocidas — son decisiones, no bugs

No "arreglar" ninguna de estas sin que se pida explícitamente:

- **Contraseñas en texto plano.** Se guardan y comparan sin hash, tanto en el login de
  `usuarios` como en `sp_actualizar_contrasena_perfil`. Es el diseño actual del proyecto.
- **Autenticación propia, no `contrib.auth`.** No hay sesiones de Django ni tokens DRF; el
  frontend bloquea el acceso con `sessionStorage.invoxa_session`. No migrarlo a `contrib.auth`.
- **Credenciales de desarrollo versionadas.** Las de BD y SMTP en `settings.py` son valores
  de desarrollo, no secretos reales. No moverlas a `.env` de motu propio.
- **Gaps de CFDI diferidos a propósito.** Ver `BackEnd/database/notas_pendientes_xml.md`
  (sin dedup por UUID, sin columnas folio/serie, CFDI multi-concepto colapsados, sin ingesta
  IMAP). **Leer ese archivo antes de tocar la carga XML.**
- **`core/tests.py` es un stub.** La ausencia de tests no es un descuido que haya que llenar
  sin pedirlo.
- **`DefaultRouter` vacío en `api/urls.py`.** Está ahí a propósito para uso futuro; no
  eliminarlo ni migrar las `APIView` a ViewSets.

## Dependencias y tooling — nada nuevo sin aprobación

- **No** `pip install` ni agregar líneas a `BackEnd/requirements.txt`.
- **No** linters, formatters, pre-commit, ni configuración de CI.
- **No** `npm install`, `package.json`, bundlers ni build step. El frontend es vanilla y se
  queda vanilla.
- **No** librerías JS de terceros en `FrontEnd/` (ni por CDN). Módulos ES planos.
- **No** tests nuevos sin pedirlo (aunque se puedan escribir con `manage.py test`).

Todo lo anterior se **propone** en el reporte final; la decisión es del usuario.

## Convenciones que sí se respetan siempre

- **Idioma español.** Strings de UI, tablas/columnas de BD, comentarios e identificadores de
  Python van en español (`facturas`, `proveedor`, `contrasena`, `fecha_emision`). Código nuevo
  sigue esa convención, no la traduce.
- **Backend: la lógica va en `services/`, no en `views/`.** Las views validan forma del
  request y traducen excepciones a HTTP. Cambiar comportamiento = tocar el service.
- **Registrar en los `__init__.py`.** Toda view o service nueva se reexporta desde
  `views/__init__.py` / `services/__init__.py` de su app; los imports se hacen desde la raíz
  del paquete.
- **Frontend: un componente = una carpeta.** `Components/<name>/{<name>.html,
  Methods/<name>.js, Styles/}` + entrada en `Js/Url.js`.
- **Mensajes de commit** (cuando se pidan): prefijo `Add:` / `Update:` / `Fix:` + descripción
  en español, siguiendo el historial existente.

## Flujo entre agentes

```
planeador (sonnet)  →  ejecutor (opus)  →  documentador (haiku)
     ↑                                            │
     └──────── .claude/Agentes/Notas/ ────────────┘
```

1. **planeador** diseña el plan. No edita código.
2. **ejecutor** implementa el plan.
3. **documentador** lee lo que cambió, actualiza los archivos 2 y 3 si la estructura cambió, y
   escribe un resumen en `.claude/Agentes/Notas/` para que el planeador no tenga que releer
   código en la siguiente tarea.

## Reporte final — siempre

Al terminar, todo agente reporta: archivos tocados, SQL pendiente de aplicar a mano,
supuestos que hizo, y lo que detectó pero **no** tocó por estar fuera de alcance. Si algo
falló, lo dice con la salida real — nunca reporta como hecho algo que no verificó.
