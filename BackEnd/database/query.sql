--Validacion de credenciales
SELECT num 
FROM USUARIO 
WHERE nombre = 'JHernandez' AND contraseña = 'invoxa1' AND estado = 'HAB';

--Validacion de codigo
SELECT num 
FROM PERSONA
WHERE correo = '0323105925@ut-tijuana.edu.mx';

--Obtener id de usuario por id de persona
SELECT p.num, u.num AS num_usuario, p.correo, u.nombre
FROM PERSONA p
INNER JOIN USUARIO u ON p.num = u.persona;

--Validacion de cambios
SELECT * FROM USUARIO;

--Facturas 

SELECT
    f.num AS "Factura",
    p.nombre AS "Proveedor",
    f.fecha_emision AS "Fecha de emisión",
    f.total AS "Monto a pagar",
    f.limite_pago AS "Limite de pago",
    e.descripcion AS "Estado"
FROM FACTURA f
INNER JOIN PROVEEDOR p ON f.proveedor = p.num
INNER JOIN EDO_FACTURA e ON f.estado = e.codigo
ORDER BY f.num;

--Detalle para el reporte .xlsx (factura + proveedor + sucursal + concepto)
SELECT
    f.num                 AS id_factura,
    p.nombre              AS proveedor,
    p.rfc                 AS rfc_proveedor,
    s.rfc                 AS rfc_sucursal,
    f.fecha_emision,

    c.descripcion         AS concepto,
    fc.cantidad,
    fc.precio_unitario,
    fc.subtotal           AS concepto_subtotal,
    f.sub_total,
    f.iva,
    f.total,

    f.limite_pago          AS fecha_limite,
    ef.descripcion         AS estado
FROM FACTURA f
INNER JOIN PROVEEDOR p         ON p.num = f.proveedor
INNER JOIN EDO_FACTURA ef      ON ef.codigo = f.estado
LEFT JOIN SUCURSAL s           ON s.num = p.sucursal
INNER JOIN FACTURA_CONCEPTO fc ON fc.factura = f.num
INNER JOIN CONCEPTO c          ON c.num = fc.concepto
WHERE f.fecha_emision BETWEEN '2026-06-01' AND '2026-06-30'
  AND f.proveedor IN (1, 2, 3)
ORDER BY f.num, fc.num;
