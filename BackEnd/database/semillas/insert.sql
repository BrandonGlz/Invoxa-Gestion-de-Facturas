-- Active: 1783202345114@@127.0.0.1@5432@invoxa
-- Estados
INSERT INTO EDO_USUARIO (codigo, descripcion) VALUES 
('HAB', 'Habilitado'), 
('DES', 'Deshabilitado');

INSERT INTO EDO_PROVEEDOR (codigo, descripcion) VALUES 
('HAB', 'Habilitado'), 
('DES', 'Deshabilitado');

INSERT INTO EDO_FACTURA (codigo, descripcion) VALUES 
('REC', 'Recibida'), 
('AUT', 'Autorizada'), 
('PEN', 'Pendiente de pago'), 
('PAG', 'Pagada'), 
('REA', 'Rechazada'), 
('VEN', 'Vencida');

-- Roles
INSERT INTO ROL (codigo, descripcion) VALUES 
('ADM', 'Administrador'), 
('GGL', 'Gerente general'), 
('GDA', 'Gerente de area'), 
('CPP', 'Cuentas por pagar');

-- Personas
INSERT INTO PERSONA (nombre_pila, prim_apell, seg_apell, correo) VALUES 
('Brandon', 'Gonzalez', 'Gonzalez', '0323105925@ut-tijuana.edu.mx'),
('Yadira', 'Salazar', 'Urtuzuastegui', '0323105871@ut-tijuana.edu.mx'),
('Irvin', 'Arce', 'Llamas', '0322103670@ut-tijuana.edu.mx'),
('Armando', 'Diaz', 'Juarez', '0323105846@ut-tijuana.edu.mx'),
('Elizabeth', 'Valdez', 'Anaya', '0322103834@ut-tijuana.edu.mx');

-- Comprobantes de pago
INSERT INTO COMP_PAGO (fecha, monto_pagado, cuenta, archivo, archivo_tipo) VALUES
('2026-06-14', 3240, '1234567890123456', decode('255044462d312e34', 'hex'), 'application/pdf'),
('2026-06-20', 890.40, '6549873210987654', decode('255044462d312e34', 'hex'), 'application/pdf');

-- Sucursales (sin columna codigo, esa no existe en la tabla)
INSERT INTO SUCURSAL (nombre, rfc, num_celular, correo) VALUES 
('Florido', 'FLO32139U0F', '6633332922', 'sucursal.flo@gmail.com'),
('Laurel', 'LAU321903HF', '6633338976', 'sucursal.lau@gmail.com');

-- Usuarios
INSERT INTO USUARIO (nombre, contraseña, persona, estado, rol) VALUES 
('BGonzalez', 'invoxa', 1, 'HAB', 'ADM'),
('YSalazar', 'invoxa', 2, 'HAB', 'ADM'),
('IArce', 'invoxa', 3, 'HAB', 'ADM'),
('ADiaz', 'invoxa', 4, 'HAB', 'ADM'),
('EValdez', 'invoxa', 5, 'HAB', 'ADM');

-- Conceptos (catálogo)
INSERT INTO CONCEPTO (descripcion) VALUES
('Mobiliario de oficina'),
('Papeleria'),
('Servicio de limpieza'),
('Equipo de computo'),
('Consultoria');

-- Proveedores
-- RFC coincide con el Emisor de los CFDI de prueba (FacturasPruebas/) para permitir la carga XML end-to-end.
INSERT INTO PROVEEDOR (nombre, rfc, usuario, estado, sucursal) VALUES
('Suministros Norte', 'SIN180203QX4', 2, 'HAB', 1),
('Papeleria Tijuana', 'PCT150612HT8', 2, 'HAB', 2),
('Limpieza Profesional', 'SLP191105KM2', 2, 'HAB', 1),
('Tecnologia del Pacifico', 'TDP170822LR5', 2, 'HAB', 2);

-- Contactos
INSERT INTO CONTACTO (correo, proveedor) VALUES
('contacto.suministrosnorte@gmail.com', 1),
('ventas.papeleriatijuana@gmail.com', 2),
('contacto.limpiezaprof@gmail.com', 3),
('ventas.tecnopacifico@gmail.com', 4);

-- Facturas (solo datos generales, sin conceptos ni cantidades)
INSERT INTO FACTURA (uuid, fecha_emision, total, sub_total, iva, limite_pago, estado, proveedor, factura_pdf, factura_xml, comprobante) VALUES 
('a1e6f2b0-1234-4c5d-8e9f-000000000001', '2026-06-14', 3132.00, 2900.00, 232.00, '2026-06-28', 'REC', 1, NULL, NULL, NULL),
('a1e6f2b0-1234-4c5d-8e9f-000000000002', '2026-06-14', 3240.00, 3000.00, 240.00, '2026-06-28', 'PAG', 2, NULL, NULL, 1),
('a1e6f2b0-1234-4c5d-8e9f-000000000003', '2026-06-20', 890.40, 824.44, 65.96, '2026-07-04', 'AUT', 3, NULL, NULL, 2);

-- Reportes
INSERT INTO REPORTE (nombre, fecha, usuario) VALUES 
('Reporte_prueba_2026', '2026-06-14', 1),
('Reporte_junio_2026', '2026-06-30', 2);

-- Relaciones muchos a muchos
INSERT INTO FACTURA_PROVEEDOR (factura, proveedor) VALUES 
(1, 1),
(2, 2),
(3, 3);

INSERT INTO REPORTE_FACTURA (reporte, factura) VALUES 
(1, 1), 
(1, 2),
(2, 3);

INSERT INTO FACTURA_CONCEPTO (factura, concepto, cantidad, precio_unitario, subtotal) VALUES
(1, 1, 6, 200.00, 1200.00),
(1, 4, 2, 850.00, 1700.00),
(2, 1, 2, 1500.00, 3000.00),
(3, 3, 1, 500.00, 500.00),
(3, 2, 4, 45.11, 180.44),
(3, 5, 1, 144.00, 144.00);

-- Configuracion del sistema (renglon unico). dia_corte y max_antiguedad_dias
-- arrancan en NULL: el dia de corte se resuelve dinamicamente al ultimo dia del
-- mes actual mientras nadie lo fije a un dia concreto.
INSERT INTO CONFIGURACION_SISTEMA
    (razon_social, rfc, celular, correo, moneda, plazo_pago_dias, dia_corte, max_antiguedad_dias)
VALUES
    ('Invoxa Soluciones S.A. de C.V.', 'ISO260115AB3', '6641234567',
     'Contacto.invoxa@gmail.com', 'MXN', 30, NULL, NULL);