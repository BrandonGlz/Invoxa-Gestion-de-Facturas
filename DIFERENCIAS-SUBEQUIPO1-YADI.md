# Diferencias entre `subequipo1` y `subequipo1-yadi`

Resumen de lo que trae `subequipo1-yadi` que todavía no está en `subequipo1`.

## Comprobante de pago (factura Autorizada -> Pagada)

- Asistente de 2 pasos para subir el comprobante de pago de una o varias
  facturas "Autorizadas" del mismo proveedor: paso 1 sube el archivo
  (imagen o PDF), paso 2 captura fecha/monto/cuenta y el checklist de
  facturas a cubrir (el monto debe cuadrar exacto con la suma seleccionada).
- Backend: `PagoService.registrar_pago` valida proveedor único, monto exacto
  y estado "Autorizada"; `PagoFacturaView` recibe multipart (archivo +
  lista de facturas). Nueva columna `archivo`/`archivo_tipo` en `COMP_PAGO`
  (migración `0002_comppago_archivo`).
- El comprobante guardado se puede ver/descargar después desde el modal
  "Ver factura", junto a PDF/XML (`descargar_comprobante_svc.py` +
  `DescargaComprobanteFacturaView`).

## Descarga de PDF/XML

- Nuevo endpoint `GET /api/facturas/<num>/descargar-pdf/`, mismo patrón que
  el ya existente de `descargar-xml`.
- Los chips PDF/XML del modal "Ver factura" ahora descargan su archivo al
  hacer click (antes eran solo visuales).
- El botón "descargar" de la fila de la tabla ahora descarga XML **y** PDF
  si la factura tiene ambos (antes solo intentaba XML, sin fijarse si
  existía).
- Fix de CSS: "Sin archivos cargados" ya no se mostraba de más cuando sí
  había archivos (un `display:block` pisaba el atributo `hidden`).

## Alta manual de factura

- El botón "Agregar en form" se movió de la barra de herramientas al
  interior del modal de "Cargar archivo XML/PDF" (cierra ese modal antes de
  abrir el del formulario, para no dejar dos overlays abiertos).
- Se agrega `FrontEnd/Js/Alertas.js` (toasts/confirmaciones propias en vez
  de `alert()`/`confirm()` nativos) y se corrige un import faltante en
  `facturas.js` que hacía que `mostrarToast` fallara en tiempo de ejecución.

## Ingesta de facturas XML por correo (IMAP) — sin terminar

- Avance parcial de la ingesta automática por correo, integrado tal cual
  estaba (sin historial propio): parseo/registro de XML pendientes de
  revisión (`ingesta_correo_svc.py`, `xml_pendientes_svc.py`), modelo
  `FacturaXmlPendiente` + migración, scheduler propio en la app `facturas`,
  endpoints y sección "Pendientes de revisión" en el frontend de facturas.
- **No está terminado ni probado end-to-end.** Ver
  `BackEnd/database/notas_pendientes_xml.md` para los gaps conocidos.

## Migración pendiente de esquema

- Se agrega la migración `0003_reporte_reporte_xlsx_usuario_ultimo_acceso_and_more`,
  que captura drift ya existente en `core/models.py` sin migración
  (`Reporte.reporte_xlsx`, `Usuario.ultimo_acceso`, `ProgramacionReporte`,
  `ProgramacionReporteProveedor`). Falta verificarla contra la base de datos
  real antes de correr `manage.py migrate` ahí, por si alguna de esas
  columnas/tablas ya existe vía SQL manual.

## Otros

- `.gitignore` ahora excluye `__pycache__/`, `*.pyc` y `.superpowers/`.
