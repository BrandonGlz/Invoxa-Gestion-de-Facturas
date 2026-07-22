-- Vistas de la base de datos de movimientos, aplicadas sobre invoxa_movimientos_db.
-- Alimentan las pantallas del módulo Historial (KPIs + "Actividad reciente").

CREATE VIEW "VW_Historial_KPI" AS
SELECT
    COUNT(*) FILTER (WHERE tipo = 'REC') AS registrado,
    COUNT(*) FILTER (WHERE tipo = 'AUT') AS autorizado,
    COUNT(*) FILTER (WHERE tipo = 'REA') AS rechazado,
    COUNT(*) FILTER (WHERE tipo = 'PAG') AS pagado
FROM MOVIMIENTO_FACTURA;

CREATE VIEW "VW_Historial_Reciente" AS
SELECT
    num,
    tipo,
    titulo,
    descripcion,
    factura_num,
    'FA' || LPAD(factura_num::text, 3, '0') AS factura_folio,
    proveedor_nombre,
    usuario_num,
    usuario_nombre,
    fecha
FROM MOVIMIENTO_FACTURA
ORDER BY fecha DESC;
