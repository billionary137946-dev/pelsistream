// Límite de intentos (2026-11-30): frena a quien prueba contraseñas sin parar. Cuenta en la base (tabla
// intentos_login) porque en Vercel cada petición puede caer en otro servidor.
//   login por celular: 5 fallos en 15 min  → espera 15 min   (protege una cuenta)
//   login por IP:     20 fallos en 15 min  → espera 15 min   (protege contra quien prueba muchos celulares)
//   olvidé por IP:     5 solicitudes por hora                 (evita llenar de solicitudes al admin)
// El mensaje no dice si el celular existe: cuenta los intentos al celular escrito, exista o no.
import "server-only";
import type { NextRequest } from "next/server";
import { sql } from "@/lib/server/db";
import { ErrorHttp } from "@/lib/server/auth";

export const REGLAS = {
  loginCelular: { max: 5, minutos: 15 },
  loginIp: { max: 20, minutos: 15 },
  olvideIp: { max: 5, minutos: 60 },
} as const;

/** IP del visitante (Vercel pone la real en x-forwarded-for; la primera es la del cliente). */
export function ipDe(request: NextRequest): string {
  const reenviada = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (reenviada || request.headers.get("x-real-ip") || "desconocida").slice(0, 64);
}

async function cuantos(clave: string, minutos: number): Promise<number> {
  const [fila] = await sql`
    select count(*)::int as n from intentos_login
    where clave = ${clave} and fecha > now() - make_interval(mins => ${minutos})
  `;
  return fila.n as number;
}

/** Lanza 429 si alguna de las claves ya llegó a su máximo. */
export async function revisarLimite(claves: { clave: string; max: number; minutos: number }[]) {
  for (const { clave, max, minutos } of claves) {
    if ((await cuantos(clave, minutos)) >= max) {
      throw new ErrorHttp(429, `Demasiados intentos. Espera ${minutos} minutos e inténtalo de nuevo.`);
    }
  }
}

/** Registra un intento (fallido o solicitud) y de paso borra lo de hace más de un día. */
export async function registrarIntento(...claves: string[]) {
  for (const clave of claves) await sql`insert into intentos_login (clave) values (${clave})`;
  await sql`delete from intentos_login where fecha < now() - interval '1 day'`;
}

/** Al entrar bien se limpia el contador de ese celular (no el de la IP). */
export async function limpiarIntentos(clave: string) {
  await sql`delete from intentos_login where clave = ${clave}`;
}
