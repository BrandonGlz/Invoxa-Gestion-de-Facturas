"""
App `simulador` — HERRAMIENTA DE DESARROLLO, no funcionalidad de negocio.

Genera tráfico de facturas falso contra el sistema real para poder probar la
ingesta de CFDI sin depender de que un proveedor mande algo: fabrica XMLs CFDI
4.0 (válidos y defectuosos a propósito) y los mete por las dos rutas reales de
ingesta, la directa a BD y la de correo por IMAP.

No tiene contraparte en el frontend de negocio y sus 9 endpoints
(`/api/simulador/...`) están restringidos a rol ADM. Detalle completo en
`simulador/README.md`.
"""
