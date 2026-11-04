-- Esquema de la base de datos dedicada a movimientos de facturas (bitácora que
-- alimenta "Actividad reciente" del módulo Historial). Vive en su propio
-- contenedor Postgres (invoxa_postgres_movimientos, ver
-- ../docker-compose.movimientos.yml), separado de invoxa_db -- por eso esta
-- tabla NO tiene llaves foráneas hacia FACTURA/PROVEEDOR/USUARIO: son
-- referencias lógicas a números de esa otra base, no verificables con FK real
-- entre dos bases de datos distintas. Los datos de proveedor/usuario se
-- desnormalizan (se guarda el nombre, no solo el id) para poder pintar la
-- actividad reciente sin tener que cruzar bases de datos en cada consulta.

CREATE TABLE MOVIMIENTO_FACTURA(
    num SERIAL PRIMARY KEY,
    tipo VARCHAR(3) NOT NULL,              -- mismos codigos que EDO_FACTURA en invoxa_db: REC, AUT, REA, PAG
    titulo VARCHAR(60) NOT NULL,           -- "Factura recibida", "Autorización de factura", ...
    descripcion VARCHAR(150) NOT NULL,     -- detalle del movimiento puntual
    factura_num INTEGER NOT NULL,          -- FACTURA.num en invoxa_db (referencia lógica)
    proveedor_nombre VARCHAR(50) NOT NULL, -- PROVEEDOR.nombre en invoxa_db, desnormalizado
    usuario_num INTEGER NULL,              -- USUARIO.num en invoxa_db; NULL si lo disparó el sistema (sin sesión)
    usuario_nombre VARCHAR(50) NOT NULL,   -- nombre de persona resuelto al momento del movimiento, o 'Sistema'
    fecha TIMESTAMP NOT NULL DEFAULT NOW()
);
