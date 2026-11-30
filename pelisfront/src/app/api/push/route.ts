// Suscribir / quitar este dispositivo de las notificaciones (2026-11-30). Cualquier rol con sesión.
//   POST   { endpoint, keys: { p256dh, auth } } → guarda (o reasigna a quien está ahora) este dispositivo.
//   DELETE { endpoint } → lo quita (solo si es suyo).
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/server/db";
import { ErrorHttp, manejarRuta, obtenerSesionActual } from "@/lib/server/auth";
import { pushListo } from "@/lib/server/push";

function endpointValido(valor: unknown): string {
  const e = typeof valor === "string" ? valor : "";
  // Solo servicios de push reales (https) y de largo razonable.
  if (!/^https:\/\/[^\s]{10,900}$/.test(e)) throw new ErrorHttp(400, "Suscripción inválida.");
  return e;
}
const llave = (valor: unknown, campo: string) => {
  const v = typeof valor === "string" ? valor : "";
  if (!/^[\w-]{10,200}={0,2}$/.test(v)) throw new ErrorHttp(400, `${campo} inválida.`);
  return v;
};

export async function POST(request: NextRequest) {
  return manejarRuta(async () => {
    const usuario = await obtenerSesionActual(request);
    if (!pushListo) return NextResponse.json({ ok: false, motivo: "sin-llaves" });
    const datos = await request.json();
    const endpoint = endpointValido(datos.endpoint);
    const p256dh = llave(datos.keys?.p256dh, "La llave p256dh");
    const auth = llave(datos.keys?.auth, "La llave auth");
    // Un mismo dispositivo puede cambiar de cuenta (ej. el admin entra como cliente): queda con quien está ahora.
    await sql`
      insert into suscripciones_push (celular, endpoint, p256dh, auth)
      values (${usuario.celular}, ${endpoint}, ${p256dh}, ${auth})
      on conflict (endpoint) do update set celular = excluded.celular, p256dh = excluded.p256dh, auth = excluded.auth
    `;
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(request: NextRequest) {
  return manejarRuta(async () => {
    const usuario = await obtenerSesionActual(request);
    const datos = await request.json();
    await sql`delete from suscripciones_push where endpoint = ${endpointValido(datos.endpoint)} and celular = ${usuario.celular}`;
    return NextResponse.json({ ok: true });
  });
}
