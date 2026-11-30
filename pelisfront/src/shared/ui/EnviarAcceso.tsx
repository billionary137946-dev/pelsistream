"use client";

// "Mandar acceso" (2026-11-30): después de crear a alguien o al reenviar su link. Un toque abre WhatsApp con su número
// y el mensaje ya escritos; también se puede copiar el link. El link solo se ve aquí (en la base queda cifrado).
import { useState } from "react";
import { enlaceWhatsApp, formatoCelular, mensajeAcceso, type DatosAcceso, type Pais } from "@/shared/lib/whatsapp";

export function EnviarAcceso({
  datos,
  tipo = "acceso",
  titulo,
  onCerrar,
}: Readonly<{ datos: DatosAcceso; tipo?: "acceso" | "recuperar"; titulo?: string; onCerrar: () => void }>) {
  const [copiado, setCopiado] = useState(false);
  const [abierto, setAbierto] = useState(false);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(mensajeAcceso(datos, tipo));
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/90 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 animate-tarjeta">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-green-300">✓ Listo</p>
            <h3 className="font-display text-lg tracking-wide text-gold">{titulo ?? `Manda su acceso a ${datos.alias}`}</h3>
            <p className="text-xs text-white/50 tabular-nums">
              {datos.pais === "1" ? "+1" : "+52"} {formatoCelular(datos.pais as Pais, datos.celular)}
            </p>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="text-xl leading-none text-white/40 hover:text-white">
            ×
          </button>
        </div>

        <div className="mt-3 whitespace-pre-line rounded-xl bg-white/[.05] p-3 text-xs leading-relaxed text-white/75 ring-1 ring-white/10">
          {mensajeAcceso(datos, tipo)}
        </div>

        <a
          href={enlaceWhatsApp(datos, tipo)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setAbierto(true)}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-whatsapp text-base font-black text-whatsapp-texto transition-transform active:scale-[.98]"
        >
          📲 Mandar por WhatsApp
        </a>
        <button
          type="button"
          onClick={() => void copiar()}
          className="mt-2 min-h-10 w-full rounded-xl border border-border text-sm font-bold text-white/70 hover:text-white"
        >
          {copiado ? "✓ Mensaje copiado" : "🔗 Copiar mensaje"}
        </button>
        <p className="mt-2 text-center text-[11px] text-white/40">
          {abierto ? "¿Ya lo mandaste? Puedes cerrar." : `El link sirve una vez y vence en ${datos.horas} h. Si se le pasa, reenvíalo desde su ficha.`}
        </p>
      </div>
    </div>
  );
}
