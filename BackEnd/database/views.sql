CREATE VIEW "VW_Dashboard_KPI" AS
SELECT 
    COUNT(num) AS total_facturas,
    COUNT(num) FILTER (WHERE estado = 'PEN') AS facturas_pendientes,
    COUNT(num) FILTER (WHERE estado = 'PAG') AS facturas_pagadas,
    COALESCE(SUM(total) FILTER (WHERE estado = 'PAG'), 0.00) AS dinero_invertido
FROM FACTURA;

CREATE VIEW "VW_Grafica_Barras" AS
SELECT 
    to_char("fecha_emision", 'FMMonth') AS mes, 
    COUNT(num) AS cantidad_facturas 
FROM FACTURA 
GROUP BY to_char("fecha_emision", 'FMMonth'), EXTRACT(MONTH FROM "fecha_emision")
ORDER BY EXTRACT(MONTH FROM "fecha_emision");

CREATE VIEW "VW_Grafica_Pastel" AS
SELECT 
    e.descripcion AS estado_factura, 
    COUNT(f.num) AS cantidad_facturas
FROM FACTURA f
INNER JOIN EDO_FACTURA e ON f.estado = e.codigo
GROUP BY e.descripcion;

CREATE VIEW "VW_Facturas" AS
SELECT
    f.num AS Factura,
    p.nombre AS Proveedor,
    f.fecha_emision AS "Fecha de emisión",
    f.total AS "Monto a pagar",
    f.limite_pago AS "Limite de pago",
    e.descripcion AS Estado
FROM FACTURA f
INNER JOIN PROVEEDOR p ON f.proveedor = p.num
INNER JOIN EDO_FACTURA e ON f.estado = e.codigo
ORDER BY f.num;

CREATE VIEW "VW_Proveedores_List" AS
SELECT
    num AS Numero_proveedor,
    nombre AS nombre_proveedor
FROM PROVEEDOR 
WHERE estado = 'HAB'