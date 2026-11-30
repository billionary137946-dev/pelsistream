import { NextRequest, NextResponse } from "next/server";
import { exigirRol, manejarRuta } from "@/lib/server/auth";
import { crearUsuario, listarPorRol } from "@/lib/server/usuarios";
import { datosDeAcceso } from "@/lib/server/invitaciones";

export async function GET(request: NextRequest) {
  return manejarRuta(async () => {
    await exigirRol(request, "admin");
    return NextResponse.json(await listarPorRol("operador"));
  });
}

// Crea al operador y su link de acceso (2026-11-30): la respuesta trae lo necesario para mandarlo por WhatsApp.
export async function POST(request: NextRequest) {
  return manejarRuta(async () => {
    const admin = await exigirRol(request, "admin");
    const datos = await request.json();
    const { usuario, token } = await crearUsuario(datos, "operador", admin.celular);
    return NextResponse.json({ usuario, acceso: datosDeAcceso(request.nextUrl.origin, token, usuario) }, { status: 201 });
  });
}
