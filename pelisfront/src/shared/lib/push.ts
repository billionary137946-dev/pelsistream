// Notificaciones push del lado del navegador (2026-11-30): ¿se puede?, ¿qué permiso hay? y suscribir ESTE dispositivo
// (la suscripción se guarda en el servidor con POST /api/push). La llave pública sale de NEXT_PUBLIC_VAPID_PUBLIC_KEY
// (solo existe en Vercel; en local no hay notificaciones y esto no hace nada).
import { api } from "@/shared/lib/api";

const LLAVE_PUBLICA = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export const pushConfigurado = () => LLAVE_PUBLICA !== "";

export const pushSoportado = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export const permisoPush = (): NotificationPermission | "no-soportado" => (pushSoportado() ? Notification.permission : "no-soportado");

function base64AUint8(base64: string) {
  const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
  const crudo = atob((base64 + relleno).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(crudo, (c) => c.charCodeAt(0));
}

/** Suscribe este dispositivo (si ya lo estaba, solo lo vuelve a registrar a nombre de quien entró). */
export async function suscribirEsteDispositivo(): Promise<boolean> {
  if (!pushSoportado() || !pushConfigurado() || Notification.permission !== "granted") return false;
  const registro = await navigator.serviceWorker.ready;
  const existente = await registro.pushManager.getSubscription();
  const sub =
    existente ?? (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64AUint8(LLAVE_PUBLICA) }));
  await api.post("/push", sub.toJSON());
  return true;
}

/** Pide el permiso (debe llamarse desde un toque) y suscribe. Devuelve el permiso final. */
export async function pedirPermisoYSuscribir(): Promise<NotificationPermission | "no-soportado"> {
  if (!pushSoportado()) return "no-soportado";
  const permiso = await Notification.requestPermission();
  if (permiso === "granted") await suscribirEsteDispositivo().catch(() => false);
  return permiso;
}
