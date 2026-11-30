// "Olvidé mi contraseña" de los clientes DEL negocio del operador (2026-11-30). Solo los ve; para atenderlos manda
// el link con POST /api/invitaciones (tipo "recuperar"), que limpia la solicitud. Operadores y admin: solo el admin.
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/server/db";
import { exigirRol, manejarRuta } from "@/lib/server/auth";

export async function GET(request: NextRequest) {
  return manejarRuta(async () => {
    const operador = await exigirRol(request, "operador");
    const filas = await sql`
      select celular, alias, pais, solicitud_contrasena::text
      from usuarios
      where solicitud_contrasena is not null and rol = 'cliente' and negocio_id = ${operador.negocio_id}
        and estatus <> 'inactivo'
      order by solicitud_contrasena desc
      limit 50
    `;
    return NextResponse.json(filas);
  });
}
