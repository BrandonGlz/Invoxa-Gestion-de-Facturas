    -- =====================================================================
    -- INVOXA · create.sql — SCRIPT DESTRUCTIVO (C4)
    -- !!! ADVERTENCIA: este script comienza con DROP DATABASE. Úsalo SOLO
    -- para inicializar una base nueva desde cero. NUNCA lo ejecutes contra
    -- una BD con datos. Para cambios incrementales usa esquema/migrate.sql.
    -- =====================================================================
    -- Active: 1783202345114@@127.0.0.1@5432@invoxa_db
    DROP DATABASE IF EXISTS invoxa_db;
    CREATE DATABASE invoxa_db;

    -- SIN LLAVES FORANEAS

    CREATE TABLE EDO_USUARIO(
        codigo VARCHAR(3) PRIMARY KEY,
        descripcion VARCHAR(20) NOT NULL
    );

    CREATE TABLE EDO_PROVEEDOR(
        codigo VARCHAR(3) PRIMARY KEY,
        descripcion VARCHAR(20) NOT NULL
    );

    CREATE TABLE EDO_FACTURA(
        codigo VARCHAR(3) PRIMARY KEY,
        descripcion VARCHAR(20) NOT NULL
    );

    CREATE TABLE PERSONA(
        num SERIAL PRIMARY KEY,
        nombre_pila VARCHAR(20) NOT NULL,
        prim_apell VARCHAR(20) NOT NULL,
        seg_apell VARCHAR(20) NOT NULL,
        correo VARCHAR(50) NOT NULL
    );

    CREATE TABLE ROL(
        codigo VARCHAR(3) PRIMARY KEY,
        descripcion VARCHAR(20) NOT NULL   
    );

    CREATE TABLE COMP_PAGO(
        num SERIAL PRIMARY KEY,
        fecha DATE NOT NULL,
        monto_pagado DECIMAL(10,2) NOT NULL,
        cuenta CHAR(18) NOT NULL,
        archivo BYTEA NOT NULL,
        archivo_tipo VARCHAR(100) NOT NULL,
        num_usuario INT NULL,
        justificacion TEXT NULL
    );

    CREATE TABLE SUCURSAL(
        num SERIAL PRIMARY KEY,
        nombre VARCHAR(20) NOT NULL,
        rfc CHAR(13) NULL,
        num_celular CHAR(10) NOT NULL,
        correo VARCHAR(50) NOT NULL
    );

    CREATE TABLE CONCEPTO (
        num SERIAL PRIMARY KEY,
        descripcion VARCHAR(60) NOT NULL
    );

    -- Bloqueo de login por intentos (M4). Un solo renglon por usuario: el UNIQUE
    -- sobre num_usuario es el que hace posible el ON CONFLICT de
    -- LoginService.registrar_intento_fallido(). No lleva FK a USUARIO a proposito
    -- (USUARIO se crea despues, y esta tabla es un contador volatil que se puede
    -- vaciar sin tocar el resto del esquema). La misma definicion vive en
    -- migrate.sql seccion 3, para las BD que ya existian.
    CREATE TABLE login_intentos(
        id SERIAL PRIMARY KEY,
        num_usuario BIGINT NOT NULL,
        intentos INT NOT NULL DEFAULT 0,
        ultimo TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- Indice con nombre explicito (en vez de un UNIQUE inline) para que sea el
    -- mismo que crea migrate.sql: asi una instalacion desde cero que despues
    -- corra migrate.sql no termina con dos indices equivalentes.
    CREATE UNIQUE INDEX uq_login_intentos_usuario
    ON login_intentos (num_usuario);

    -- CON LLAVES FORANEAS

    CREATE TABLE USUARIO(
        num SERIAL PRIMARY KEY,
        nombre VARCHAR(20) NOT NULL,
        contraseña VARCHAR(255) NOT NULL,
        persona INT NOT NULL,
        estado VARCHAR(3) NOT NULL,
        rol VARCHAR(3) NOT NULL,
        ultimo_acceso TIMESTAMP NULL,
        debe_cambiar_contrasena BOOLEAN NOT NULL DEFAULT FALSE,
        FOREIGN KEY(persona) REFERENCES PERSONA(num),
        FOREIGN KEY(estado) REFERENCES EDO_USUARIO(codigo),
        FOREIGN KEY(rol) REFERENCES ROL(codigo)
    );

    -- Se declara aquí y no dentro de COMP_PAGO porque USUARIO se crea después de
    -- esa tabla y Postgres exige que la tabla referenciada ya exista.
    ALTER TABLE COMP_PAGO ADD FOREIGN KEY(num_usuario) REFERENCES USUARIO(num);

    CREATE TABLE PROVEEDOR(
        num SERIAL PRIMARY KEY,
        nombre VARCHAR(50) NOT NULL,
        rfc CHAR(13) NOT NULL,
        usuario INT NOT NULL,
        estado VARCHAR(3) NOT NULL,
        sucursal INT NULL,
        FOREIGN KEY(usuario) REFERENCES USUARIO(num),
        FOREIGN KEY(estado) REFERENCES EDO_PROVEEDOR(codigo),
        FOREIGN KEY(sucursal) REFERENCES SUCURSAL(num)
    );

    CREATE TABLE CONTACTO(
        num SERIAL PRIMARY KEY,
        correo VARCHAR(50) NOT NULL,
        proveedor INT NOT NULL,
        FOREIGN KEY(proveedor) REFERENCES PROVEEDOR(num)
    );

    CREATE TABLE FACTURA(
        num SERIAL PRIMARY KEY,
        uuid CHAR(36) UNIQUE NOT NULL,
        fecha_emision DATE NOT NULL,
        total DECIMAL(10,2) NOT NULL,
        sub_total DECIMAL(10,2) NOT NULL,
        iva DECIMAL(10,2) NOT NULL,
        limite_pago DATE NULL,
        estado VARCHAR(3) NOT NULL,
        proveedor INT NOT NULL,
        factura_pdf BYTEA NULL,
        factura_xml BYTEA NULL,
        comprobante INT NULL,
        FOREIGN KEY(estado) REFERENCES EDO_FACTURA(codigo),
        FOREIGN KEY(proveedor) REFERENCES PROVEEDOR(num)
    );

    CREATE TABLE REPORTE(
        num SERIAL PRIMARY KEY,
        nombre VARCHAR(30) NOT NULL,
        -- TIMESTAMP y no DATE: la tabla de reportes muestra la hora de generación
        -- para distinguir varios reportes generados el mismo día.
        fecha TIMESTAMP NOT NULL,
        usuario INT NOT NULL,
        reporte_xlsx BYTEA NULL,
        FOREIGN KEY(usuario) REFERENCES USUARIO(num)
    );

    CREATE TABLE PROGRAMACION_REPORTE(
        num SERIAL PRIMARY KEY,
        frecuencia VARCHAR(10) NOT NULL,
        dia_semana VARCHAR(10) NULL,
        hora TIME NOT NULL,
        alcance VARCHAR(10) NOT NULL,
        usuario INT NOT NULL,
        activo BOOLEAN NOT NULL DEFAULT TRUE,
        ultima_ejecucion DATE NULL,
        FOREIGN KEY(usuario) REFERENCES USUARIO(num)
    );

    -- RELACION DE MUCHOS A MUCHOS

    CREATE TABLE FACTURA_PROVEEDOR(
        factura INT,
        proveedor INT,
        PRIMARY KEY(factura, proveedor),
        FOREIGN KEY(factura) REFERENCES FACTURA(num),
        FOREIGN KEY(proveedor) REFERENCES PROVEEDOR(num)
    );

    CREATE TABLE REPORTE_FACTURA(
        reporte INT,
        factura INT,
        PRIMARY KEY(reporte, factura),
        FOREIGN KEY(reporte) REFERENCES REPORTE(num),
        FOREIGN KEY(factura) REFERENCES FACTURA(num)
    );

    CREATE TABLE PROGRAMACION_REPORTE_PROVEEDOR(
        programacion INT,
        proveedor INT,
        PRIMARY KEY(programacion, proveedor),
        FOREIGN KEY(programacion) REFERENCES PROGRAMACION_REPORTE(num),
        FOREIGN KEY(proveedor) REFERENCES PROVEEDOR(num)
    );

    CREATE TABLE FACTURA_CONCEPTO (
        num SERIAL PRIMARY KEY,
        factura INT NOT NULL,
        concepto INT NOT NULL,
        cantidad INT NOT NULL,
        precio_unitario DECIMAL(10,2) NOT NULL,
        subtotal DECIMAL(10,2) NOT NULL,
        FOREIGN KEY(factura) REFERENCES FACTURA(num),
        FOREIGN KEY(concepto) REFERENCES CONCEPTO(num)
    );

    CREATE TABLE FACTURA_XML_PENDIENTE (
        num SERIAL PRIMARY KEY,
        remitente VARCHAR(255) NOT NULL,
        asunto VARCHAR(255),
        fecha_recepcion TIMESTAMP NOT NULL DEFAULT NOW(),
        motivo_error VARCHAR(500) NOT NULL,
        xml BYTEA NOT NULL,
        estado VARCHAR(20) NOT NULL DEFAULT 'pendiente'
    );

    -- Parametros globales del sistema (perfil fiscal de la empresa + tiempos de
    -- pago). Es un solo renglon, por eso no tiene llaves foraneas ni se relaciona
    -- con nada. dia_corte es NULLABLE a proposito: NULL significa "usar siempre el
    -- ultimo dia del mes actual" (se recalcula al leer, ver ConfiguracionService),
    -- mientras que un valor numerico significa que alguien lo fijo explicitamente.
    CREATE TABLE CONFIGURACION_SISTEMA(
        num                   SERIAL PRIMARY KEY,
        razon_social          VARCHAR(50) NOT NULL,
        rfc                   CHAR(13) NOT NULL,
        celular               CHAR(10) NOT NULL,
        correo                VARCHAR(50) NOT NULL,
        moneda                CHAR(3) NOT NULL,
        plazo_pago_dias       INT NOT NULL,
        dia_corte             SMALLINT NULL,
        max_antiguedad_dias   INT NULL
    );

    -- Notificaciones internas (campana del header). Un evento = un renglón en
    -- NOTIFICACION; sus destinatarios (por rol y/o usuario específico) se
    -- resuelven al crearla y quedan como renglones en NOTIFICACION_USUARIO, cada
    -- uno con su propio estado de lectura.
    CREATE TABLE NOTIFICACION(
        num             SERIAL PRIMARY KEY,
        tipo            VARCHAR(15) NOT NULL,   -- XML_PEN, FACT_AUTO, VENCE_PRONTO, VENCE, AUT, REA, PAG, REPORTE, DESCARGA
        titulo          VARCHAR(80) NOT NULL,
        descripcion     VARCHAR(200) NOT NULL,
        modulo          VARCHAR(20) NOT NULL,   -- destino al hacer click: facturas, pendientes, reportes, historial
        referencia_num  INTEGER NULL,           -- num de factura/reporte relacionado, si aplica
        fecha           TIMESTAMP NOT NULL DEFAULT NOW()
    );

    CREATE TABLE NOTIFICACION_USUARIO(
        notificacion INTEGER NOT NULL,
        usuario      INTEGER NOT NULL,
        leida        BOOLEAN NOT NULL DEFAULT FALSE,
        fecha_leida  TIMESTAMP NULL,
        PRIMARY KEY(notificacion, usuario),
        FOREIGN KEY(notificacion) REFERENCES NOTIFICACION(num),
        FOREIGN KEY(usuario) REFERENCES USUARIO(num)
    );

    -- La consulta de la campana filtra siempre por usuario y estado de lectura
    -- (badge de no leídas + listado), así que ese par lleva índice propio.
    CREATE INDEX idx_notif_usuario_leida ON NOTIFICACION_USUARIO(usuario, leida);
