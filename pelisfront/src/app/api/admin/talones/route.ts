// Talones para el admin (2026-11-30): todas las apuestas rojo/verde con su corretaje, para verlas agrupadas por jugada
// y corregir las cerradas (PUT/DELETE /api/apuestas/[id] ya permite al admin). Opcional ?negocio=NOMBRE.
// El corretaje solo sale aquí (rol admin); la ruta del operador ya no lo manda.
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/server/db";
import { exigirRol, manejarRuta } from "@/lib/server/auth";
import * as V from "@/lib/server/validar";

const MAXIMO = 2000; // apuestas más recientes; suficiente para varios eventos sin cargar todo el historial

export async function GET(request: NextRequest) {
  return manejarRuta(async () => {
    await exigirRol(request, "admin");
    const crudo = request.nextUrl.searchParams.get("negocio");
    const negocio = crudo ? V.texto(crudo, "El negocio", { max: V.LIMITES.nombreNegocio }) : null;
    const filas = await sql`
      select j.id, j.evento, j.cliente_celular, u.alias, u.negocio_id, j.color, j.equipo_rojo, j.equipo_verde, j.monto::float8,
        j.corretaje::float8, j.resultado, j.fecha::text
      from jugadas j join usuarios u on u.celular = j.cliente_celular
      where j.tipo = 'Apuesta' ${negocio ? sql`and u.negocio_id = ${negocio}` : sql``}
      order by j.fecha desc
      limit ${MAXIMO}
    `;
    return NextResponse.json({ jugadas: filas });
  });
}
