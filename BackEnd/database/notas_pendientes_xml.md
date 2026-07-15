# Pendientes — Carga de facturas por XML (CFDI)

Este documento lista el trabajo **diferido** de la carga de facturas por XML. La fase
actual implementa **solo la carga manual** de un CFDI 4.0 contra las columnas
existentes de `FACTURA`. Lo de abajo NO está implementado todavía.

---

## 1. Columna `uuid` + deduplicación

**Qué falta:** agregar a `FACTURA` la columna `uuid CHAR(36) UNIQUE` (el folio fiscal
del CFDI, que vive en `cfdi:Complemento/tfd:TimbreFiscalDigital/@UUID`, no en el
comprobante raíz) y deduplicar por ese valor al cargar: si el UUID ya existe en la BD,
rechazar la carga con **HTTP 409**.

**Consecuencia actual (por qué importa):** como hoy **no existe** esa columna ni la
verificación, **se pueden cargar facturas duplicadas sin que el sistema lo detecte**.
El mismo CFDI subido dos veces genera dos registros distintos en `FACTURA`. Caso
concreto reproducible: `FacturasPruebas/A1001-duplicada.xml` es byte-idéntico a
`A1001.xml` (mismo UUID `A1B2C3D4-E5F6-4890-ABCD-EF1234567001`) y en esta fase ambos
se insertarían como facturas separadas. El UUID es la llave natural de deduplicación;
sin él no hay forma confiable de detectar el duplicado (folio+serie+RFC no es garantía).

---

## 2. Columnas `folio` y `serie`

**Qué falta:** agregar `folio VARCHAR` y `serie VARCHAR` a `FACTURA` y poblarlas desde
`cfdi:Comprobante/@Folio` y `@Serie`.

**Consecuencia actual:** hoy no se guardan; el folio/serie del comprobante fiscal
(ej. Serie `A`, Folio `1001`) se pierde y no puede mostrarse ni buscarse en la app.

---

## 3. Tabla `CONCEPTO` (1 factura → N conceptos)

**Qué falta:** una tabla hija `CONCEPTO` relacionada a `FACTURA` (uno a muchos) que
almacene cada línea del CFDI (`cfdi:Conceptos/cfdi:Concepto`): descripción, cantidad,
clave prod/serv, valor unitario, importe, impuestos por línea.

**Consecuencia actual (por qué importa):** aunque `FACTURA_CONCEPTO` ya existe como
tabla hija (1 factura → N conceptos, usada por el alta manual), la carga XML todavía
**colapsa todos los conceptos del CFDI en un solo renglón sintético** antes de
insertar: cuando un CFDI trae N>1 conceptos se guarda un único `CONCEPTO` con
`descripcion = "N conceptos"`, `cantidad = 1` y `precio_unitario = sub_total`; los
importes por concepto NO se conservan. Caso concreto: `FacturasPruebas/B2050.xml`
tiene 3 conceptos (hojas, bolígrafos, folders) que hoy colapsan a un solo renglón
"3 conceptos". Los totales globales (sub_total/iva/total) sí quedan correctos porque
se toman directo del XML; lo que se pierde es el desglose por concepto.

---

## 4. Ingesta automática por IMAP

**Qué falta:** un proceso (management command o job programado) que lea una bandeja de
correo por IMAP, extraiga los adjuntos XML y los procese automáticamente.

**Nota de diseño:** el servicio de carga (`carga_xml_facturas_svc.py`) se diseñó
**agnóstico al origen** — recibe los *bytes* del XML, no un `request` HTTP. Por eso la
ingesta IMAP debe **reusar el mismo servicio** (`registrar_factura_xml(xml_bytes)`) en
lugar de duplicar la lógica de parseo/validación/inserción. Hoy solo existe correo
saliente (`core/utils/mailer.py`, yagmail/SMTP); no hay lectura de bandeja.
