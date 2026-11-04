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

--Listado de la pantalla de Proveedores: nombre, rfc, primer correo de
--contacto, estado y cantidad de facturas asociadas.
SELECT
    p.num,
    p.nombre,
    p.rfc,
    (SELECT c.correo FROM contacto c WHERE c.proveedor = p.num ORDER BY c.num LIMIT 1) AS correo,
    ep.descripcion AS estado,
    COUNT(f.num) AS facturas
FROM proveedor p
INNER JOIN edo_proveedor ep ON ep.codigo = p.estado
LEFT JOIN factura f ON f.proveedor = p.num
GROUP BY p.num, p.nombre, p.rfc, ep.descripcion
ORDER BY p.num;

--KPIs de la pantalla de Proveedores
SELECT
    (SELECT COUNT(*) FROM factura) AS total_facturas,
    COUNT(*) AS total_proveedores,
    COUNT(*) FILTER (WHERE estado = 'HAB') AS habilitados,
    COUNT(*) FILTER (WHERE estado = 'DES') AS deshabilitados
FROM proveedor;

--Listado de la pantalla de Usuarios: nombre de usuario, nombre completo,
--correo, estado, rol y ultimo acceso (NULL si nunca ha iniciado sesion).
SELECT
    u.num,
    u.nombre AS usuario,
    p.nombre_pila || ' ' || p.prim_apell || ' ' || p.seg_apell AS nombre,
    p.correo,
    eu.descripcion AS estado,
    r.descripcion AS rol,
    u.ultimo_acceso
FROM usuario u
INNER JOIN persona p ON p.num = u.persona
INNER JOIN edo_usuario eu ON eu.codigo = u.estado
INNER JOIN rol r ON r.codigo = u.rol
ORDER BY u.num;

--KPIs de la pantalla de Usuarios (activos = ya inicio sesion al menos una vez)
SELECT
    COUNT(*) AS total_usuarios,
    COUNT(*) FILTER (WHERE ultimo_acceso IS NOT NULL) AS activos,
    COUNT(*) FILTER (WHERE estado = 'HAB') AS habilitados,
    COUNT(*) FILTER (WHERE estado = 'DES') AS deshabilitados
FROM usuario;
