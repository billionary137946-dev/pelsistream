"use client";

// Pestaña "Talones" del admin (2026-11-30): las jugadas agrupadas (rojo contra verde) con su corretaje, para revisarlas
// y corregir apuestas cerradas. Usa el mismo ModalTalon que el operador, con esAdmin. Solo el admin ve el corretaje.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ErrorApi } from "@/shared/lib/api";
import { pesos } from "@/shared/lib/formato";
import type { DatosToast } from "@/shared/ui/Toast";
import { ModalTalon } from "./ModalTalon";
import {
  agruparTalones,
  claseEstadoTalon,
  detalleEstadoTalon,
  etiquetaEstadoTalon,
  generarIntentoId,
  resultadoTalon,
  type ApuestaTalon,
  type DatosEdicion,
} from "./talon";

export function TalonesAdmin({
  negocios,
  onMensaje,
  onCambio,
}: Readonly<{
  negocios: string[];
  onMensaje: (m: DatosToast) => void;
  /** Para que el resto del panel (saldos, resumen) se recargue después de corregir. */
  onCambio: () => void;
}>) {
  const [negocio, setNegocio] = useState("");
  const [buscar, setBuscar] = useState("");
  const [apuestas, setApuestas] = useState<ApuestaTalon[] | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const ruta = `/admin/talones${negocio ? `?negocio=${encodeURIComponent(negocio)}` : ""}`;
  const avisarError = useCallback(
    (e: unknown) => onMensaje({ tipo: "error", texto: e instanceof ErrorApi ? e.message : "No se pudieron cargar los talones." }),
    [onMensaje],
  );

  // Recarga después de corregir o anular (devuelve la lista para decidir si el modal sigue abierto).
  async function cargar() {
    try {
      const r = await api.get<{ jugadas: ApuestaTalon[] }>(ruta);
      setApuestas(r.jugadas);
      return r.jugadas;
    } catch (e) {
      avisarError(e);
      return null;
    }
  }

  // Carga inicial y al cambiar de negocio; si llega tarde una respuesta vieja, se ignora.
  useEffect(() => {
    let vigente = true;
    api
      .get<{ jugadas: ApuestaTalon[] }>(ruta)
      .then((r) => vigente && setApuestas(r.jugadas))
      .catch((e: unknown) => vigente && avisarError(e));
    return () => {
      vigente = false;
    };
  }, [ruta, avisarError]);

  const talones = useMemo(() => {
    const todos = agruparTalones(apuestas ?? []);
    const q = buscar.trim().toLowerCase();
    return q ? todos.filter((t) => t.evento.toLowerCase().includes(q)) : todos;
  }, [apuestas, buscar]);

  const delAbierto = talones.find((t) => t.evento === abierto)?.jugadas ?? [];

  async function guardar(a: ApuestaTalon, d: DatosEdicion): Promise<boolean> {
    setEnviando(true);
    try {
      const evento = d.numJugada ? `${d.nombre} #${d.numJugada}` : d.nombre;
      const r = await api.put<{ ajuste: number }>(`/apuestas/${a.id}`, {
        monto_nuevo: d.monto,
        color_nuevo: d.color,
        evento_nuevo: evento,
        intento_id: generarIntentoId(),
      });
      if (evento !== a.evento) setAbierto(evento);
      await cargar();
      onCambio();
      onMensaje({
        tipo: "ok",
        texto: r.ajuste !== 0 ? `Corregida. Saldo del cliente ajustado en ${r.ajuste > 0 ? "+" : "−"}${pesos(Math.abs(r.ajuste))}.` : "Corregida.",
      });
      return true;
    } catch (e) {
      onMensaje({ tipo: "error", texto: e instanceof ErrorApi ? e.message : "No se pudo corregir." });
      return false;
    } finally {
      setEnviando(false);
    }
  }

  async function anular(a: ApuestaTalon) {
    setEnviando(true);
    try {
      const r = await api.borrar<{ devuelto: number }>(`/apuestas/${a.id}?intento_id=${generarIntentoId()}`);
      const lista = await cargar();
      if (lista && !lista.some((x) => x.evento === a.evento)) setAbierto(null);
      onCambio();
      const texto =
        r.devuelto === 0 ? "Apuesta anulada." : `Apuesta anulada. Saldo del cliente ${r.devuelto > 0 ? "+" : "−"}${pesos(Math.abs(r.devuelto))}.`;
      onMensaje({ tipo: "ok", texto });
    } catch (e) {
      onMensaje({ tipo: "error", texto: e instanceof ErrorApi ? e.message : "No se pudo anular." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <select
          value={negocio}
          onChange={(e) => {
            setApuestas(null); // "Cargando…" mientras llegan los del negocio elegido
            setNegocio(e.target.value);
          }}
          aria-label="Negocio"
          className="w-full min-h-11 px-3 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none focus:border-gold"
        >
          <option value="">Todos los negocios</option>
          {negocios.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <input
          value={buscar}
          onChange={(e) => setBuscar(e.target.value.slice(0, 60))}
          placeholder="Buscar jugada (ej. Inter arandas #16)"
          aria-label="Buscar jugada"
          className="w-full min-h-11 px-3 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none placeholder:text-white/25 placeholder:font-normal focus:border-gold"
        />
      </div>

      {apuestas === null && <p className="text-white/40 text-sm text-center py-6">Cargando talones…</p>}
      {apuestas !== null && talones.length === 0 && (
        <p className="text-white/40 text-sm text-center py-6">No hay talones{buscar ? " con ese nombre" : ""}.</p>
      )}

      <ul className="flex flex-col gap-2">
        {talones.map((t) => {
          const estado = resultadoTalon(t.jugadas);
          const total = t.jugadas.reduce((s, j) => s + j.monto, 0);
          const corretaje = t.jugadas.reduce((s, j) => s + (j.resultado === "ganada" ? Number(j.corretaje ?? 0) : 0), 0);
          return (
            <li key={t.evento}>
              <button
                type="button"
                onClick={() => setAbierto(t.evento)}
                className="w-full text-left rounded-2xl border border-border bg-card p-3 hover:border-gold/40 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{t.evento}</p>
                    <p className="text-[11px] text-white/40 truncate">
                      {t.jugadas[0]?.negocio_id ?? "—"} · {t.jugadas.length} apuesta{t.jugadas.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <span className={`flex-shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${claseEstadoTalon(estado)}`}>
                    {etiquetaEstadoTalon(estado)}
                  </span>
                </div>
                <p className="text-[11px] text-white/45 tabular-nums mt-1.5">{detalleEstadoTalon(t.jugadas)}</p>
                <div className="flex items-center justify-between gap-2 mt-1.5 text-xs tabular-nums">
                  <span className="text-white/60">Total {pesos(total)}</span>
                  {corretaje > 0 && <span className="text-gold font-bold">Corretaje {pesos(corretaje)}</span>}
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      {abierto && delAbierto.length > 0 && (
        <ModalTalon
          key={abierto}
          evento={abierto}
          esAdmin
          jugadas={delAbierto}
          enviando={enviando}
          onGuardar={guardar}
          onAnular={anular}
          onCerrar={() => setAbierto(null)}
        />
      )}
    </div>
  );
}
