// Pestaña "Clientes" del operador: todos los clientes activos de su negocio con su dinero.
// Saldo = lo que tiene · Disponible = saldo + crédito (lo máximo que puede apostar) ·
// En juego = lo apostado en peleas que aún no se cierran.
// Al tocar un cliente se abre un modal con TODAS sus apuestas; desde ahí se
// puede editar el monto/color/jugada o anular, reusando el mismo modal del
// Historial (la edición la maneja la pantalla del operador).
"use client";

import { useMemo, useState } from "react";
import { pesos } from "@/shared/lib/formato";
import { limpiarTexto, LIMITES } from "@/shared/lib/inputs";
import { BotonMandarAcceso } from "@/shared/ui/BotonMandarAcceso";

export interface ClienteConMontos {
  celular: string;
  alias: string;
  saldo: number;
  limite_credito: number;
  en_juego?: number;
}

// Lo mínimo de una apuesta que necesita esta lista (compatible con Jugada).
export interface ApuestaCliente {
  id: number;
  evento: string;
  cliente_celular: string;
  alias: string;
  color: string;
  monto: number;
  resultado: string;
  fecha: string;
}

type Orden = "nombre" | "saldo" | "juego";
const ORDENES: { id: Orden; etiqueta: string }[] = [
  { id: "nombre", etiqueta: "A–Z" },
  { id: "saldo", etiqueta: "Más saldo" },
  { id: "juego", etiqueta: "En juego" },
];

