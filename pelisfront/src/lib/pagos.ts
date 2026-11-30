// Cálculo de pagos de una apuesta rojo/verde, en UN solo lugar (2026-11-30). Puro: sin base de datos, para poder
// probarlo (pagos.test.ts). Lo usan cerrar un evento y editar/anular una apuesta.
//
// Regla (palenque): al registrar la apuesta se descuenta el monto del saldo. Al cerrar:
//   ganó              → se le regresa lo que apostó MÁS lo ganado (monto − corretaje)   → recibe 2·monto − corretaje
//   perdió            → no recibe nada (el monto ya se había descontado)
//   empate/cancelada  → se le regresa el monto íntegro, sin corretaje
// Antes (y en v.2/codigo.gs) al ganador solo se le sumaba "monto − corretaje" sin regresarle lo apostado: terminaba
// con −corretaje aunque hubiera ganado. v.2/cliente.html ya esperaba "Monto 1000 · ganada · Neto 1900".

export type Resultado = "" | "ganada" | "perdida" | "empate" | "cancelada";
export const RESULTADOS: readonly Resultado[] = ["", "ganada", "perdida", "empate", "cancelada"];

const centavos = (x: number) => Math.round(x * 100) / 100;

/** Lo que se guarda en la jugada y lo que se le acredita al cerrarla. pct = corretaje en fracción (0.10 = 10 %). */
export function cierre(resultado: Exclude<Resultado, "">, monto: number, pct: number) {
  if (resultado === "ganada") {
    const corretaje = centavos(monto * pct);
    const neto = centavos(monto - corretaje); // lo que ganó por encima de lo que apostó
    return { corretaje, neto, saldoDelta: centavos(monto + neto) };
  }
  if (resultado === "perdida") return { corretaje: 0, neto: -monto, saldoDelta: 0 };
  return { corretaje: 0, neto: 0, saldoDelta: monto }; // empate / cancelada: devolución íntegra
}

/** Cuánto pesa HOY la apuesta en el saldo del cliente, contando desde antes de apostar.
 *  Sirve para reemplazar el efecto viejo por el nuevo al editar o anular. */
export function efectoEnSaldo(resultado: Resultado, monto: number, corretaje: number | null): number {
  if (resultado === "ganada") return centavos(monto - Number(corretaje ?? 0)); // −monto al apostar + (2·monto − corretaje)
  if (resultado === "perdida" || resultado === "") return -monto; // se le retuvo el monto
  return 0; // empate / cancelada: ya se le devolvió todo
}
