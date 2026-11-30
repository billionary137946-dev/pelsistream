-- Cerrar las otras sesiones al cambiar la contraseña (2026-11-30). Cada sesión (JWT) lleva la versión con la que se
-- creó; al cambiar la contraseña la versión sube y las sesiones viejas dejan de valer en su siguiente petición.
alter table usuarios add column if not exists sesion_version integer not null default 0;
