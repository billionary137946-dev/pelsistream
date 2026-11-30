# Peli Streams — reglas del proyecto

Sistema de apuestas para palenques (peleas rojo/verde, quinielas) con 3 roles: admin, operador, cliente.
Las reglas universales vienen del plugin Método Billi777; aquí solo lo propio de este proyecto.

## Orden de lectura
1. `mapa.txt` — ÚNICO documento de estado: qué es, cómo se usa, qué sigue, semáforo y dónde está cada cosa.
   Corto y al punto (decisión del dueño, 2026-11-30): se reescribe, no se le acumula historia.
2. Solo si hace falta: `docs/ERRORES.md` (qué falló y por qué) y `docs/decisiones/`.
3. El código exacto.

## Stack
- Todo vive en `pelisfront/`: Next.js 16 (App Router) + TypeScript + Tailwind 4 + Supabase (Postgres).
- Backend = API routes en `pelisfront/src/app/api/**/route.ts` (no hay backend aparte).
- BD con `postgres` (postgres.js) directo, NO Supabase Auth. Login propio: celular + contraseña, bcrypt + JWT (`jose`).
- Despliegue: `npx vercel deploy --prod` desde `pelisfront/` (proyecto Vercel "pelistreams"). GitHub `billionary137946-dev/pelsistream`
  todavía no publica solo (falta Root Directory = `pelisfront`). Commits con el correo noreply de GitHub (privacidad).
- Next.js 16 tiene cambios grandes: leer `pelisfront/node_modules/next/dist/docs/` antes de usar una API (ver `pelisfront/AGENTS.md`).
- La versión vieja (Apps Script, `v.2/`) quedó archivada fuera del proyecto: `Escritorio/pelisstream_archivo_2026-11-30`.
- ⚠ El `.env.local` de desarrollo apunta a la BD REAL: en local no hacer pruebas que muevan dinero.

## Reglas de negocio (no se rompen)
- Registrar apuesta descuenta el monto del saldo AL INSTANTE.
- Cerrar evento aplica el delta: ganó = +monto apostado + ganancia neta (monto − corretaje), perdió = 0,
  empate/cancelada = +monto (devolución). Todo sale de `src/lib/pagos.ts` (probado en `pagos.test.ts`); nunca se calcula a mano en una ruta.
- El operador solo cambia monto/color o anula apuestas PENDIENTES; corregir apuestas cerradas es del admin.
- Corretaje = % del negocio (0–100) sobre lo ganado; se calcula en código, nunca a mano.
- Toda escritura de dinero va en transacción con `select ... for update` + `intento_id` (tabla `intentos_procesados`).
- Columnas numeric se devuelven con `::float8` (postgres.js las regresa como texto).
- Conexión con `{ prepare: false }` (pooler de Supabase en modo Transaction).
- `GET /api/auth/sesion` nunca devuelve `token`.

## Seguridad (no se rompe)
- Secretos solo en `pelisfront/.env.local` y en Vercel. Nunca en código, docs ni `mapa.txt`.
- Toda ruta `/api/*` (menos login y registro público) valida JWT + rol en el servidor y que el usuario siga activo.
- Todo campo del navegador pasa por `lib/server/validar.ts` antes de tocar la base.
- RLS activo y `anon`/`authenticated` sin permisos: el navegador nunca habla directo con Supabase.
- Corretaje (ganancia del negocio) solo para el admin: las rutas del operador no mandan `corretaje` ni `neto`.
- `frame-ancestors 'none'` en producción. `public/sw.js` nunca guarda saldos ni tokens.
- Scripts que tocan la BD real viven en `_local/` (fuera de git) y no imprimen celulares ni la URL de la base.

## Reglas de código (Método)
- Pocos componentes base con VARIANTES (CVA o similar), no componentes nuevos por cada diferencia.
- Colores, sombras y degradados solo como tokens en `src/app/globals.css`.
- Capas `app → features → shared`. Hoy el código está plano (`src/components`, `src/lib`):
  al tocar un módulo, moverlo a la capa correcta; no reorganizar todo de golpe.
- Lo de servidor vive en `src/lib/server/` y lleva `import "server-only"`.
- Nada de `any` ni `@ts-nocheck`. Hooks empiezan con `use`.

## Comandos (desde `pelisfront/`)
- `npm run dev` · `npm run build` · `npm run lint` · `npm test`
- Migraciones nuevas = archivo nuevo en `pelisfront/supabase/migrations/`. Nunca editar una aplicada.
