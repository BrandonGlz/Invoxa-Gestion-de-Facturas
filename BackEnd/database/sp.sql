-- p_uuid: identificador único de la factura. Para carga manual (esta vía) no
-- proviene de un CFDI real; el servicio Python lo genera (uuid4) antes de
-- llamar al procedimiento, ya que la columna factura.uuid es UNIQUE NOT NULL.
-- precio_unitario/cantidad ya no se guardan en FACTURA: solo se usan aquí para
-- calcular sub_total/iva/total; el detalle de línea se inserta aparte en
-- FACTURA_CONCEPTO (ver SpFacturasService.insertar_factura_concepto).
CREATE OR REPLACE PROCEDURE sp_insertar_factura(
    p_uuid             CHAR(36),
    p_fecha_emision    DATE,
    p_precio_unitario  DECIMAL(10,2),
    p_cantidad         INTEGER,
    p_tasa_iva         DECIMAL(5,2),
    p_limite_pago      DATE,
    p_proveedor        INTEGER,
    OUT p_num          INTEGER,
    p_comprobante      INTEGER DEFAULT NULL,
    p_estado           VARCHAR(3) DEFAULT 'REC'
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_sub_total DECIMAL(10,2);
    v_iva       DECIMAL(10,2);
    v_total     DECIMAL(10,2);
BEGIN
    IF NOT EXISTS (SELECT 1 FROM proveedor WHERE num = p_proveedor) THEN
        RAISE EXCEPTION 'El proveedor % no existe', p_proveedor;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM edo_factura WHERE codigo = p_estado) THEN
        RAISE EXCEPTION 'El estado de factura % no es válido', p_estado;
    END IF;

    IF p_comprobante IS NOT NULL AND NOT EXISTS (SELECT 1 FROM comp_pago WHERE num = p_comprobante) THEN
        RAISE EXCEPTION 'El comprobante de pago % no existe', p_comprobante;
    END IF;

    IF p_cantidad <= 0 THEN
        RAISE EXCEPTION 'La cantidad debe ser mayor a 0';
    END IF;

    v_sub_total := p_precio_unitario * p_cantidad;
    v_iva       := ROUND(v_sub_total * p_tasa_iva, 2);
    v_total     := v_sub_total + v_iva;

    INSERT INTO factura (
        uuid, fecha_emision,
        total, sub_total, iva, limite_pago, estado, proveedor, comprobante
    ) VALUES (
        p_uuid, p_fecha_emision,
        v_total, v_sub_total, v_iva, p_limite_pago, p_estado, p_proveedor, p_comprobante
    )
    RETURNING num INTO p_num;

    INSERT INTO factura_proveedor (factura, proveedor)
    VALUES (p_num, p_proveedor);

    RAISE NOTICE 'Factura % insertada: sub_total=%, iva=%, total=%', p_num, v_sub_total, v_iva, v_total;
END;
$$;


-- Insercion de factura a partir de un CFDI (XML).
-- A diferencia de sp_insertar_factura, NO recalcula montos: inserta sub_total,
-- iva y total tal como vienen del comprobante. Guarda el XML crudo en factura_xml.
-- No maneja uuid/folio/serie (diferido; ver database/notas_pendientes_xml.md).
-- limite_pago se inserta NULL: la fecha limite de pago no se deriva en la carga
-- XML; un proceso aparte (config padre) la definira despues.
CREATE OR REPLACE PROCEDURE sp_insertar_factura_cfdi(
    p_descripcion      VARCHAR(50),
    p_fecha_emision    DATE,
    p_precio_unitario  DECIMAL(10,2),
    p_cantidad         INTEGER,
    p_sub_total        DECIMAL(10,2),
    p_iva              DECIMAL(10,2),
    p_total            DECIMAL(10,2),
    p_proveedor        INTEGER,
    p_factura_xml      BYTEA,
    OUT p_num          INTEGER,
    p_estado           VARCHAR(3) DEFAULT 'REC'
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM proveedor WHERE num = p_proveedor) THEN
        RAISE EXCEPTION 'El proveedor % no existe', p_proveedor;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM edo_factura WHERE codigo = p_estado) THEN
        RAISE EXCEPTION 'El estado de factura % no es válido', p_estado;
    END IF;

    INSERT INTO factura (
        descripcion, fecha_emision, precio_unitario, cantidad,
        total, sub_total, iva, limite_pago, estado, proveedor, factura_xml
    ) VALUES (
        p_descripcion, p_fecha_emision, p_precio_unitario, p_cantidad,
        p_total, p_sub_total, p_iva, NULL, p_estado, p_proveedor, p_factura_xml
    )
    RETURNING num INTO p_num;

    INSERT INTO factura_proveedor (factura, proveedor)
    VALUES (p_num, p_proveedor);

    RAISE NOTICE 'Factura CFDI % insertada: sub_total=%, iva=%, total=%', p_num, p_sub_total, p_iva, p_total;
END;
$$;