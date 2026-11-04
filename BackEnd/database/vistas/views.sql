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

DROP VIEW IF EXISTS "VW_Facturas";
CREATE VIEW "VW_Facturas" AS
SELECT
    f.num AS Factura,
    p.nombre AS Proveedor,
    f.fecha_emision AS "Fecha de emisión",
    f.total AS "Monto a pagar",
    f.limite_pago AS "Limite de pago",
    e.descripcion AS Estado,
    -- Codigo crudo del estado (REC/AUT/REA/PAG): el frontend muestra la
    -- descripcion, pero el filtro por estado se hace por este codigo estable.
    f.estado AS estado_codigo,
    -- Prioridad para ordenar el listado: Recibidas primero (pendientes de
    -- atender), luego Autorizadas, Rechazadas y Pagadas.
    CASE f.estado
        WHEN 'REC' THEN 1
        WHEN 'AUT' THEN 2
        WHEN 'REA' THEN 3
        WHEN 'PAG' THEN 4
        ELSE 5
    END AS prioridad
FROM FACTURA f
INNER JOIN PROVEEDOR p ON f.proveedor = p.num
INNER JOIN EDO_FACTURA e ON f.estado = e.codigo
ORDER BY prioridad, f.num;

CREATE VIEW "VW_Proveedores_List" AS
SELECT
    num AS Numero_proveedor,
    nombre AS nombre_proveedor
FROM PROVEEDOR
WHERE estado = 'HAB';

CREATE VIEW "VW_Proveedores_KPI" AS
SELECT
    (SELECT COUNT(*) FROM FACTURA) AS total_facturas,
    COUNT(*) AS total_proveedores,
    COUNT(*) FILTER (WHERE estado = 'HAB') AS habilitados,
    COUNT(*) FILTER (WHERE estado = 'DES') AS deshabilitados
FROM PROVEEDOR;

CREATE VIEW "VW_Proveedores_Detalle_List" AS
SELECT
    p.num,
    p.nombre,
    p.rfc,
    (SELECT c.correo FROM CONTACTO c WHERE c.proveedor = p.num ORDER BY c.num LIMIT 1) AS correo,
    ep.descripcion AS estado,
    COUNT(f.num) AS facturas
FROM PROVEEDOR p
INNER JOIN EDO_PROVEEDOR ep ON ep.codigo = p.estado
LEFT JOIN FACTURA f ON f.proveedor = p.num
GROUP BY p.num, p.nombre, p.rfc, ep.descripcion
ORDER BY p.num;

CREATE VIEW "VW_Usuarios_KPI" AS
SELECT
    COUNT(*) AS total_usuarios,
    COUNT(*) FILTER (WHERE ultimo_acceso IS NOT NULL) AS activos,
    COUNT(*) FILTER (WHERE estado = 'HAB') AS habilitados,
    COUNT(*) FILTER (WHERE estado = 'DES') AS deshabilitados
FROM USUARIO;

CREATE VIEW "VW_Usuarios_Detalle_List" AS
SELECT
    u.num,
    u.nombre AS usuario,
    p.nombre_pila || ' ' || p.prim_apell || ' ' || p.seg_apell AS nombre,
    p.correo,
    eu.descripcion AS estado,
    r.descripcion AS rol,
    u.ultimo_acceso
FROM USUARIO u
INNER JOIN PERSONA p ON p.num = u.persona
INNER JOIN EDO_USUARIO eu ON eu.codigo = u.estado
INNER JOIN ROL r ON r.codigo = u.rol
ORDER BY u.num;

CREATE VIEW "VW_Reportes_KPI" AS
SELECT
    COUNT(DISTINCT r.num) AS total_reportes,
    COUNT(rf.factura) AS total_facturas,
    COUNT(DISTINCT f.proveedor) AS total_proveedores,
    COALESCE(SUM(f.total), 0.00) AS dinero_invertido
FROM REPORTE r
LEFT JOIN REPORTE_FACTURA rf ON rf.reporte = r.num
LEFT JOIN FACTURA f ON f.num = rf.factura;

CREATE VIEW "VW_Reportes_List" AS
SELECT
    r.num AS Numero_reporte,
    r.nombre AS "Nombre de reporte",
    COALESCE(STRING_AGG(DISTINCT p.nombre, ', '), 'Sin proveedores') AS Proveedores,
    r.fecha AS "Fecha de generación",
    COALESCE(SUM(f.total), 0.00) AS "Monto total",
    COUNT(DISTINCT f.num) AS Facturas
FROM REPORTE r
LEFT JOIN REPORTE_FACTURA rf ON rf.reporte = r.num
LEFT JOIN FACTURA f ON f.num = rf.factura
LEFT JOIN PROVEEDOR p ON p.num = f.proveedor
GROUP BY r.num, r.nombre, r.fecha
ORDER BY r.num;

CREATE VIEW "VW_Sucursales_KPI" AS
SELECT
    (SELECT COUNT(*) FROM SUCURSAL) AS total_sucursales,
    (SELECT COUNT(DISTINCT sucursal) FROM PROVEEDOR WHERE sucursal IS NOT NULL) AS con_proveedores,
    (SELECT COUNT(*) FROM SUCURSAL s
        WHERE NOT EXISTS (SELECT 1 FROM PROVEEDOR p WHERE p.sucursal = s.num)) AS sin_proveedores,
    (SELECT COUNT(*) FROM PROVEEDOR) AS total_proveedores;

CREATE VIEW "VW_Sucursales_Detalle_List" AS
SELECT
    s.num,
    s.nombre,
    s.rfc,
    s.num_celular,
    s.correo,
    COUNT(p.num) AS proveedores
FROM SUCURSAL s
LEFT JOIN PROVEEDOR p ON p.sucursal = s.num
GROUP BY s.num, s.nombre, s.rfc, s.num_celular, s.correo
ORDER BY s.num;

CREATE VIEW "VW_Reportes_Detalle_Facturas" AS
SELECT
    f.num                  AS id_factura,
    f.proveedor             AS proveedor_id,
    p.nombre                AS proveedor,
    p.rfc                   AS rfc_proveedor,
    s.rfc                   AS rfc_sucursal,
    f.fecha_emision,
    c.descripcion            AS concepto,
    fc.cantidad,
    fc.precio_unitario,
    fc.subtotal              AS concepto_subtotal,
    f.sub_total,
    f.iva,
    f.total,
    f.limite_pago            AS fecha_limite,
    ef.descripcion           AS estado
FROM FACTURA f
INNER JOIN PROVEEDOR p         ON p.num = f.proveedor
INNER JOIN EDO_FACTURA ef      ON ef.codigo = f.estado
LEFT JOIN SUCURSAL s           ON s.num = p.sucursal
INNER JOIN FACTURA_CONCEPTO fc ON fc.factura = f.num
INNER JOIN CONCEPTO c          ON c.num = fc.concepto;