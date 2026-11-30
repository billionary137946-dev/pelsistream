"use client";

// "📲 Mandar acceso" (2026-11-30): genera un link nuevo (anula el anterior) y abre la ventana para mandarlo por
// WhatsApp. Lo usan el admin (clientes y operadores) y el operador (solo clientes de su negocio; el servidor lo revisa).
import { useState } from "react";
import { api, ErrorApi } from "@/shared/lib/api";
import type { DatosAcceso } from "@/shared/lib/whatsapp";
import { EnviarAcceso } from "./EnviarAcceso";

export function BotonMandarAcceso({
  celular,
  tipo = "acceso",
  onError,
  className = "",
  etiqueta,
}: Readonly<{
  celular: string;
  tipo?: "acceso" | "recuperar";
  onError: (texto: string) => void;
  className?: string;
  etiqueta?: string;
}>) {
  const [datos, setDatos] = useState<DatosAcceso | null>(null);
  const [cargando, setCargando] = useState(false);

  async function generar() {
    setCargando(true);
    try {
      setDatos(await api.post<DatosAcceso>("/invitaciones", { celular, tipo }));
    } catch (e) {
      onError(e instanceof ErrorApi ? e.message : "No se pudo generar el link.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={cargando}
        onClick={(e) => {
          e.stopPropagation();
          void generar();
        }}
        className={`min-h-9 rounded-lg border border-whatsapp/40 px-3 py-2 text-xs font-bold text-whatsapp hover:bg-whatsapp/10 disabled:opacity-50 ${className}`}
      >
        {cargando ? "Generando…" : (etiqueta ?? (tipo === "recuperar" ? "📲 Mandar link" : "📲 Mandar acceso"))}
      </button>
      {datos && <EnviarAcceso datos={datos} tipo={tipo} onCerrar={() => setDatos(null)} />}
    </>
  );
}
