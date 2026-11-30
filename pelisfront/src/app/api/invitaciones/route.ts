// Mandar (o reenviar) el link de acceso de alguien ya creado (2026-11-30). Cada link nuevo anula el anterior.
//   admin    → a cualquier cliente u operador.
//   operador → solo a clientes de SU negocio (nunca a otro operador: no podría entrar a su cuenta).
// tipo: "acceso" (primera vez) o "recuperar" (olvidó su contraseña; también limpia su solicitud pendiente).
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/server/db";
import { ErrorHttp, exigirRol, manejarRuta } from "@/lib/server/auth";
import { crearInvitacion, datosDeAcceso } from "@/lib/server/invitaciones";
import * as V from "@/lib/server/validar";

export async function POST(request: NextRequest) {
  return manejarRuta(async () => {
    const quien = await exigirRol(request, "admin", "operador");
    const datos = await request.json();
    const celular = V.celular(datos.celular);
    const tipo = V.unoDe(datos.tipo ?? "acceso", ["acceso", "recuperar"] as const, "Tipo");

    const [u] = await sql`select celular, alias, rol, negocio_id, pais, estatus from usuarios where celular = ${celular}`;
    if (!u || u.rol === "admin") throw new ErrorHttp(404, "No se encontró a esa persona.");
    if (u.estatus === "inactivo") throw new ErrorHttp(400, "Esa cuenta está desactivada: actívala primero.");
    if (quien.rol === "operador" && (u.rol !== "cliente" || u.negocio_id !== quien.negocio_id)) {
      throw new ErrorHttp(403, "Solo puedes mandar el acceso a clientes de tu negocio.");
    }

    const token = await crearInvitacion(sql, celular, quien.celular, tipo);
    if (tipo === "recuperar") await sql`update usuarios set solicitud_contrasena = null where celular = ${celular}`;
    return NextResponse.json(datosDeAcceso(request.nextUrl.origin, token, { celular, pais: String(u.pais), alias: String(u.alias) }));
  });
}
