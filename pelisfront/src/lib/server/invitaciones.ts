// Links de acceso (2026-11-30): crear uno nuevo (invalida los anteriores sin usar) y canjearlo para poner contraseña.
// El token es aleatorio criptográfico (32 bytes) y en la base solo queda su SHA-256.
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { TransactionSql } from "postgres";
import { sql } from "@/lib/server/db";
import { ErrorHttp } from "@/lib/server/auth";
import { hashearContrasena } from "@/lib/server/seguridad";

export const HORAS_VIGENCIA = 48;
type Tipo = "acceso" | "recuperar";
type Conexion = typeof sql | TransactionSql;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Lo que necesita la pantalla para mandar el WhatsApp (el link solo se ve esta vez). */
export function datosDeAcceso(origen: string, token: string, u: { celular: string; pais: string; alias: string }) {
  return { enlace: `${origen}/activar?c=${token}`, celular: u.celular, pais: u.pais, alias: u.alias, horas: HORAS_VIGENCIA };
}

/** Crea un link para ese celular y anula los anteriores que no se usaron. Devuelve el token (solo esta vez). */
export async function crearInvitacion(cx: Conexion, celular: string, autor: string, tipo: Tipo = "acceso") {
  const token = randomBytes(32).toString("base64url");
  await cx`update invitaciones set vence_en = now() where celular = ${celular} and usada_en is null and vence_en > now()`;
  await cx`
    insert into invitaciones (celular, token_hash, tipo, creada_por, vence_en)
    values (${celular}, ${hash(token)}, ${tipo}, ${autor}, now() + make_interval(hours => ${HORAS_VIGENCIA}))
  `;
  return token;
}

/** Busca un link vigente (sin usar y sin vencer). null si no sirve. */
export async function invitacionVigente(token: string) {
  if (!/^[\w-]{20,100}$/.test(token)) return null;
  const [fila] = await sql`
    select i.id, i.celular, i.tipo, u.alias, u.pais
    from invitaciones i join usuarios u on u.celular = i.celular
    where i.token_hash = ${hash(token)} and i.usada_en is null and i.vence_en > now() and u.estatus <> 'inactivo'
  `;
  return (fila as { id: number; celular: string; tipo: Tipo; alias: string; pais: string } | undefined) ?? null;
}

/** Canjea el link: el celular escrito debe coincidir, se pone la contraseña nueva y el link queda usado. */
export async function canjearInvitacion(token: string, celular: string, contrasena: string) {
  const vigente = await invitacionVigente(token);
  if (!vigente) throw new ErrorHttp(410, "Este link ya se usó o venció. Pídele uno nuevo al administrador.");
  if (vigente.celular !== celular) throw new ErrorHttp(400, "Ese número no corresponde a esta invitación.");
  const nuevoHash = await hashearContrasena(contrasena);
  await sql.begin(async (tx) => {
    // Candado de la fila: dos canjes al mismo tiempo no pueden pasar los dos.
    const [i] = await tx`select usada_en from invitaciones where id = ${vigente.id} for update`;
    if (!i || i.usada_en) throw new ErrorHttp(410, "Este link ya se usó. Pídele uno nuevo al administrador.");
    await tx`update invitaciones set usada_en = now() where id = ${vigente.id}`;
    await tx`
      update usuarios
      set contrasena_hash = ${nuevoHash}, debe_cambiar_contrasena = false, solicitud_contrasena = null,
          sesion_version = sesion_version + 1
      where celular = ${celular}
    `;
  });
  return vigente;
}
