-- =====================================================================
-- INVOXA · init_db.sql — SOLO REFERENCIA, orquesta una instalación desde
-- cero. NO es una migración y NO se aplica automáticamente. Ejecutar a
-- mano:
--
--   psql -U invoxa_admin -d postgres -f BackEnd/database/init_db.sql
--
-- esquema/create.sql hace su propio DROP DATABASE + CREATE DATABASE
-- invoxa_db (ver la advertencia C4 al inicio de ese archivo), así que este
-- script se lanza conectado a la base 'postgres', no a 'invoxa_db'.
--
-- Tras crear la base hay que RECONECTAR antes de correr el resto. El \c de
-- abajo funciona en psql interactivo; en modo batch (o si el cliente no
-- soporta \c) separa esto en dos invocaciones de psql: la primera con
-- -d postgres -f esquema/create.sql, y el resto con -d invoxa_db.
--
-- Los includes usan \ir (include relative): se resuelven contra la
-- ubicación de ESTE archivo, no contra el directorio desde el que corre
-- psql. Así el orden de abajo funciona sin importar dónde estés parado.
-- =====================================================================

\ir esquema/create.sql
\c invoxa_db
\ir esquema/migrate.sql
\ir procedimientos/sp.sql
\ir vistas/views.sql
-- \ir semillas/insert.sql   -- opcional: datos semilla de desarrollo

-- Después de esto, verificar el estado con:
--   psql -U invoxa_admin -d invoxa_db -f BackEnd/database/consultas/sanity_db.sql