export function ListaClientes({
  clientes,
  apuestas,
  onEditarApuesta,
  onActualizar,
  onError,
}: Readonly<{
  clientes: ClienteConMontos[];
  apuestas: ApuestaCliente[];
  onEditarApuesta: (apuesta: ApuestaCliente) => void;
  onActualizar: () => void;
  onError: (texto: string) => void;
}>) {
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>("nombre");
  const [clienteAbierto, setClienteAbierto] = useState<ClienteConMontos | null>(null);

  const totales = useMemo(
    () => ({
      saldo: clientes.reduce((s, c) => s + c.saldo, 0),
      juego: clientes.reduce((s, c) => s + (c.en_juego ?? 0), 0),
      negativos: clientes.filter((c) => c.saldo < 0).length,
    }),
    [clientes],
  );

  // Apuestas por cliente, en una sola pasada (evita filtrar la lista entera
  // por cada fila en cada render).
  const porCliente = useMemo(() => {
    const mapa = new Map<string, ApuestaCliente[]>();
    for (const a of apuestas) {
      const lista = mapa.get(a.cliente_celular);
      if (lista) lista.push(a);
      else mapa.set(a.cliente_celular, [a]);
    }
    return mapa;
  }, [apuestas]);

  const lista = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtrados = q
      ? clientes.filter((c) => c.alias.toLowerCase().includes(q) || c.celular.includes(q))
      : clientes;
    return [...filtrados].sort((a, b) => {
      if (orden === "saldo") return b.saldo - a.saldo;
      if (orden === "juego") return (b.en_juego ?? 0) - (a.en_juego ?? 0);
      return a.alias.localeCompare(b.alias, "es");
    });
  }, [clientes, busqueda, orden]);

  return (
    <section className="flex flex-col gap-3">
      {/* Totales del negocio */}
      <div data-guia="op-c-resumen" className="grid grid-cols-3 gap-2">
        <Total etiqueta="Clientes" valor={String(clientes.length)} />
        <Total etiqueta="Saldo total" valor={pesos(totales.saldo)} />
        <Total etiqueta="En juego" valor={pesos(totales.juego)} resaltar={totales.juego > 0} />
      </div>
      {totales.negativos > 0 && (
        <p className="text-xs text-red-300">
          ⚠️ {totales.negativos} {totales.negativos === 1 ? "cliente tiene" : "clientes tienen"} saldo negativo.
        </p>
      )}

      <div className="flex items-center gap-2">
        <input
          data-guia="op-c-buscar"
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(limpiarTexto(e.target.value, LIMITES.alias))}
          placeholder="Buscar por nombre o celular…"
          className="flex-1 min-w-0 py-2.5 px-4 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none placeholder:text-white/25 placeholder:font-normal focus:border-gold"
        />
        <button
          onClick={onActualizar}
          className="flex-shrink-0 min-h-11 px-3 text-xs font-bold text-white/60 hover:text-gold border border-border rounded-xl"
          aria-label="Actualizar clientes"
        >
          ↻
        </button>
      </div>

      <div data-guia="op-c-orden" className="flex gap-2" role="group" aria-label="Ordenar">
        {ORDENES.map((o) => (
          <button
            key={o.id}
            onClick={() => setOrden(o.id)}
            aria-pressed={orden === o.id}
            className={`min-h-9 px-3 rounded-full text-xs font-bold border transition-colors ${
              orden === o.id ? "bg-gold text-navy border-gold" : "border-border text-white/60 hover:text-white"
            }`}
          >
            {o.etiqueta}
          </button>
        ))}
      </div>

      {/* Lista con su propio scroll: muchos clientes no empujan la página. */}
      <ul data-guia="op-c-lista" className="grid content-start gap-2 lg:grid-cols-2 max-h-[max(16rem,calc(100dvh-21rem))] lista-scroll">
        {lista.length === 0 && (
          <li className="text-white/30 text-sm py-4 text-center lg:col-span-2">
            {clientes.length === 0 ? "Tu negocio todavía no tiene clientes activos." : "Ningún cliente coincide."}
          </li>
        )}
        {lista.map((c) => {
          const disponible = c.saldo + c.limite_credito;
          const juego = c.en_juego ?? 0;
          const suyas = porCliente.get(c.celular) ?? [];
          const totalApostado = suyas.reduce((s, a) => s + a.monto, 0);
          return (
            <li
              key={c.celular}
              role="button"
              tabIndex={0}
              onClick={() => setClienteAbierto(c)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setClienteAbierto(c);
                }
              }}
              aria-haspopup="dialog"
              className="bg-card/60 border border-border rounded-xl p-3 flex items-center gap-3 text-left cursor-pointer hover:border-gold/60 focus:outline-none focus:border-gold"
            >
              <div className="size-10 flex-shrink-0 grid place-items-center rounded-full bg-gold/15 text-gold font-black">
                {c.alias.trim().charAt(0).toUpperCase() || "?"}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-sm truncate">{c.alias}</p>
                <p className="text-white/40 text-xs tabular-nums">{c.celular}</p>
                <p className="text-[11px] text-white/35 tabular-nums">
                  {suyas.length} {suyas.length === 1 ? "apuesta" : "apuestas"}
                  {totalApostado > 0 && ` · ${pesos(totalApostado)}`}
                </p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className={`font-black tabular-nums ${c.saldo < 0 ? "text-red-400" : "text-gold"}`}>{pesos(c.saldo)}</p>
                <p className="text-[11px] text-white/45 tabular-nums">Disponible {pesos(disponible)}</p>
                {juego > 0 && <p className="text-[11px] text-amber-300 tabular-nums">En juego {pesos(juego)}</p>}
              </div>
              <span className="flex-shrink-0 text-white/35 text-lg leading-none">›</span>
            </li>
          );
        })}
      </ul>

      {clienteAbierto && (
        <ModalApuestasCliente
          cliente={clienteAbierto}
          apuestas={porCliente.get(clienteAbierto.celular) ?? []}
          onEditar={(a) => {
            setClienteAbierto(null);
            onEditarApuesta(a);
          }}
          onCerrar={() => setClienteAbierto(null)}
          onError={onError}
        />
      )}
    </section>
  );
}

