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


-- Insercion de factura a partir de un CFDI (XML). No recalcula montos:
-- inserta sub_total/iva/total tal como vienen del comprobante.
CREATE OR REPLACE PROCEDURE sp_insertar_factura_cfdi(
    p_uuid             CHAR(36),
    p_fecha_emision    DATE,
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
        uuid, fecha_emision,
        total, sub_total, iva, limite_pago, estado, proveedor, factura_xml
    ) VALUES (
        p_uuid, p_fecha_emision,
        p_total, p_sub_total, p_iva, NULL, p_estado, p_proveedor, p_factura_xml
    )
    RETURNING num INTO p_num;

    INSERT INTO factura_proveedor (factura, proveedor)
    VALUES (p_num, p_proveedor);

    RAISE NOTICE 'Factura CFDI % insertada: sub_total=%, iva=%, total=%', p_num, p_sub_total, p_iva, p_total;
END;
$$;


-- Actualiza los datos personales (PERSONA) del usuario logueado, para la
-- pantalla "Mi perfil" del frontend. Se identifica por el num de USUARIO (no
-- el de PERSONA) porque es lo único que el frontend tiene disponible en la
-- sesión (ver sessionStorage.invoxa_session).
CREATE OR REPLACE PROCEDURE sp_actualizar_persona(
    p_num_usuario      INTEGER,
    p_nombre_pila      VARCHAR(20),
    p_prim_apell       VARCHAR(20),
    p_seg_apell        VARCHAR(20),
    p_correo           VARCHAR(50),
    OUT p_num_persona  INTEGER
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM usuario WHERE num = p_num_usuario) THEN
        RAISE EXCEPTION 'El usuario % no existe', p_num_usuario;
    END IF;

    UPDATE persona
    SET nombre_pila = p_nombre_pila,
        prim_apell  = p_prim_apell,
        seg_apell   = p_seg_apell,
        correo      = p_correo
    FROM usuario
    WHERE usuario.persona = persona.num
      AND usuario.num = p_num_usuario
    RETURNING persona.num INTO p_num_persona;
END;
$$;


-- Cambia la contraseña desde "Mi perfil": a diferencia de
-- sp_actualizar_contrasena_perfil... (recuperación por correo, que no valida
-- contraseña previa porque el usuario no la recuerda), aquí sí se exige la
-- contraseña actual como confirmación de identidad. p_actualizado sale FALSE
-- (sin excepción) si la contraseña actual no coincide, para que el service
-- Python lo traduzca a un 401 en vez de un 500.
CREATE OR REPLACE PROCEDURE sp_actualizar_contrasena_perfil(
    p_num_usuario        INTEGER,
    p_contrasena_actual  VARCHAR(20),
    p_contrasena_nueva   VARCHAR(20),
    OUT p_actualizado    BOOLEAN
)
LANGUAGE plpgsql
AS $$
BEGIN
    p_actualizado := FALSE;

    IF NOT EXISTS (
        SELECT 1 FROM usuario
        WHERE num = p_num_usuario AND "contraseña" = p_contrasena_actual
    ) THEN
        RETURN;
    END IF;

    UPDATE usuario
    SET "contraseña" = p_contrasena_nueva
    WHERE num = p_num_usuario;

    p_actualizado := TRUE;
END;
$$;