-- Límite de intentos en login y "olvidé mi contraseña" (2026-11-30).
-- En Vercel cada petición puede caer en un servidor distinto: el conteo vive en la base, no en memoria.
-- clave = 'login:<celular>', 'login-ip:<ip>' u 'olvide-ip:<ip>'. Las filas viejas (más de 1 día) se borran solas
-- desde el código al registrar un fallo.
create table if not exists intentos_login (
  id     bigint generated always as identity primary key,
  clave  text not null,
  fecha  timestamptz not null default now()
);
create index if not exists idx_intentos_login_clave_fecha on intentos_login (clave, fecha);

-- Igual que las demás: solo el backend (postgres) entra.
alter table intentos_login enable row level security;
revoke all on intentos_login from anon, authenticated;
