// "¿Olvidaste tu contraseña?" (pública). Solo deja la solicitud para que el admin la vea;
// la contraseña NO cambia aquí. Responde SIEMPRE lo mismo, exista o no el celular,
// para que nadie pueda averiguar qué números tienen cuenta.
import { after, NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/server/db";
import { manejarRuta } from "@/lib/server/auth";
import * as V from "@/lib/server/validar";
import { ipDe, registrarIntento, REGLAS, revisarLimite } from "@/lib/server/intentos";
import { limpiarCelular } from "@/shared/lib/inputs";
import { avisarSinFallar } from "@/lib/server/push";

const MENSAJE_OLVIDE = "Listo. Si el número tiene cuenta, el administrador recibirá tu solicitud y te mandará por WhatsApp un link para crear tu contraseña nueva.";

export async function POST(request: NextRequest) {
  return manejarRuta(async () => {
    const datos = await request.json();
    const celular = V.celular(limpiarCelular(String(datos.celular ?? ""))); // formato inválido sí se avisa (no revela nada)
    // Máximo 5 solicitudes por hora desde la misma IP (lib/server/intentos.ts).
    const claveIp = `olvide-ip:${ipDe(request)}`;
    await revisarLimite([{ clave: claveIp, ...REGLAS.olvideIp }]);
    await registrarIntento(claveIp);

    // Cuentas inactivas no generan solicitud. Si ya pidió hace menos de 10 min, no se vuelve a marcar.
    const [marcado] = await sql`
      update usuarios set solicitud_contrasena = now()
      where celular = ${celular} and estatus <> 'inactivo'
        and (solicitud_contrasena is null or solicitud_contrasena < now() - interval '10 minutes')
      returning alias, rol, negocio_id
    `;
    // Aviso push al admin y, si es cliente, a los operadores de su negocio. Va DESPUÉS de responder y la respuesta
    // es idéntica exista o no la cuenta (no revela quién tiene cuenta).
    if (marcado) {
      after(async () => {
        const destinos = await sql<{ celular: string }[]>`
          select celular from usuarios
          where estatus = 'activo' and (rol = 'admin' or (rol = 'operador' and ${marcado.rol === "cliente"} and negocio_id = ${marcado.negocio_id}))
        `;
        await avisarSinFallar(
          destinos.map((d) => d.celular),
          { titulo: "🔑 Piden contraseña nueva", cuerpo: `${marcado.alias} olvidó su contraseña. Mándale su link por WhatsApp.`, url: "/", tag: `olvide-${celular}` },
        );
      });
    }
    return NextResponse.json({ mensaje: MENSAJE_OLVIDE });
  });
}
