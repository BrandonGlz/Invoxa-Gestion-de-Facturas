-- =====================================================================
-- INVOXA · sanity_db.sql — consultas de verificación de SOLO LECTURA.
-- Uso manual:
--   psql -U invoxa_admin -d invoxa_db -f BackEnd/database/consultas/sanity_db.sql
-- No modifica nada. Correr después de aplicar esquema/migrate.sql para confirmar
-- que los índices y las tablas nuevas quedaron bien.
-- =====================================================================

-- 1) Índices UNIQUE esperados. Deben aparecer 12: los 11 de migrate.sql
--    sección 2 + uq_login_intentos_usuario de la sección 3.
SELECT indexname, tablename FROM pg_indexes
WHERE indexname LIKE 'uq_%' ORDER BY tablename, indexname;

-- 2) Datos sucios que impedirían crear los UNIQUE de migrate.sql (si alguna
--    de estas consultas devuelve renglones, el CREATE UNIQUE INDEX de esa
--    tabla va a fallar hasta que se limpien).
SELECT lower(btrim(correo)) AS correo, COUNT(*) FROM persona
GROUP BY 1 HAVING COUNT(*) > 1;

SELECT upper(btrim(rfc)) AS rfc, sucursal, COUNT(*) FROM proveedor
GROUP BY 1, 2 HAVING COUNT(*) > 1;

SELECT nombre, COUNT(*) FROM usuario
GROUP BY 1 HAVING COUNT(*) > 1;

-- 3) Filas huérfanas (FK apuntando a nada) en las relaciones más sensibles.
--    factura.proveedor es NOT NULL y sí tiene FK declarada, así que esto
--    debería salir siempre vacío; se deja como red de seguridad.
SELECT f.num FROM factura f
LEFT JOIN proveedor p ON p.num = f.proveedor
WHERE p.num IS NULL;

--    factura.comprobante NO tiene FOREIGN KEY declarada en create.sql, así
--    que aquí sí puede haber huérfanos reales apuntando a un comp_pago
--    inexistente.
SELECT f.num, f.comprobante FROM factura f
LEFT JOIN comp_pago c ON c.num = f.comprobante
WHERE f.comprobante IS NOT NULL AND c.num IS NULL;

-- 4) Estado de login_intentos (M4): cuentas actualmente bloqueadas.
--    Los umbrales espejan LoginService.MAX_INTENTOS_LOGIN (5) y
--    VENTANA_BLOQUEO_MINUTOS (15).
SELECT num_usuario, intentos, ultimo FROM login_intentos
WHERE intentos >= 5 AND ultimo > NOW() - INTERVAL '15 minutes';

-- 5) Cuentas que siguen con contraseña en texto plano (C5, Fase 1). Deben
--    salir marcadas también con debe_cambiar_contrasena = TRUE.
SELECT num, nombre, debe_cambiar_contrasena FROM usuario
WHERE "contraseña" NOT LIKE 'pbkdf2_sha256$%';
