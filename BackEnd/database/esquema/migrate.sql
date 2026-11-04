-- =====================================================================
-- INVOXA · migrate.sql  (incremental e idempotente)   ·  2026-08-11
-- USO: psql -d invoxa_db -f BackEnd/database/esquema/migrate.sql
-- REGLA: este archivo es la ÚNICA vía de cambio de BD en ambientes
--        existentes. Nunca DROP. Ver CLAUDE.md / 1-reglas.md.
-- =====================================================================

-- 1) LIMPIEZA PREVIA (solo si aplica) ----------------------------------
-- El par proveedor.rfc "SIN180203QX4" existe en proveedores 1 y 5, pero en
-- sucursales distintas (1 y 3), así que NO viola el UNIQUE (rfc, sucursal)
-- propuesto abajo. No requiere acción. Si en el futuro un mismo RFC
-- apareciera repetido DENTRO de la misma sucursal, aquí va el UPDATE que
-- re-apunta sus facturas al proveedor conservado antes de borrar el sobrante.

-- 2) UNICIDAD CONFIRMADA POR PROPIETARIO (2026-08-11) ------------------

-- PERSONA.correo: el correo no puede repetirse entre personas.
CREATE UNIQUE INDEX IF NOT EXISTS uq_persona_correo
  ON persona (lower(btrim(correo)));

-- USUARIO.nombre: el nombre de usuario (login) no se repite.
CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_nombre
  ON usuario (nombre);

-- USUARIO.persona: una persona = un solo usuario (relación 1:1).
CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_persona
  ON usuario (persona);

-- PROVEEDOR (rfc, sucursal): el mismo RFC puede existir en distintas
-- sucursales, pero no repetirse dentro de la misma. NULLS NOT DISTINCT
-- hace que dos filas con sucursal NULL y el mismo RFC también choquen.
CREATE UNIQUE INDEX IF NOT EXISTS uq_proveedor_rfc_sucursal
  ON proveedor (upper(btrim(rfc)), sucursal) NULLS NOT DISTINCT;

-- SUCURSAL: RFC, teléfono y correo únicos (el nombre se dejó sin UNIQUE).
CREATE UNIQUE INDEX IF NOT EXISTS uq_sucursal_rfc
  ON sucursal (upper(btrim(rfc))) WHERE rfc IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_sucursal_num_celular
  ON sucursal (num_celular);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sucursal_correo
  ON sucursal (lower(btrim(correo)));

-- CONTACTO (correo, proveedor): el mismo correo no se repite dentro de
-- un proveedor.
CREATE UNIQUE INDEX IF NOT EXISTS uq_contacto_correo_proveedor
  ON contacto (lower(btrim(correo)), proveedor);

-- FACTURA_CONCEPTO (factura, concepto): una factura no repite concepto.
CREATE UNIQUE INDEX IF NOT EXISTS uq_factura_concepto_factura_concepto
  ON factura_concepto (factura, concepto);

-- PROGRAMACION_REPORTE: una programación activa por (usuario, alcance).
CREATE UNIQUE INDEX IF NOT EXISTS uq_programacion_usuario_alcance_activo
  ON programacion_reporte (usuario, alcance) WHERE activo;

-- COMP_PAGO (cuenta, fecha, monto_pagado): no registrar el mismo pago
-- dos veces.
CREATE UNIQUE INDEX IF NOT EXISTS uq_comp_pago_cuenta_fecha_monto
  ON comp_pago (cuenta, fecha, monto_pagado);

-- 3) BLOQUEO DE LOGIN POR INTENTOS (M4) --------------------------------
CREATE TABLE IF NOT EXISTS login_intentos (
  id SERIAL PRIMARY KEY,
  num_usuario BIGINT NOT NULL,
  intentos INT NOT NULL DEFAULT 0,
  ultimo TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_login_intentos_usuario
  ON login_intentos (num_usuario);

-- 4) CONTRASEÑAS: hashing (C5) -----------------------------------------
-- La columna crecía a 255 porque un hash pbkdf2_sha256 de Django no cabe
-- en los 20 caracteres del esquema original (texto plano).
ALTER TABLE usuario ALTER COLUMN "contraseña" TYPE VARCHAR(255);

ALTER TABLE usuario ADD COLUMN IF NOT EXISTS debe_cambiar_contrasena
  BOOLEAN NOT NULL DEFAULT FALSE;

-- Marca las cuentas cuya contraseña sigue en texto plano (no tiene el
-- prefijo que usa el hasher de Django) para forzar cambio en su próximo
-- login. Las que ya se re-hashearon (login exitoso tras este cambio) no
-- se vuelven a marcar en una reaplicación de este script.
UPDATE usuario SET debe_cambiar_contrasena = TRUE
  WHERE "contraseña" NOT LIKE 'pbkdf2_sha256$%';

-- 5) NOTAS DE USO (sin DDL) --------------------------------------------
-- La tabla login_intentos de la seccion 3 ya se consume desde el codigo:
-- LoginService (usuarios/services/querys_login_svc.py) escribe y lee ahi con
-- esta_bloqueado / registrar_intento_fallido / resetear_intentos, y LoginView
-- responde 429 cuando la cuenta esta bloqueada. El ON CONFLICT del INSERT
-- depende del indice uq_login_intentos_usuario de la seccion 3: si esa seccion
-- no se aplico, el login falla al primer intento fallido.
-- Esta seccion no crea nada; para verificar el estado despues de aplicar este
-- archivo, correr database/consultas/sanity_db.sql (solo lectura).

-- 6) REPORTE.fecha: guardar también la hora de generación --------------
-- Ensancha de DATE a TIMESTAMP: no pierde datos, las filas existentes
-- quedan a medianoche. La tabla de reportes del frontend ya pinta la hora.
ALTER TABLE reporte ALTER COLUMN fecha TYPE TIMESTAMP;

-- =====================================================================
-- FIN de migrate.sql
-- =====================================================================
