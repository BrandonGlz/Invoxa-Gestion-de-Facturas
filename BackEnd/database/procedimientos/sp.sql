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
    v_sub_total   DECIMAL(10,2);
    v_iva         DECIMAL(10,2);
    v_total       DECIMAL(10,2);
    v_limite_pago DATE;
    v_plazo_dias  INT;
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

    -- Si no se captura fecha limite de pago, se calcula con el plazo global de
    -- CONFIGURACION_SISTEMA (30 dias como respaldo si la tabla estuviera vacia).
    v_limite_pago := p_limite_pago;
    IF v_limite_pago IS NULL THEN
        SELECT plazo_pago_dias INTO v_plazo_dias FROM configuracion_sistema ORDER BY num LIMIT 1;
        v_limite_pago := p_fecha_emision + COALESCE(v_plazo_dias, 30);
    END IF;

    INSERT INTO factura (
        uuid, fecha_emision,
        total, sub_total, iva, limite_pago, estado, proveedor, comprobante
    ) VALUES (
        p_uuid, p_fecha_emision,
        v_total, v_sub_total, v_iva, v_limite_pago, p_estado, p_proveedor, p_comprobante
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
DECLARE
    v_limite_pago DATE;
    v_plazo_dias  INT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM proveedor WHERE num = p_proveedor) THEN
        RAISE EXCEPTION 'El proveedor % no existe', p_proveedor;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM edo_factura WHERE codigo = p_estado) THEN
        RAISE EXCEPTION 'El estado de factura % no es válido', p_estado;
    END IF;

    -- El CFDI no trae fecha limite de pago, asi que siempre se calcula con el
    -- plazo global de CONFIGURACION_SISTEMA (30 dias como respaldo).
    SELECT plazo_pago_dias INTO v_plazo_dias FROM configuracion_sistema ORDER BY num LIMIT 1;
    v_limite_pago := p_fecha_emision + COALESCE(v_plazo_dias, 30);

    INSERT INTO factura (
        uuid, fecha_emision,
        total, sub_total, iva, limite_pago, estado, proveedor, factura_xml
    ) VALUES (
        p_uuid, p_fecha_emision,
        p_total, p_sub_total, p_iva, v_limite_pago, p_estado, p_proveedor, p_factura_xml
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


-- Cambia la contraseña desde "Mi perfil". Desde el hashing de contraseñas (C5)
-- este SP ya NO recibe ni compara la contraseña actual: p_contrasena_nueva
-- llega YA HASHEADA desde Python, y la verificación de la contraseña actual
-- ocurre antes, en perfil/services/perfil_svc.py (que compara con
-- core/utils/contrasenas.verificar_contrasena y lanza 401 si no coincide).
-- Comparar el hash en SQL es imposible: cada hash lleva su propia sal.
-- p_actualizado sale FALSE (sin excepción) si el usuario no existe, para que
-- el service Python lo traduzca a un error controlado en vez de un 500.
-- Al cambiar la contraseña se limpia debe_cambiar_contrasena: el usuario ya
-- eligió una propia y deja de estar forzado a cambiarla.
--
-- OJO al aplicarlo a una BD existente: cambió el número de parámetros, así que
-- CREATE OR REPLACE no reemplaza la versión vieja, crea una sobrecarga junto a
-- ella. Hay que eliminar la firma anterior a mano (deja de compararse en SQL):
--   DROP PROCEDURE IF EXISTS sp_actualizar_contrasena_perfil(INTEGER, VARCHAR, VARCHAR, BOOLEAN);
CREATE OR REPLACE PROCEDURE sp_actualizar_contrasena_perfil(
    p_num_usuario        INTEGER,
    p_contrasena_nueva   VARCHAR(255),
    OUT p_actualizado    BOOLEAN
)
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE usuario
    SET "contraseña" = p_contrasena_nueva,
        debe_cambiar_contrasena = FALSE
    WHERE num = p_num_usuario;

    p_actualizado := FOUND;
END;
$$;


-- Actualiza los parametros globales de CONFIGURACION_SISTEMA (renglon unico,
-- por eso el UPDATE no lleva WHERE). Es un update parcial: los campos que
-- llegan NULL conservan su valor gracias al COALESCE.
--
-- dia_corte y max_antiguedad_dias son la excepcion: en ellos NULL es un estado
-- valido ("automatico" / "sin limite"), no un "no tocar", asi que un COALESCE
-- normal jamas podria devolverlos a NULL una vez que tienen valor. Por eso cada
-- uno lleva su propio booleano p_actualizar_*: el service decide explicitamente
-- cuando si se debe escribir el valor recibido, aunque ese valor sea NULL.
CREATE OR REPLACE PROCEDURE sp_actualizar_configuracion_sistema(
    p_razon_social          VARCHAR(50) DEFAULT NULL,
    p_rfc                   CHAR(13)    DEFAULT NULL,
    p_celular               CHAR(10)    DEFAULT NULL,
    p_correo                VARCHAR(50) DEFAULT NULL,
    p_moneda                CHAR(3)     DEFAULT NULL,
    p_plazo_pago_dias       INT         DEFAULT NULL,
    p_actualizar_dia_corte  BOOLEAN     DEFAULT FALSE,
    p_dia_corte             SMALLINT    DEFAULT NULL,
    p_max_antiguedad_dias   INT         DEFAULT NULL,
    p_actualizar_max_antiguedad BOOLEAN DEFAULT FALSE
)
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE configuracion_sistema SET
        razon_social         = COALESCE(p_razon_social, razon_social),
        rfc                  = COALESCE(p_rfc, rfc),
        celular              = COALESCE(p_celular, celular),
        correo               = COALESCE(p_correo, correo),
        moneda               = COALESCE(p_moneda, moneda),
        plazo_pago_dias      = COALESCE(p_plazo_pago_dias, plazo_pago_dias),
        dia_corte            = CASE WHEN p_actualizar_dia_corte THEN p_dia_corte ELSE dia_corte END,
        max_antiguedad_dias  = CASE WHEN p_actualizar_max_antiguedad THEN p_max_antiguedad_dias ELSE max_antiguedad_dias END;
END;
$$;


-- Actualiza los 5 campos de una sucursal. RAISE EXCEPTION si no existe, para
-- que el service Python lo traduzca a un error controlado (404) en vez de
-- dejar pasar un UPDATE de 0 renglones sin avisar.
CREATE OR REPLACE PROCEDURE sp_actualizar_sucursal(
    p_num          INTEGER,
    p_nombre       VARCHAR(20),
    p_rfc          CHAR(13),
    p_num_celular  CHAR(10),
    p_correo       VARCHAR(50)
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM sucursal WHERE num = p_num) THEN
        RAISE EXCEPTION 'La sucursal % no existe', p_num;
    END IF;

    UPDATE sucursal
    SET nombre      = p_nombre,
        rfc         = p_rfc,
        num_celular = p_num_celular,
        correo      = p_correo
    WHERE num = p_num;
END;
$$;