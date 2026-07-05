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
    f.codigo AS "Factura",
    p.nombre AS "Proveedor",
    f.fecha_emision AS "Fecha de emisión",
    f.total AS "Monto a pagar",
    f.limite_pago AS "Limite de pago",
    e.descripcion AS "Estado"
FROM FACTURA f
INNER JOIN PROVEEDOR p ON f.proveedor = p.num
INNER JOIN EDO_FACTURA e ON f.estado = e.codigo
ORDER BY f.codigo;
