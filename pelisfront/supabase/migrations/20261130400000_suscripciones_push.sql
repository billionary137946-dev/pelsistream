-- Notificaciones push (2026-11-30). Una fila por dispositivo (celular, compu) en el que la persona activó los avisos.
-- endpoint/p256dh/auth los da el navegador; si el servicio de push dice que ya no existe (404/410), se borra sola.
create table if not exists suscripciones_push (
  id          bigint generated always as identity primary key,
  celular     text not null references usuarios(celular) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  creada_en   timestamptz not null default now()
);
create index if not exists idx_suscripciones_push_celular on suscripciones_push (celular);

alter table suscripciones_push enable row level security;
revoke all on suscripciones_push from anon, authenticated;
