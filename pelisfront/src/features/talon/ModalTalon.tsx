"use client";

// Modal de UN talón (2026-11-30, antes dentro de app/operador/page.tsx): nombre de la jugada (se cambia para todas sus
// apuestas) y la lista de quién apostó, con monto y color editables y botón para anular. Lo usan el operador (solo
// apuestas pendientes) y el admin (también cerradas, y ve el corretaje). El servidor aplica las mismas reglas.
import { useState } from "react";
import { LIMITES, limpiarDigitos, limpiarTexto, soloDigitos } from "@/shared/lib/inputs";
import { pesos } from "@/shared/lib/formato";
import {
  claseEstadoTalon,
  claseResultadoBadge,
  colorDe,
  detalleEstadoTalon,
  etiquetaEstadoTalon,
  etiquetaResultado,
  montoOk,
  partesDeEvento,
  resultadoTalon,
  type ApuestaTalon,
  type DatosEdicion,
} from "./talon";

export function ModalTalon({
  evento,
  esAdmin = false,
  jugadas,
  enviando,
  onGuardar,
  onAnular,
  onCerrar,
}: Readonly<{
  evento: string;
  /** El admin también corrige apuestas cerradas y ve el corretaje; el operador solo las pendientes. */
  esAdmin?: boolean;
  jugadas: ApuestaTalon[];
  enviando: boolean;
  onGuardar: (
    apuesta: ApuestaTalon,
    datos: DatosEdicion,
  ) => Promise<boolean>;
  onAnular: (apuesta: ApuestaTalon) => Promise<void>;
  onCerrar: () => void;
}>) {
  const partes = partesDeEvento(evento);
  const [nombre, setNombre] = useState(partes.nombre);
  const [numJugada, setNumJugada] = useState(partes.numJugada);
  // Cambios sin guardar de cada apuesta (por id). Lo que no está aquí usa el
  // valor que ya tiene la apuesta.
  const [cambios, setCambios] = useState<Record<number, { monto: string; color: "rojo" | "verde" }>>({});
  const [anularId, setAnularId] = useState<number | null>(null);
  const [guardandoId, setGuardandoId] = useState<number | null>(null);

  const total = jugadas.reduce((s, j) => s + j.monto, 0);
  const estado = resultadoTalon(jugadas);
  const nombreValido = nombre.trim() !== "";
  const eventoNuevo = numJugada ? `${nombre.trim()} #${numJugada}` : nombre.trim();
  const nombreCambio = nombreValido && eventoNuevo !== evento;

  function datosDe(j: ApuestaTalon) {
    const c = cambios[j.id] ?? { monto: String(j.monto), color: colorDe(j) };
    return { monto: Number(c.monto), montoTexto: c.monto, color: c.color };
  }

  async function guardar(j: ApuestaTalon) {
    const d = datosDe(j);
    if (!montoOk(d.montoTexto) || !nombreValido) return;
    setGuardandoId(j.id);
    const guardada = await onGuardar(j, {
      monto: d.monto,
      color: d.color,
      nombre: nombre.trim(),
      numJugada: numJugada.trim(),
    });
    setGuardandoId(null);
    if (guardada) {
      // Ya quedó en la base: la fila vuelve a mostrar lo que traiga el servidor.
      setCambios((prev) => {
        const copia = { ...prev };
        delete copia[j.id];
        return copia;
      });
    }
  }

  // Cambiar el nombre de la jugada aplica a TODAS sus apuestas. Se manda con
  // los valores actuales de una apuesta para no tocar montos ni colores.
  async function renombrar() {
    const primera = jugadas[0];
    if (!primera || !nombreCambio) return;
    setGuardandoId(primera.id);
    await onGuardar(primera, {
      monto: primera.monto,
      color: colorDe(primera),
      nombre: nombre.trim(),
      numJugada: numJugada.trim(),
    });
    setGuardandoId(null);
  }

  return (
    <div className="fixed inset-0 bg-navy/90 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md max-h-[92dvh] flex flex-col bg-card border border-border rounded-2xl animate-tarjeta overflow-hidden">
        <div className="p-4 pb-3 border-b border-border/60">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-display text-gold text-lg tracking-wide leading-tight">Editar talón</h3>
              <p className="text-white/45 text-xs tabular-nums">
                {new Set(jugadas.map((j) => j.cliente_celular)).size}{" "}
                {new Set(jugadas.map((j) => j.cliente_celular)).size === 1 ? "jugador" : "jugadores"} ·{" "}
                {pesos(total)}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${claseEstadoTalon(estado)}`}
                >
                  {etiquetaEstadoTalon(estado)}
                </span>
                <span className="text-[10px] text-white/45 tabular-nums">
                  {detalleEstadoTalon(jugadas)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onCerrar}
              className="flex-shrink-0 size-9 grid place-items-center rounded-lg border border-border text-white/50 hover:text-white"
              aria-label="Cerrar"
            >
              ✕
            </button>
          </div>

          <label className="block text-[11px] text-white/50 mt-3 mb-1 font-bold">Nombre de la jugada</label>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <input
              value={nombre}
              maxLength={LIMITES.nombreEvento}
              onChange={(e) => setNombre(limpiarTexto(e.target.value, LIMITES.nombreEvento))}
              placeholder="Ej. Inter arandas"
              className="w-full min-h-11 py-2 px-3 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none placeholder:text-white/25 placeholder:font-normal focus:border-gold"
            />
            <input
              type="text"
              inputMode="numeric"
              value={numJugada}
              onChange={(e) => setNumJugada(limpiarDigitos(e.target.value, LIMITES.numeroJugada))}
              onKeyDown={soloDigitos}
              placeholder="N#"
              className="w-16 min-h-11 py-2 px-2 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold text-center outline-none placeholder:text-white/25 focus:border-gold"
            />
          </div>
          <div className="flex items-center gap-2 mt-2">
            <button
              type="button"
              disabled={!nombreCambio || enviando}
              onClick={renombrar}
              className="flex-1 min-h-10 rounded-xl bg-gold/15 border border-gold/40 text-gold text-xs font-black disabled:opacity-40"
            >
              {guardandoId === jugadas[0]?.id ? "Cambiando…" : "Cambiar nombre a todas"}
            </button>
          </div>
          <p className="text-white/30 text-[.65rem] mt-1.5 leading-snug">
            El nombre se cambia para todas las apuestas de esta jugada.
          </p>
        </div>

        <ul className="flex-1 overflow-y-auto lista-scroll p-3 flex flex-col gap-2">
          {jugadas.map((j) => {
            // El operador solo corrige o anula apuestas pendientes; el admin también las cerradas (no las anuladas).
            const editable = esAdmin ? j.resultado !== "cancelada" : j.resultado === "";
            const puedeAnular = editable;
            const d = datosDe(j);
            const montoValido = montoOk(d.montoTexto);
            const cambio = d.montoTexto !== String(j.monto) || d.color !== colorDe(j);
            return (
              <li key={j.id} className="rounded-xl border border-border/70 bg-navy/40 p-3 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{j.alias}</p>
                    <p className="text-[10px] text-white/40 tabular-nums">
                      {j.cliente_celular} ·{" "}
                      {new Date(j.fecha).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                    {esAdmin && j.resultado === "ganada" && Number(j.corretaje) > 0 && (
                      <p className="text-[10px] text-gold/80 tabular-nums">Corretaje {pesos(Number(j.corretaje))}</p>
                    )}
                  </div>
                  <span
                    className={`flex-shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${claseResultadoBadge(j.resultado)}`}
                  >
                    {etiquetaResultado(j.resultado, 1)}
                  </span>
                </div>

                {editable ? (
                  <>
                    {j.resultado !== "" && (
                      <p className="text-[10px] text-amber-200/80 leading-snug">
                        Ya cerrada: al guardar o anular se ajusta el saldo del cliente por la diferencia.
                      </p>
                    )}
                    <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={d.montoTexto}
                        onChange={(e) =>
                          setCambios((prev) => ({
                            ...prev,
                            [j.id]: { monto: limpiarDigitos(e.target.value, 7), color: d.color },
                          }))
                        }
                        onKeyDown={soloDigitos}
                        aria-label={`Monto de ${j.alias}`}
                        className="w-full min-h-10 py-2 px-3 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold tabular-nums outline-none focus:border-gold"
                      />
                      <div className="flex gap-1">
                        {(["rojo", "verde"] as const).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() =>
                              setCambios((prev) => ({
                                ...prev,
                                [j.id]: { monto: d.montoTexto, color: c },
                              }))
                            }
                            aria-pressed={d.color === c}
                            className={`min-h-10 px-3 rounded-xl text-[11px] font-black ${
                              d.color === c
                                ? c === "rojo"
                                  ? "bg-red-500 text-white"
                                  : "bg-green-500 text-white"
                                : "border border-border text-white/45"
                            }`}
                          >
                            {c === "rojo" ? "ROJO" : "VERDE"}
                          </button>
                        ))}
                      </div>
                    </div>
                    {!montoValido && (
                      <p className="text-red-300 text-[10px]">Debe estar entre $500 y $1,000,000.</p>
                    )}
                    {anularId === j.id ? (
                      <div className="rounded-lg border border-red-400/40 bg-red-500/10 p-2">
                        <p className="text-red-200 text-[11px] font-bold mb-2 leading-snug">
                          ¿Anular la apuesta de {j.alias}? Se le devuelve el dinero.
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={enviando}
                            onClick={async () => {
                              setAnularId(null);
                              await onAnular(j);
                            }}
                            className="min-h-9 rounded-lg bg-red-500 text-white font-black text-[11px] disabled:opacity-50"
                          >
                            Sí, anular
                          </button>
                          <button
                            type="button"
                            onClick={() => setAnularId(null)}
                            className="min-h-9 rounded-lg border border-border text-white/60 font-bold text-[11px]"
                          >
                            No
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className={`grid gap-2 ${puedeAnular ? "grid-cols-2" : "grid-cols-1"}`}>
                        <button
                          type="button"
                          disabled={!montoValido || !cambio || enviando}
                          onClick={() => guardar(j)}
                          className="min-h-10 rounded-xl bg-gradient-to-br from-gold to-gold-2 text-navy font-black text-xs disabled:opacity-40"
                        >
                          {guardandoId === j.id ? "Guardando…" : "Guardar"}
                        </button>
                        {puedeAnular && (
                          <button
                            type="button"
                            disabled={enviando}
                            onClick={() => setAnularId(j.id)}
                            className="min-h-10 rounded-xl border border-red-400/40 text-red-300 text-xs font-bold disabled:opacity-40"
                          >
                            Anular
                          </button>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[11px] text-white/40 tabular-nums">
                    {j.color} · {pesos(j.monto)} ·{" "}
                    {esAdmin ? "anulada: ya se devolvió" : "ya cerrada: para corregirla, pídeselo al administrador"}
                  </p>
                )}
              </li>
            );
          })}
        </ul>

        <div className="p-3 border-t border-border/60">
          <button
            type="button"
            onClick={onCerrar}
            className="w-full min-h-10 rounded-xl border border-border text-white/60 text-sm font-bold hover:text-white"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
