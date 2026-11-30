// Notificaciones push (2026-11-30). Manda un aviso a todos los dispositivos de unas personas. Nunca rompe la acción
// que lo dispara: si no hay llaves (en local) o un envío falla, solo se omite. Las suscripciones muertas (404/410)
// se borran. Las llaves VAPID viven SOLO en Vercel (NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT).
import "server-only";
import webpush from "web-push";
import { sql } from "@/lib/server/db";

export type Aviso = { titulo: string; cuerpo: string; url?: string; tag?: string };

const PUBLICA = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const PRIVADA = process.env.VAPID_PRIVATE_KEY;
const ASUNTO = process.env.VAPID_SUBJECT ?? "https://pelistreams.vercel.app";
export const pushListo = Boolean(PUBLICA && PRIVADA);
if (pushListo) webpush.setVapidDetails(ASUNTO, PUBLICA!, PRIVADA!);

/** Manda el aviso a cada dispositivo de esos celulares. Devuelve cuántos se entregaron. */
export async function avisar(celulares: string[], aviso: Aviso): Promise<number> {
  if (!pushListo || celulares.length === 0) return 0;
  const subs = await sql<{ id: number; endpoint: string; p256dh: string; auth: string }[]>`
    select id, endpoint, p256dh, auth from suscripciones_push where celular in ${sql(celulares)}
  `;
  const cuerpo = JSON.stringify(aviso);
  const resultados = await Promise.allSettled(
    subs.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, cuerpo, { TTL: 60 * 60 * 12 })),
  );
  const muertas = subs.filter((_, i) => {
    const r = resultados[i];
    const codigo = r.status === "rejected" ? (r.reason as { statusCode?: number })?.statusCode : undefined;
    return codigo === 404 || codigo === 410;
  });
  if (muertas.length) await sql`delete from suscripciones_push where id in ${sql(muertas.map((m) => m.id))}`;
  return resultados.filter((r) => r.status === "fulfilled").length;
}

/** Igual que avisar, pero sin dejar que un error llegue a quien lo llama (para usar dentro de after()). */
export async function avisarSinFallar(celulares: string[], aviso: Aviso) {
  try {
    await avisar(celulares, aviso);
  } catch {
    // un aviso que no sale no debe tumbar nada
  }
}

/** Avisos por cliente al cerrar una pelea (un mensaje por persona aunque tenga varias apuestas). */
export function avisosDeCierre(evento: string, resultado: string, porCliente: Map<string, { delta: number; apostado: number }>) {
  const avisos: [string, Aviso][] = [];
  for (const [celular, { delta, apostado }] of porCliente) {
    const neto = delta - apostado; // lo que cambió su saldo contando lo que ya se había descontado al apostar
    let cuerpo: string;
    if (resultado === "empate" || resultado === "cancelada") cuerpo = `${resultado === "empate" ? "Empate" : "Cancelada"}: se te devolvieron $${delta.toLocaleString("es-MX")}.`;
    else if (neto > 0) cuerpo = `¡Ganaste! +$${neto.toLocaleString("es-MX")} (recibes $${delta.toLocaleString("es-MX")}).`;
    else cuerpo = `Perdiste $${apostado.toLocaleString("es-MX")}.`;
    avisos.push([celular, { titulo: `${evento} · cerrada`, cuerpo, url: "/cliente", tag: `pelea-${evento}` }]);
  }
  return avisos;
}
