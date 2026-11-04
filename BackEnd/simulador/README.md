# App `simulador` — herramienta de desarrollo

**Esto no es funcionalidad de negocio.** Es un banco de pruebas interno para ejercitar la
ingesta de facturas CFDI sin depender de que un proveedor real mande algo. No tiene
contraparte en el frontend de negocio y todo lo que hace es contra el entorno local.

Se documenta aquí justamente porque, vista desde la estructura de carpetas, es
indistinguible de una app de producción: tiene `views/`, `services/` y rutas registradas en
`api/urls.py` igual que `facturas` o `proveedores`.

## Qué hace

Fabrica CFDI 4.0 de prueba — válidos y **defectuosos a propósito** — y los mete por las dos
rutas de ingesta **reales**, sin atajos ni mocks:

1. **Inserción directa a BD** (`services/insertos_svc.py`) — replica lo que hace
   `facturas.services.ingesta_correo_svc` pero sin pasar por email. Cada XML se valida con
   `registrar_factura_xml()`, el mismo camino que usa la ingesta de verdad:
   - ~80% válidas → entran a `FACTURA` vía `sp_insertar_factura_cfdi`, con su movimiento en
     historial y su notificación `FACT_AUTO`.
   - ~20% mal hechas → el `CargaXmlError` real cae en `FACTURA_XML_PENDIENTE` con el mismo
     `motivo_error` y notificación `XML_PEN` que vería la ruta de correo.

   Corre en tandas sobre el `BackgroundScheduler` compartido de `core/scheduler.py`: entre 1 y
   30 facturas por tanda, con un desfase aleatorio de 1 a 10 minutos hasta la siguiente.

2. **Envío real por correo** (`services/correos_svc.py`) — manda los XML por SMTP al buzón de
   ingesta (`settings.GMAIL_INGESTA_USER`) para que el job `ingesta_correo_facturas` los lea
   por IMAP y los procese con sus reglas reales.

3. **Generación sin enviar** — deja los XML listos para descargar, para reenviarlos a mano
   desde una cuenta que **sí** sea contacto registrado de un proveedor y así probar la
   validación de remitente, caso que el envío automático no puede cubrir.

`services/xml_facturas_svc.py` es el generador de los CFDI: elige conceptos de un catálogo
local por giro del proveedor (papelería, tecnología, …) y aplica los defectos por perfil.

## Endpoints

Todos bajo `/api/simulador/`, registrados en `api/urls.py` y restringidos a **rol ADM**:

| Método | Ruta | Qué hace |
|---|---|---|
| POST | `iniciar/` | Arranca el ciclo automático de insertos |
| POST | `detener/` | Lo detiene |
| GET | `estado/` | Activo, contadores y próxima tanda |
| GET | `registros/insertos/` | Log de insertos (`?desde=<num>` para búsqueda incremental) |
| GET | `registros/correos/` | Log de correos enviados |
| POST | `correos/enviar/` | Genera N XML (1-20) y los envía por correo real |
| POST | `correos/generar/` | Genera N XML sin enviarlos |
| GET | `correos/<num>/descargar/` | Descarga el XML generado |
| GET | `sesion/` | Datos de sesión del simulador |

Los logs viven **en memoria** (`deque` con tope: 500 insertos, 200 correos), no en BD: se
pierden al reiniciar el proceso, y es a propósito.

## Ojo al usarlo

- **Escribe en la BD real** del entorno donde corra: mete facturas, movimientos de historial y
  notificaciones de verdad. No lo enciendas contra datos que te importen.
- **Manda correo de verdad** por SMTP con las credenciales del `.env`.
- Si quieres el sistema sin él, basta con sacar `'simulador'` de `INSTALLED_APPS`
  (`django_invoxa/settings/base.py`) y su bloque de `path()` de `api/urls.py`. Hoy se deja
  activo a propósito.
