-- =====================================================================
-- 1. Practica de Manipulación
-- =====================================================================

-- =====================================================================
-- *Insercion
-- =====================================================================

-- Registro de nuevos datos.
INSERT INTO CONCEPTO (descripcion)
VALUES ('PRACTICA Hojas blancas tamaño carta');

SELECT * FROM CONCEPTO
WHERE descripcion = 'PRACTICA Hojas blancas tamaño carta';


-- Modificación de datos
UPDATE CONCEPTO
SET descripcion = 'PRACTICA Hojas blancas tamaño oficio'
WHERE descripcion = 'PRACTICA Hojas blancas tamaño carta';

SELECT * FROM CONCEPTO
WHERE descripcion LIKE 'PRACTICA Hojas blancas%';


-- Eliminación de datos
DELETE FROM CONCEPTO
WHERE descripcion = 'PRACTICA Hojas blancas tamaño oficio';

SELECT * FROM CONCEPTO
WHERE descripcion LIKE 'PRACTICA Hojas blancas%';


-- =====================================================================
-- *Consulta Avanzada
-- =====================================================================

-- Filtro
SELECT num, fecha_emision, total, estado
FROM FACTURA
WHERE estado IN ('AUT', 'PAG')
  AND total > 1000;


-- Orden
SELECT num, fecha_emision, total
FROM FACTURA
ORDER BY total DESC;


-- Agrupamiento
SELECT estado,
       COUNT(*)   AS cantidad_facturas,
       SUM(total) AS monto_total
FROM FACTURA
GROUP BY estado;


-- Union de datos de distintas tablas mediante un JOIN
SELECT f.num          AS factura,
       f.fecha_emision,
       p.nombre       AS proveedor,
       ef.descripcion AS estado,
       f.total
FROM FACTURA f
INNER JOIN PROVEEDOR   p  ON p.num     = f.proveedor
INNER JOIN EDO_FACTURA ef ON ef.codigo = f.estado;


-- =====================================================================
-- *Vista Personalizada
-- =====================================================================
CREATE OR REPLACE VIEW "VW_Practica_Resumen_Proveedor" AS
SELECT p.nombre                  AS proveedor,
       COUNT(f.num)              AS total_facturas,
       COALESCE(SUM(f.total), 0) AS monto_facturado
FROM PROVEEDOR p
LEFT JOIN FACTURA f ON f.proveedor = p.num
GROUP BY p.nombre;

SELECT table_name
FROM information_schema.views
WHERE table_name = 'VW_Practica_Resumen_Proveedor';

SELECT * FROM "VW_Practica_Resumen_Proveedor";
