"use client";

// Talón (2026-11-30): se ve como la hoja de papel del palenque. Rojo a la izquierda, verde a la derecha, cada lado con
// sus nombres y montos y su total; abajo si cuadra. Tocar un renglón abre SOLO la edición de esa apuesta.
// Lo usan el operador (corrige solo pendientes) y el admin (también cerradas, y ve el corretaje). El servidor aplica
// las mismas reglas (api/apuestas/[id]).
import { useState } from "react";
import { LIMITES, limpiarDigitos, limpiarTexto, soloDigitos } from "@/shared/lib/inputs";
import { pesos } from "@/shared/lib/formato";
import {
  claseEstadoTalon,
  colorDe,
  etiquetaEstadoTalon,
  montoOk,
  partesDeEvento,
  partidos,
  resultadoTalon,
  totalesPorLado,
  type ApuestaTalon,
  type DatosEdicion,
} from "./talon";

type Lado = "rojo" | "verde";

/** Marca de cada renglón: ganó, perdió, devuelto, anulada o pendiente. */
function marca(resultado: string): { simbolo: string; clase: string; texto: string } {
  if (resultado === "ganada") return { simbolo: "✓", clase: "text-green-400", texto: "ganó" };
  if (resultado === "perdida") return { simbolo: "✗", clase: "text-red-400", texto: "perdió" };
  if (resultado === "empate") return { simbolo: "↩", clase: "text-sky-300", texto: "devuelto (empate)" };
  if (resultado === "cancelada") return { simbolo: "⊘", clase: "text-white/30", texto: "anulada" };
  return { simbolo: "•", clase: "text-amber-300", texto: "pendiente" };
}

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
  onGuardar: (apuesta: ApuestaTalon, datos: DatosEdicion) => Promise<boolean>;
  onAnular: (apuesta: ApuestaTalon) => Promise<void>;
  onCerrar: () => void;
}>) {
  const partes = partesDeEvento(evento);
  const [nombre, setNombre] = useState(partes.nombre);
  const [numJugada, setNumJugada] = useState(partes.numJugada);
  const [editandoNombre, setEditandoNombre] = useState(false);
  const [seleccionId, setSeleccionId] = useState<number | null>(null);

  const estado = resultadoTalon(jugadas);
  const totales = totalesPorLado(jugadas);
  const nombresPartido = partidos(jugadas);
  const corretajeTalon = jugadas.reduce((s, j) => s + (j.resultado === "ganada" ? Number(j.corretaje ?? 0) : 0), 0);
  const seleccion = jugadas.find((j) => j.id === seleccionId) ?? null;

  const nombreValido = nombre.trim() !== "";
  const eventoNuevo = numJugada ? `${nombre.trim()} #${numJugada}` : nombre.trim();
  const nombreCambio = nombreValido && eventoNuevo !== evento;

  // Cambiar el nombre aplica a TODAS las apuestas; se manda con monto y color actuales (no mueve dinero).
  async function renombrar() {
    const primera = jugadas[0];
    if (!primera || !nombreCambio) return;
    const ok = await onGuardar(primera, { monto: primera.monto, color: colorDe(primera), nombre: nombre.trim(), numJugada: numJugada.trim() });
    if (ok) setEditandoNombre(false);
  }

  const columna = (lado: Lado) => {
    const lista = jugadas.filter((j) => colorDe(j) === lado);
    const esRojo = lado === "rojo";
    return (
      <div className={`min-w-0 flex flex-col rounded-xl border ${esRojo ? "border-red-500/35 bg-red-500/[.06]" : "border-green-500/35 bg-green-500/[.06]"}`}>
        <div className={`px-2.5 py-2 border-b ${esRojo ? "border-red-500/25" : "border-green-500/25"}`}>
          <p className={`text-xs font-black tracking-wide ${esRojo ? "text-red-300" : "text-green-300"}`}>
            {esRojo ? "🔴 ROJO" : "🟢 VERDE"}
          </p>
          <p className="text-[10px] text-white/45 truncate">{(esRojo ? nombresPartido.rojo : nombresPartido.verde) ?? "Sin partido"}</p>
        </div>

        <ul className="flex flex-col py-1">
          {lista.length === 0 && <li className="px-2.5 py-2 text-[11px] text-white/30">Sin apuestas</li>}
          {lista.map((j) => {
            const m = marca(j.resultado);
            const activo = j.id === seleccionId;
            const anulada = j.resultado === "cancelada";
            return (
              <li key={j.id}>
                <button
                  type="button"
                  onClick={() => setSeleccionId(activo ? null : j.id)}
                  aria-pressed={activo}
                  title={`${j.alias} · ${m.texto}`}
                  className={`w-full min-h-10 px-2 py-1.5 grid grid-cols-[auto_1fr_auto] items-center gap-1.5 text-left transition-colors ${
                    activo ? "bg-gold/15 ring-1 ring-inset ring-gold/60" : "hover:bg-white/[.04]"
                  }`}
                >
                  <span className={`text-xs font-black ${m.clase}`} aria-label={m.texto}>
                    {m.simbolo}
                  </span>
                  <span className={`min-w-0 truncate text-[12.5px] font-bold ${anulada ? "line-through text-white/35" : ""}`}>{j.alias}</span>
                  <span className={`text-[12.5px] font-bold tabular-nums ${anulada ? "line-through text-white/35" : ""}`}>
                    {j.monto.toLocaleString("es-MX")}
                  </span>
                  {esAdmin && j.resultado === "ganada" && Number(j.corretaje) > 0 && (
                    <span className="col-start-2 col-span-2 -mt-0.5 text-[10px] text-gold/80 tabular-nums text-right">
                      corretaje {pesos(Number(j.corretaje))}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <div className={`mt-auto px-2.5 py-2 border-t flex items-center justify-between gap-1 ${esRojo ? "border-red-500/25" : "border-green-500/25"}`}>
          <span className="text-[11px] text-white/50 font-bold">Total</span>
          <span className="text-sm font-black tabular-nums">{pesos(esRojo ? totales.rojo : totales.verde)}</span>
        </div>
      </div>
    );
  };

  const falta = Math.abs(totales.diferencia);
  const ladoQueFalta = totales.diferencia > 0 ? "verde" : "rojo";

  return (
    <div className="fixed inset-0 bg-navy/90 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-lg max-h-[92dvh] flex flex-col bg-card border border-border rounded-2xl animate-tarjeta overflow-hidden">
        {/* Encabezado: nombre de la jugada y resultado */}
        <div className="p-3.5 pb-3 border-b border-border/60">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-[0.12em] text-gold/80">TALÓN</p>
              <h3 className="font-display text-gold text-lg tracking-wide leading-tight truncate">{evento}</h3>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${claseEstadoTalon(estado)}`}>
                  {etiquetaEstadoTalon(estado)}
                </span>
                <span className="text-[10px] text-white/45 tabular-nums">
                  {jugadas.length} apuesta{jugadas.length === 1 ? "" : "s"} · {pesos(totales.rojo + totales.verde)}
                </span>
              </div>
            </div>
            <div className="flex flex-shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => setEditandoNombre((v) => !v)}
                aria-pressed={editandoNombre}
                className="size-9 grid place-items-center rounded-lg border border-border text-white/60 hover:text-white"
                aria-label="Cambiar nombre de la jugada"
              >
                ✏️
              </button>
              <button
                type="button"
                onClick={onCerrar}
                className="size-9 grid place-items-center rounded-lg border border-border text-white/50 hover:text-white"
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
          </div>

          {editandoNombre && (
            <div className="mt-3">
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <input
                  value={nombre}
                  maxLength={LIMITES.nombreEvento}
                  onChange={(e) => setNombre(limpiarTexto(e.target.value, LIMITES.nombreEvento))}
                  aria-label="Nombre de la jugada"
                  placeholder="Ej. Inter arandas"
                  className="w-full min-h-10 py-2 px-3 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none placeholder:text-white/25 placeholder:font-normal focus:border-gold"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={numJugada}
                  onChange={(e) => setNumJugada(limpiarDigitos(e.target.value, LIMITES.numeroJugada))}
                  onKeyDown={soloDigitos}
                  aria-label="Número de jugada"
                  placeholder="N#"
                  className="w-16 min-h-10 py-2 px-2 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold text-center outline-none placeholder:text-white/25 focus:border-gold"
                />
              </div>
              <button
                type="button"
                disabled={!nombreCambio || enviando}
                onClick={renombrar}
                className="mt-2 w-full min-h-10 rounded-xl bg-gold/15 border border-gold/40 text-gold text-xs font-black disabled:opacity-40"
              >
                {enviando ? "Cambiando…" : "Cambiar nombre a todas las apuestas"}
              </button>
            </div>
          )}
        </div>

        {/* La hoja: rojo | verde, y si cuadra */}
        <div className="flex-1 overflow-y-auto lista-scroll p-3">
          <div className="grid grid-cols-2 gap-2">
            {columna("rojo")}
            {columna("verde")}
          </div>
          <p
            className={`mt-2 rounded-xl px-3 py-2 text-center text-xs font-bold ${
              falta === 0 ? "bg-green-500/10 text-green-300" : "bg-amber-400/10 text-amber-200"
            }`}
          >
            {falta === 0 ? "✓ Cuadra: rojo = verde" : `⚠ Falta ${pesos(falta)} en el ${ladoQueFalta}`}
          </p>
          {esAdmin && corretajeTalon > 0 && (
            <p className="mt-1.5 text-center text-xs font-bold text-gold tabular-nums">Corretaje del talón: {pesos(corretajeTalon)}</p>
          )}
          {!seleccion && <p className="mt-2 text-center text-[11px] text-white/35">Toca un nombre para corregir su apuesta.</p>}
        </div>

        {/* Edición de UNA apuesta (la tocada) */}
        {seleccion && (
          <EditarApuesta
            key={seleccion.id}
            apuesta={seleccion}
            esAdmin={esAdmin}
            enviando={enviando}
            nombre={nombre.trim() || partes.nombre}
            numJugada={numJugada.trim()}
            onGuardar={onGuardar}
            onAnular={async (a) => {
              await onAnular(a);
              setSeleccionId(null);
            }}
            onCerrar={() => setSeleccionId(null)}
          />
        )}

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

function EditarApuesta({
  apuesta,
  esAdmin,
  enviando,
  nombre,
  numJugada,
  onGuardar,
  onAnular,
  onCerrar,
}: Readonly<{
  apuesta: ApuestaTalon;
  esAdmin: boolean;
  enviando: boolean;
  nombre: string;
  numJugada: string;
  onGuardar: (apuesta: ApuestaTalon, datos: DatosEdicion) => Promise<boolean>;
  onAnular: (apuesta: ApuestaTalon) => Promise<void>;
  onCerrar: () => void;
}>) {
  const [monto, setMonto] = useState(String(apuesta.monto));
  const [color, setColor] = useState<Lado>(colorDe(apuesta));
  const [confirmarAnular, setConfirmarAnular] = useState(false);

  // Operador: solo pendientes. Admin: también cerradas (no las ya anuladas).
  const editable = esAdmin ? apuesta.resultado !== "cancelada" : apuesta.resultado === "";
  const montoValido = montoOk(monto);
  const cambio = monto !== String(apuesta.monto) || color !== colorDe(apuesta);
  const hora = new Date(apuesta.fecha).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="border-t border-gold/30 bg-navy/60 p-3 animate-tarjeta">
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="min-w-0 truncate text-sm font-bold">
          {apuesta.alias} <span className="text-white/40 font-normal text-xs">· {hora} · {marca(apuesta.resultado).texto}</span>
        </p>
        <button type="button" onClick={onCerrar} aria-label="Cerrar edición" className="size-8 grid place-items-center rounded-lg text-white/50 hover:text-white">
          ✕
        </button>
      </div>

      {editable ? (
        <>
          {apuesta.resultado !== "" && (
            <p className="mb-2 text-[11px] text-amber-200/80 leading-snug">Ya cerrada: al guardar o anular se ajusta el saldo del cliente por la diferencia.</p>
          )}
          <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
            <input
              type="text"
              inputMode="numeric"
              value={monto}
              onChange={(e) => setMonto(limpiarDigitos(e.target.value, 7))}
              onKeyDown={soloDigitos}
              aria-label={`Monto de ${apuesta.alias}`}
              className="w-full min-h-11 py-2 px-3 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold tabular-nums outline-none focus:border-gold"
            />
            <div className="flex gap-1">
              {(["rojo", "verde"] as const).map((c) => {
                const elegido = color === c;
                const claseElegido = c === "rojo" ? "bg-red-500 text-white" : "bg-green-500 text-white";
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-pressed={elegido}
                    className={`min-h-11 px-3 rounded-xl text-[11px] font-black ${elegido ? claseElegido : "border border-border text-white/45"}`}
                  >
                    {c === "rojo" ? "ROJO" : "VERDE"}
                  </button>
                );
              })}
            </div>
          </div>
          {!montoValido && <p className="mt-1 text-red-300 text-[11px]">Debe estar entre $500 y $1,000,000.</p>}

          {confirmarAnular ? (
            <div className="mt-2 rounded-xl border border-red-400/40 bg-red-500/10 p-2">
              <p className="text-red-200 text-[11px] font-bold mb-2 leading-snug">¿Anular la apuesta de {apuesta.alias}? Su saldo queda como si no hubiera apostado.</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => onAnular(apuesta)}
                  className="min-h-10 rounded-lg bg-red-500 text-white font-black text-xs disabled:opacity-50"
                >
                  Sí, anular
                </button>
                <button type="button" onClick={() => setConfirmarAnular(false)} className="min-h-10 rounded-lg border border-border text-white/60 font-bold text-xs">
                  No
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!montoValido || !cambio || enviando}
                onClick={() => onGuardar(apuesta, { monto: Number(monto), color, nombre, numJugada })}
                className="min-h-11 rounded-xl bg-gradient-to-br from-gold to-gold-2 text-navy font-black text-sm disabled:opacity-40"
              >
                {enviando ? "Guardando…" : "Guardar"}
              </button>
              <button
                type="button"
                disabled={enviando}
                onClick={() => setConfirmarAnular(true)}
                className="min-h-11 rounded-xl border border-red-400/40 text-red-300 text-sm font-bold disabled:opacity-40"
              >
                Anular
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="text-xs text-white/50 leading-snug tabular-nums">
          {colorDe(apuesta).toUpperCase()} · {pesos(apuesta.monto)} ·{" "}
          {esAdmin ? "anulada: ya se devolvió." : "ya cerrada: para corregirla, pídeselo al administrador."}
        </p>
      )}
    </div>
  );
}
