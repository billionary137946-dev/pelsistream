// Link de acceso (público, 2026-11-30).
//   GET  ?c=TOKEN → ¿sirve el link? Devuelve el nombre y el número con la mitad oculta, para saludar.
//   POST { c, celular, contrasena } → valida que el número sea el de la invitación y pone su contraseña.
// Con límite de intentos por IP (lib/server/intentos.ts) para que nadie adivine números ni tokens.
import { NextRequest, NextResponse } from "next/server";
import { ErrorHttp, manejarRuta } from "@/lib/server/auth";
import { canjearInvitacion, invitacionVigente } from "@/lib/server/invitaciones";
import { ipDe, registrarIntento, revisarLimite } from "@/lib/server/intentos";
import * as V from "@/lib/server/validar";
import { limpiarCelular } from "@/shared/lib/inputs";

const LIMITE = { max: 10, minutos: 15 };

export async function GET(request: NextRequest) {
  return manejarRuta(async () => {
    const token = request.nextUrl.searchParams.get("c") ?? "";
    const clave = `activar-ip:${ipDe(request)}`;
    await revisarLimite([{ clave, ...LIMITE }]);
    const vigente = await invitacionVigente(token);
    if (!vigente) {
      await registrarIntento(clave);
      throw new ErrorHttp(410, "Este link ya se usó o venció. Pídele uno nuevo al administrador.");
    }
    const c = vigente.celular;
    return NextResponse.json({
      alias: vigente.alias,
      pais: vigente.pais,
      // Solo pistas: 55 ••• ••78 (el número completo lo tiene que escribir la persona).
      pista: `${c.slice(0, 2)} ••• ••${c.slice(-2)}`,
      tipo: vigente.tipo,
    });
  });
}

export async function POST(request: NextRequest) {
  return manejarRuta(async () => {
    const clave = `activar-ip:${ipDe(request)}`;
    await revisarLimite([{ clave, ...LIMITE }]);
    const datos = await request.json();
    const token = String(datos.c ?? "");
    const celular = V.celular(limpiarCelular(String(datos.celular ?? "")));
    const contrasena = V.contrasenaNueva(datos.contrasena);
    try {
      await canjearInvitacion(token, celular, contrasena);
    } catch (e) {
      await registrarIntento(clave);
      throw e;
    }
    return NextResponse.json({ ok: true });
  });
}
