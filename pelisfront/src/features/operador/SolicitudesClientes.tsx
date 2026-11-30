"use client";

// Clientes del negocio que pidieron "olvidé mi contraseña" (2026-11-30). Solo aparece si hay alguno. El operador les
// manda el link por WhatsApp (por si el admin anda ocupado); al mandarlo, la solicitud se quita de la lista.
import { useCallback, useEffect, useState } from "react";
import { api } from "@/shared/lib/api";
import { fechaHora } from "@/shared/lib/formato";
import { BotonMandarAcceso } from "@/shared/ui/BotonMandarAcceso";

type Solicitud = { celular: string; alias: string; pais: string; solicitud_contrasena: string };

export function SolicitudesClientes({ onError }: Readonly<{ onError: (texto: string) => void }>) {
  const [lista, setLista] = useState<Solicitud[]>([]);

  const cargar = useCallback(() => {
    api
      .get<Solicitud[]>("/operador/solicitudes-contrasena")
      .then(setLista)
      .catch(() => {}); // es un aviso: si falla, simplemente no se muestra
  }, []);

  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 60_000);
    return () => clearInterval(t);
  }, [cargar]);

  if (lista.length === 0) return null;

  return (
    <section className="mb-4 rounded-2xl border border-amber-400/30 bg-amber-400/[.06] p-3">
      <h2 className="mb-2 text-sm font-bold text-amber-200">🔑 Piden contraseña nueva ({lista.length})</h2>
      <ul className="flex flex-col gap-2">
        {lista.map((s) => (
          <li key={s.celular} className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{s.alias}</p>
              <p className="text-[11px] text-white/40 tabular-nums">
                +{s.pais} {s.celular} · {fechaHora(s.solicitud_contrasena)}
              </p>
            </div>
            <BotonMandarAcceso celular={s.celular} tipo="recuperar" onError={onError} />
          </li>
        ))}
      </ul>
    </section>
  );
}
