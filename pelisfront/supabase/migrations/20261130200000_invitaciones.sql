-- Links de acceso por WhatsApp (2026-11-30). El admin crea al usuario y la app genera un link de UN solo uso que
-- vence en 48 h; con él la persona valida su número y crea su contraseña (no viaja ninguna contraseña por WhatsApp).
-- Sirve igual para "olvidé mi contraseña" (tipo = 'recuperar').
-- Se guarda SOLO el hash SHA-256 del token: si alguien leyera la tabla, no podría usar los links.
create table if not exists invitaciones (
  id          bigint generated always as identity primary key,
  celular     text not null references usuarios(celular) on delete cascade,
  token_hash  text not null unique,
  tipo        text not null default 'acceso' check (tipo in ('acceso', 'recuperar')),
  creada_por  text,
  creada_en   timestamptz not null default now(),
  vence_en    timestamptz not null,
  usada_en    timestamptz
);
create index if not exists idx_invitaciones_celular on invitaciones (celular);

alter table invitaciones enable row level security;
revoke all on invitaciones from anon, authenticated;
