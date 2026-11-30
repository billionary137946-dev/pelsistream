"use client";

// "Activa las notificaciones" (2026-11-30). Sale después de entrar, SOLO en la app instalada (en iPhone las
// notificaciones solo funcionan así). Campana animada y un ejemplo del aviso que va a recibir según su rol.
//   permiso "default" → pantalla con [Activar notificaciones] (el navegador solo deja pedirlo con un toque).
//   permiso "granted" → no sale; en silencio se asegura de que este dispositivo esté registrado.
//   permiso "denied"  → el navegador ya no deja volver a preguntar: se explica cómo activarlas en Ajustes. Aquí sí hay
//                       "Continuar sin avisos" (no se puede forzar), y vuelve a salir la próxima vez que abra la app.
import { useEffect, useState } from "react";
import { esIphone, forzarVista, yaInstalada } from "@/shared/lib/pwa";
import { pedirPermisoYSuscribir, permisoPush, pushConfigurado, pushSoportado, suscribirEsteDispositivo } from "@/shared/lib/push";

type Rol = "admin" | "operador" | "cliente";
const EJEMPLO: Record<Rol, { titulo: string; cuerpo: string; para: string }> = {
  cliente: { titulo: "Pelea 19 · cerrada", cuerpo: "¡Ganaste! +$900 (recibes $1,900).", para: "Te avisamos al instante cuando se cierre tu pelea y cuánto ganaste." },
  operador: { titulo: "🔑 Piden contraseña nueva", cuerpo: "Rafa olvidó su contraseña. Mándale su link.", para: "Te avisamos cuando un cliente de tu negocio pida contraseña nueva." },
  admin: { titulo: "🔑 Piden contraseña nueva", cuerpo: "Rafa olvidó su contraseña. Mándale su link.", para: "Te avisamos cuando alguien pida contraseña nueva." },
};
const LLAVE_SIN_AVISOS = "peli-sin-avisos";

export function ActivarNotificaciones({ rol }: Readonly<{ rol: Rol }>) {
  const [vista, setVista] = useState<"oculta" | "pedir" | "negado">("oculta");
  const [pidiendo, setPidiendo] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      const forzar = forzarVista() || new URLSearchParams(globalThis.location?.search ?? "").get("avisos") === "1";
      if (!forzar && (!pushSoportado() || !pushConfigurado() || !yaInstalada())) return;
      const permiso = permisoPush();
      if (permiso === "granted") {
        void suscribirEsteDispositivo().catch(() => {});
        if (!forzar) return;
      }
      let saltado = false;
      try {
        saltado = sessionStorage.getItem(LLAVE_SIN_AVISOS) === "1";
      } catch {
        saltado = false;
      }
      if (permiso === "denied" && !saltado) setVista("negado");
      else if (permiso === "default" || forzar) setVista("pedir");
    }, 0);
    return () => clearTimeout(t);
  }, []);

  if (vista === "oculta") return null;

  const activar = async () => {
    setPidiendo(true);
    const r = await pedirPermisoYSuscribir().catch(() => "denied" as const);
    setPidiendo(false);
    setVista(r === "granted" ? "oculta" : "negado");
  };
  const seguirSinAvisos = () => {
    try {
      sessionStorage.setItem(LLAVE_SIN_AVISOS, "1");
    } catch {
      // sin almacenamiento: solo vale por ahora
    }
    setVista("oculta");
  };
  const ejemplo = EJEMPLO[rol];
  const iphone = esIphone();

  return (
    <section aria-labelledby="avisos-titulo" className="fixed inset-0 z-[85] overflow-y-auto bg-navy text-white">
      <span aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-gold/20 blur-3xl" />
      <div className="relative mx-auto flex min-h-full w-full max-w-sm flex-col items-center justify-center gap-6 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-center">
        {/* Celular dibujado con el aviso que baja y la campana que suena */}
        <div className="relative h-[190px] w-[150px] overflow-hidden rounded-[26px] border-[5px] border-white/20 bg-[#0b1430]">
          <div className="absolute inset-x-2 top-3 rounded-xl bg-white/90 p-2 text-left text-navy shadow-xl animate-aviso">
            <div className="flex items-center gap-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/icon-192.png" alt="" width={14} height={14} className="size-3.5 rounded" />
              <span className="text-[8px] font-bold uppercase tracking-wide text-navy/60">PeliStreams · ahora</span>
            </div>
            <p className="mt-1 text-[10px] font-black leading-tight">{ejemplo.titulo}</p>
            <p className="text-[9px] leading-tight text-navy/80">{ejemplo.cuerpo}</p>
          </div>
          <span aria-hidden="true" className="absolute bottom-6 left-1/2 -translate-x-1/2 text-5xl animate-campana">
            🔔
          </span>
        </div>

        {vista === "pedir" ? (
          <>
            <div>
              <h1 id="avisos-titulo" className="font-display text-[28px] leading-none tracking-[1.5px] text-gold">
                Activa las notificaciones
              </h1>
              <p className="mt-3 text-sm text-white/75">{ejemplo.para}</p>
            </div>
            <button
              type="button"
              disabled={pidiendo}
              onClick={() => void activar()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-gold to-gold-2 px-5 py-3.5 text-base font-black text-navy transition-transform active:scale-[.98] disabled:opacity-60"
            >
              {pidiendo ? "Esperando tu respuesta…" : "🔔 Activar notificaciones"}
            </button>
            <p className="text-xs text-white/45">Después toca «Permitir» en el aviso que te muestre tu {iphone ? "iPhone" : "teléfono"}.</p>
          </>
        ) : (
          <>
            <div>
              <h1 id="avisos-titulo" className="font-display text-[26px] leading-none tracking-[1.5px] text-gold">
                Las notificaciones están bloqueadas
              </h1>
              <p className="mt-3 text-sm text-white/75">Sin ellas no te enterarás al momento de tus resultados. Actívalas así:</p>
            </div>
            <ol className="flex w-full flex-col gap-2 text-left text-sm">
              {(iphone
                ? ["Abre Ajustes de tu iPhone", "Notificaciones → PeliStreams", "Activa «Permitir notificaciones»"]
                : ["Mantén presionado el ícono de PeliStreams", "Toca «Información de la app» → Notificaciones", "Actívalas y vuelve a abrir la app"]
              ).map((paso, i) => (
                <li key={paso} className="flex items-start gap-3 rounded-2xl bg-white/[0.06] px-3.5 py-3 ring-1 ring-white/10">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-gold text-xs font-black text-navy">{i + 1}</span>
                  <span>{paso}</span>
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => (permisoPush() === "granted" ? setVista("oculta") : globalThis.location.reload())}
              className="w-full rounded-xl bg-white/10 px-5 py-3.5 font-bold ring-1 ring-white/20"
            >
              Ya las activé
            </button>
            <button type="button" onClick={seguirSinAvisos} className="text-sm font-semibold text-white/50 underline-offset-4 hover:underline">
              Continuar sin avisos
            </button>
          </>
        )}
      </div>
    </section>
  );
}
