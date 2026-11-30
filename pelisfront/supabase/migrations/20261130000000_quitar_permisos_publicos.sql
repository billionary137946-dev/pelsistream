-- Quitar todos los permisos de los roles públicos de Supabase (2026-11-30).
--
-- La app NO usa la API de Supabase: se conecta directo a Postgres como "postgres" (lib/server/db.ts) y valida todo
-- en sus rutas /api. Pero Supabase da por defecto a "anon" y "authenticated" TODOS los permisos (select, insert,
-- update, delete, truncate) en las tablas de public. Hoy solo los frena el RLS sin políticas; si alguien lo
-- desactivara por error, o se creara una tabla nueva sin RLS, cualquiera con la llave pública podría leer o borrar
-- saldos. Segunda cerradura: sin permisos, ni con RLS apagado entran.

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;

-- Y que las tablas, secuencias y funciones NUEVAS tampoco los reciban.
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- RLS sigue activo en todas (primera cerradura). Se asegura por si alguna tabla quedó sin él.
alter table if exists usuarios            enable row level security;
alter table if exists negocios            enable row level security;
alter table if exists jugadas             enable row level security;
alter table if exists movimientos         enable row level security;
alter table if exists intentos_procesados enable row level security;
