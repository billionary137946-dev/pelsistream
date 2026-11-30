// Talón = todas las apuestas de una jugada (pelea), rojo contra verde (2026-11-30).
// Funciones compartidas por el operador y el admin (antes vivían dentro de app/operador/page.tsx).
import { LIMITES } from "@/shared/lib/inputs";
import { pesos } from "@/shared/lib/formato";

/** Lo mínimo de una apuesta que necesita el talón. corretaje/neto/negocio solo llegan al admin. */
export interface ApuestaTalon {
  id: number;
  evento: string;
  cliente_celular: string;
  alias: string;
  color: string;
  monto: number;
  resultado: string;
  fecha: string;
  corretaje?: number | null;
  negocio_id?: string | null;
  /** Nombre del partido de cada lado (opcional: se captura al abrir la jugada). */
  equipo_rojo?: string | null;
  equipo_verde?: string | null;
}

/** Suma de lo apostado por lado, sin las anuladas (no cuentan en el talón). */
export function totalesPorLado(jugadas: ApuestaTalon[]) {
  const vivas = jugadas.filter((j) => j.resultado !== "cancelada");
  const suma = (c: "rojo" | "verde") => vivas.filter((j) => colorDe(j) === c).reduce((s, j) => s + j.monto, 0);
  const rojo = suma("rojo");
  const verde = suma("verde");
  return { rojo, verde, diferencia: rojo - verde };
}

/** Nombre del partido de cada lado: el primero que lo tenga capturado. */
export function partidos(jugadas: ApuestaTalon[]) {
  return {
    rojo: jugadas.find((j) => j.equipo_rojo)?.equipo_rojo ?? null,
    verde: jugadas.find((j) => j.equipo_verde)?.equipo_verde ?? null,
  };
}

export type DatosEdicion = { monto: number; color: "rojo" | "verde"; nombre: string; numJugada: string };

/** "Inter arandas #16" → { nombre: "Inter arandas", numJugada: "16" }. */
export function partesDeEvento(evento: string): { nombre: string; numJugada: string } {
  const m = /^(.*) #(\d+)$/.exec(evento);
  return m ? { nombre: m[1], numJugada: m[2] } : { nombre: evento, numJugada: "" };
}

/** Llave única por acción de dinero: si la red repite el envío, el servidor no lo aplica dos veces. */
export function generarIntentoId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `intento-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Agrupa apuestas por jugada, conservando el orden (la más reciente primero si vienen por fecha desc). */
export function agruparTalones<T extends ApuestaTalon>(apuestas: T[]): { evento: string; jugadas: T[] }[] {
  const mapa = new Map<string, T[]>();
  for (const a of apuestas) {
    const lista = mapa.get(a.evento);
    if (lista) lista.push(a);
    else mapa.set(a.evento, [a]);
  }
  return [...mapa].map(([evento, jugadas]) => ({ evento, jugadas }));
}

export function colorDe(j: ApuestaTalon): "rojo" | "verde" {
  return j.color === "verde" ? "verde" : "rojo";
}

export function montoOk(texto: string): boolean {
  const n = Number(texto);
  return n >= LIMITES.apuestaMin && n <= LIMITES.apuestaMax;
}

// Resultado del TALÓN completo, tal como lo eligió el operador al cerrarlo:
// rojo o verde (ganó ese gallo), empate (murieron los dos gallos al mismo
// tiempo) o cancelada. Mientras tenga apuestas pendientes está "por cerrar".
// No se cuenta cuántas apuestas ganaron: eso es de cada cliente y se ve
// dentro del talón. El empate NO se deduce de los colores ni de los montos.
export type EstadoTalon = "pendiente" | "rojo" | "verde" | "empate" | "cancelada";

export interface ResultadoTalon {
  estado: EstadoTalon;
}

export function resultadoTalon(jugadas: ApuestaTalon[]): ResultadoTalon {
  if (jugadas.some((j) => j.resultado === "")) return { estado: "pendiente" };
  const vivas = jugadas.filter((j) => j.resultado !== "cancelada");
  if (vivas.length === 0) return { estado: "cancelada" };
  const ganadora = vivas.find((j) => j.resultado === "ganada");
  if (ganadora) return { estado: colorDe(ganadora) };
  const perdedora = vivas.find((j) => j.resultado === "perdida");
  if (perdedora) return { estado: colorDe(perdedora) === "rojo" ? "verde" : "rojo" };
  return { estado: "empate" };
}

export function etiquetaEstadoTalon(resultado: ResultadoTalon): string {
  if (resultado.estado === "pendiente") return "Por cerrar";
  if (resultado.estado === "cancelada") return "Cancelada";
  if (resultado.estado === "empate") return "Empate";
  return resultado.estado === "rojo" ? "Ganó ROJO" : "Ganó VERDE";
}

export function claseEstadoTalon(resultado: ResultadoTalon): string {
  if (resultado.estado === "pendiente") return "text-amber-300 border-amber-300/30 bg-amber-300/10";
  if (resultado.estado === "empate") return "text-sky-300 border-sky-300/30 bg-sky-300/10";
  if (resultado.estado === "cancelada") return "text-white/50 border-white/15 bg-white/5";
  return resultado.estado === "rojo"
    ? "text-red-300 border-red-300/40 bg-red-500/15"
    : "text-green-300 border-green-300/40 bg-green-500/15";
}

// Línea que acompaña al resultado del talón. El empate es su propio
// resultado (murieron los dos gallos), no "un color": en ese caso se dice
// que se devolvió todo, igual que en una jugada anulada. En rojo/verde y en
// las que siguen abiertas se muestra cuánto hay de cada lado.
export function detalleEstadoTalon(jugadas: ApuestaTalon[]): string {
  const vivas = jugadas.filter((j) => j.resultado !== "cancelada");
  if (vivas.length === 0) return "Se anuló y se devolvió todo";
  if (vivas.every((j) => j.resultado === "empate")) return "Murieron los dos gallos · se devolvió todo";
  const anuladas = jugadas.length - vivas.length;
  const sufijoAnuladas = anuladas ? ` · ${anuladas} anulada${anuladas === 1 ? "" : "s"}` : "";
  const monto = (color: "rojo" | "verde") =>
    vivas.filter((j) => colorDe(j) === color).reduce((s, j) => s + j.monto, 0);
  return `rojo ${pesos(monto("rojo"))} · verde ${pesos(monto("verde"))}${sufijoAnuladas}`;
}

export function etiquetaResultado(estado: string, n: number): string {
  if (estado === "") return n === 1 ? "pendiente" : "pendientes";
  if (estado === "ganada") return n === 1 ? "ganada" : "ganadas";
  if (estado === "perdida") return n === 1 ? "perdida" : "perdidas";
  if (estado === "empate") return n === 1 ? "empate" : "empates";
  if (estado === "cancelada") return n === 1 ? "anulada" : "anuladas";
  return estado;
}

// Color de la etiqueta de resultado (distinto de claseResultado, que es solo
// para texto suelto): fondo tenue + borde para que se lea de un vistazo.
export function claseResultadoBadge(estado: string): string {
  if (estado === "") return "text-amber-300 border-amber-300/30 bg-amber-300/10";
  if (estado === "ganada") return "text-green-300 border-green-300/30 bg-green-300/10";
  if (estado === "perdida") return "text-red-300 border-red-300/30 bg-red-300/10";
  if (estado === "empate") return "text-sky-300 border-sky-300/30 bg-sky-300/10";
  return "text-white/50 border-white/15 bg-white/5";
}
