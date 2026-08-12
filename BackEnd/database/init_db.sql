-- =====================================================================
-- INVOXA · init_db.sql — SOLO REFERENCIA, orquesta una instalación desde
-- cero. NO es una migración y NO se aplica automáticamente. Ejecutar a
-- mano:
--
--   psql -U invoxa_admin -d postgres -f BackEnd/database/init_db.sql
--
-- create.sql hace su propio DROP DATABASE + CREATE DATABASE invoxa_db
-- (ver la advertencia C4 al inicio de ese archivo), así que este script se
-- lanza conectado a la base 'postgres', no a 'invoxa_db'.
--
-- Tras crear la base hay que RECONECTAR antes de correr el resto. El \c de
-- abajo funciona en psql interactivo; en modo batch (o si el cliente no
-- soporta \c) separa esto en dos invocaciones de psql: la primera con
-- -d postgres -f create.sql, y el resto con -d invoxa_db.
--
-- Los \i son relativos al directorio desde el que corre psql: lánzalo
-- parado en BackEnd/database/.
-- =====================================================================

\i create.sql
\c invoxa_db
\i migrate.sql
\i sp.sql
\i views.sql
-- \i insert.sql   -- opcional: datos semilla de desarrollo

-- Después de esto, verificar el estado con:
--   psql -U invoxa_admin -d invoxa_db -f sanity_db.sql