// Modal con TODAS las jugadas de un cliente (una tarjeta por apuesta), en vez
// de desplegar la fila: así se ven de un vistazo su saldo y cada jugada.
function ModalApuestasCliente({
  cliente,
  apuestas,
  onEditar,
  onCerrar,
  onError,
}: Readonly<{
  cliente: ClienteConMontos;
  apuestas: ApuestaCliente[];
  onEditar: (apuesta: ApuestaCliente) => void;
  onCerrar: () => void;
  onError: (texto: string) => void;
}>) {
  const juego = cliente.en_juego ?? 0;
  const disponible = cliente.saldo + cliente.limite_credito;
  const total = apuestas.reduce((s, a) => s + a.monto, 0);

  return (
    <div className="fixed inset-0 bg-navy/90 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md max-h-[92dvh] flex flex-col bg-card border border-border rounded-2xl animate-tarjeta overflow-hidden">
        <div className="p-4 pb-3 border-b border-border/60">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-gold text-lg tracking-wide leading-tight truncate">
                {cliente.alias}
              </h3>
              <p className="text-white/45 text-xs tabular-nums">
                {cliente.celular} · {apuestas.length} {apuestas.length === 1 ? "jugada" : "jugadas"} ·{" "}
                {pesos(total)}
              </p>
              {/* El operador puede mandar o reenviar el link de acceso de sus clientes (no crearlos). */}
              <BotonMandarAcceso celular={cliente.celular} onError={onError} className="mt-2" />
            </div>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar"
              className="flex-shrink-0 size-9 grid place-items-center rounded-lg border border-border text-white/50 hover:text-white"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-3">
            <Dato etiqueta="Saldo" valor={pesos(cliente.saldo)} resaltar={cliente.saldo < 0} />
            <Dato etiqueta="Disponible" valor={pesos(disponible)} />
            <Dato etiqueta="En juego" valor={pesos(juego)} />
          </div>
        </div>

        <ul className="flex-1 overflow-y-auto lista-scroll p-3 flex flex-col gap-2">
          {apuestas.length === 0 ? (
            <li className="text-white/30 text-sm py-4 text-center">Todavía no tiene apuestas.</li>
          ) : (
            apuestas.map((a) => (
              <li
                key={a.id}
                className="rounded-xl border border-border/70 bg-navy/40 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{a.evento}</p>
                  <p className="text-[11px] text-white/45 tabular-nums">
                    {a.color} · {pesos(a.monto)} ·{" "}
                    {new Date(a.fecha).toLocaleString("es-MX", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${claseResultado(a.resultado)}`}
                  >
                    {a.resultado || "pendiente"}
                  </span>
                  {a.resultado !== "cancelada" && (
                    <button
                      type="button"
                      onClick={() => onEditar(a)}
                      className="text-[11px] font-bold text-gold border border-gold/30 px-2.5 py-1.5 rounded-lg hover:bg-gold/10"
                    >
                      Editar
                    </button>
                  )}
                </div>
              </li>
            ))
          )}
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

function claseResultado(resultado: string): string {
  if (resultado === "ganada") return "text-green-300 border-green-300/40 bg-green-500/15";
  if (resultado === "perdida") return "text-red-300 border-red-300/40 bg-red-500/15";
  if (resultado === "empate") return "text-sky-300 border-sky-300/30 bg-sky-300/10";
  if (resultado === "cancelada") return "text-white/50 border-white/15 bg-white/5";
  return "text-amber-300 border-amber-300/30 bg-amber-300/10";
}

function Dato({
  etiqueta,
  valor,
  resaltar,
}: Readonly<{ etiqueta: string; valor: string; resaltar?: boolean }>) {
  return (
    <div className="bg-navy/40 border border-border rounded-lg p-2 text-center min-w-0">
      <p className="text-[10px] uppercase tracking-wider text-white/45 truncate">{etiqueta}</p>
      <p className={`font-black text-sm tabular-nums truncate ${resaltar ? "text-red-400" : "text-white"}`}>
        {valor}
      </p>
    </div>
  );
}

function Total({ etiqueta, valor, resaltar }: Readonly<{ etiqueta: string; valor: string; resaltar?: boolean }>) {
  return (
    <div className="bg-card border border-border rounded-xl p-2.5 text-center min-w-0">
      <p className="text-[10px] uppercase tracking-wider text-white/45 truncate">{etiqueta}</p>
      <p className={`font-black text-sm tabular-nums truncate ${resaltar ? "text-amber-300" : "text-white"}`}>{valor}</p>
    </div>
  );
}
