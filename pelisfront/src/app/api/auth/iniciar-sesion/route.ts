// Puerto de pelisback/app/api/rutas/auth.py (iniciar_sesion). Login por
// celular+contraseña (no por email) -- la única ruta que emite un token.
import { NextRequest, NextResponse } from "next/server";
import { filaUsuario, manejarRuta } from "@/lib/server/auth";
import { crearToken, verificarContrasena } from "@/lib/server/seguridad";
import { ipDe, limpiarIntentos, registrarIntento, REGLAS, revisarLimite } from "@/lib/server/intentos";
import { limpiarCelular } from "@/shared/lib/inputs";

export async function POST(request: NextRequest) {
  return manejarRuta(async () => {
    const datos = await request.json();
    // Sin lada: "+1 914 359 7319" o "+52 55…" se buscan como sus 10 dígitos (la lada solo es para WhatsApp).
    const celular = limpiarCelular(String(datos.celular ?? ""));
    const contrasena = String(datos.contrasena ?? "");

    // Límite de intentos (lib/server/intentos.ts): por celular y por IP, antes de revisar la contraseña.
    const claveCelular = `login:${celular}`;
    const claveIp = `login-ip:${ipDe(request)}`;
    await revisarLimite([
      { clave: claveCelular, ...REGLAS.loginCelular },
      { clave: claveIp, ...REGLAS.loginIp },
    ]);

    const usuario = await filaUsuario(celular);
    if (!usuario || !(await verificarContrasena(contrasena, usuario.contrasena_hash))) {
      await registrarIntento(claveCelular, claveIp);
      return NextResponse.json({ detail: "Celular o contraseña incorrectos." }, { status: 401 });
    }
    await limpiarIntentos(claveCelular);
    if (usuario.estatus === "inactivo") {
      return NextResponse.json(
        { detail: "Usuario inactivo. Contacta al administrador." },
        { status: 403 },
      );
    }
    if (usuario.estatus === "pendiente") {
      return NextResponse.json(
        { detail: "Tu cuenta está pendiente de activación. Contacta al administrador." },
        { status: 403 },
      );
    }

    const token = await crearToken(usuario.celular, usuario.rol, usuario.sesion_version);
    return NextResponse.json({
      token,
      celular: usuario.celular,
      rol: usuario.rol,
      alias: usuario.alias,
      negocio_id: usuario.negocio_id,
      saldo: Number(usuario.saldo),
      limite_credito: Number(usuario.limite_credito),
      // true = entró con la contraseña temporal del admin: la pantalla lo manda a poner una nueva.
      debe_cambiar_contrasena: usuario.debe_cambiar_contrasena,
    });
  });
}
