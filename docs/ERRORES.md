# Errores — Peli Streams

## Protocolo
1. Reproducir. 2. Hipótesis de causa raíz. 3. Comprobarla. 4. Arreglo mínimo. 5. Registrar aquí.

## Errores conocidos
Formato: Síntoma · Causa · Arreglo · Fecha

| # | Síntoma | Causa | Arreglo | Fecha |
|---|---|---|---|---|
| 1 | Empate/cancelada no devolvían el dinero (v2) | `declararGanador` no aplicaba delta | Delta = +monto en empate/cancelada | 2026-07 |
| 2 | "Perdió" descontaba dos veces (v2) | Se restaba otra vez lo ya descontado al apostar | Perdió = delta 0 | 2026-07 |
| 3 | Login/lecturas fallaban al azar | Pooler Supabase (6543) choca con sentencias preparadas | `{ prepare: false }` en `db.ts` | 2026-09 |
| 4 | Token real se borraba en el navegador | `/auth/sesion` devolvía `token:""` y pisaba el guardado | La respuesta ya no incluye `token` | 2026-09 |
| 5 | Ruta `/operadors` | Plural armado con `` `${rol}s` `` | Rutas fijas `/operadores`, `/clientes` | 2026-09 |
| 6 | Toast de éxito tapado por error de recarga | Recarga silenciosa mostraba errores | `cargarTodo(true)` | 2026-09 |
| 7 | `npm run build` roto | `next/font/google` + Turbopack | `<link>` de Google Fonts en `layout.tsx` | 2026-09 |
| 8 | `currentTarget` null tras `await` | React libera el evento | Guardar el form antes del `await` | 2026-09 |
| 9 | Saldos como texto (`"0150.00"`) | postgres.js regresa numeric como string | `::float8` en cada columna numérica | 2026-09 |
| 10 | Respuesta de reintento con JSON escapado | postgres.js no parsea `jsonb` | `JSON.parse()` en `dedupe.ts` | 2026-09 |
| 11 | En Android y al pegar, los campos aceptaban letras/signos | Filtro solo por tecla (`onKeyDown`): Gboard no manda la tecla y pegar no tiene teclas | Filtros por valor en `shared/lib/inputs.ts` (`limpiarDigitos/Decimal/Texto/Celular`) en cada campo | 2026-11-16 |
| 12 | Pegar "+52 (55) 1234-5678" dejaba "52551" | `maxLength` corta el texto crudo ANTES de limpiarlo | Sin `maxLength` en campos numéricos (el filtro pone el tope); `limpiarCelular` quita lada +52/+521 | 2026-11-16 |
| 13 | `creado_por` de un negocio se podía falsear | `POST /api/negocios` aceptaba ese campo del navegador | Siempre el celular del admin de la sesión | 2026-11-16 |
| 14 | "Activar cliente" podía cambiar saldo de un operador/admin | El `update` no filtraba por rol | `where ... and rol = 'cliente'` | 2026-11-16 |
| 15 | Saldo/límite/máx. operadores aceptaban texto, NaN, infinito, negativos | `Number()` sin validar | `lib/server/validar.ts` en todas las rutas | 2026-11-16 |
| 16 | Deploy desde GitHub falla: "No Next.js version detected" | Vercel (proyecto pelistreams) con Root Directory "." y la app vive en pelisfront/ (antes se subía con la CLI desde la carpeta) | Settings → Build and Deployment → Root Directory = `pelisfront` | 2026-11-16 |

## #17 — `vercel link` reescribió pelisfront/.env.local
- Síntoma: al enlazar la carpeta con `npx vercel link`, la CLI respondió "Updated .env.local file".
- Causa: `vercel link` baja las variables del entorno Development de Vercel y reemplaza `.env.local`.
- Arreglo: revisar que `.env.local` tenga DATABASE_URL, JWT_SECRETO y JWT_HORAS_EXPIRACION (si faltan, copiarlos de nuevo a mano). Próximas veces: `vercel link` con cuidado o respaldar `.env.local` antes.
- Fecha: 2026-11-16

## #18 — Al ganador no se le regresaba lo que apostó
- Síntoma: un cliente con $20,000 apuesta $1,000, gana (corretaje 10 %) y termina con $19,900: perdió $100 aunque ganó.
- Causa: al apostar se descuenta el monto, y al cerrar solo se sumaba "monto − corretaje" ($900) sin regresar lo apostado. Venía de v.2/codigo.gs (línea 1306); su propia pantalla de ejemplo (v.2/cliente.html:182) ya esperaba "Neto 1900".
- Arreglo: el ganador recibe monto + (monto − corretaje). Cálculo único en `src/lib/pagos.ts` con 8 pruebas (`npm test`); lo usan cerrar evento y editar/anular. Editar/anular apuestas cerradas quedó solo para el admin y con `intento_id`.
- Pendiente: si ya hay peleas reales cerradas en producción, esos saldos quedaron bajos por el corretaje + lo apostado de cada ganador: corregir con un ajuste autorizado por el dueño.
- Fecha: 2026-11-30
