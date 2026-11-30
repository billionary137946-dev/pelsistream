import { describe, expect, it } from "vitest";
import { cierre, efectoEnSaldo, type Resultado } from "./pagos";

// Saldo del cliente siguiendo la vida de una apuesta: inicial → apuesta (−monto) → cierre (+saldoDelta).
const tras = (inicial: number, monto: number, resultado: Exclude<Resultado, "">, pct = 0.1) =>
  inicial - monto + cierre(resultado, monto, pct).saldoDelta;

describe("pagos de una apuesta rojo/verde", () => {
  it("el que gana recibe lo apostado más lo ganado (1000 al 10 % → recibe 1900)", () => {
    expect(cierre("ganada", 1000, 0.1)).toEqual({ corretaje: 100, neto: 900, saldoDelta: 1900 });
    expect(tras(20000, 1000, "ganada")).toBe(20900); // termina con +900, no con −100
  });

  it("el que pierde no recibe nada", () => {
    expect(cierre("perdida", 1000, 0.1).saldoDelta).toBe(0);
    expect(tras(20000, 1000, "perdida")).toBe(19000);
  });

  it("empate y cancelada devuelven todo, sin corretaje", () => {
    for (const r of ["empate", "cancelada"] as const) {
      expect(cierre(r, 1000, 0.1)).toEqual({ corretaje: 0, neto: 0, saldoDelta: 1000 });
      expect(tras(20000, 1000, r)).toBe(20000);
    }
  });

  it("en una pelea casada la casa se queda exactamente el corretaje", () => {
    // Rojo apuesta 5000 y verde 5000; gana rojo.
    const ganador = tras(0, 5000, "ganada");
    const perdedor = tras(0, 5000, "perdida");
    expect(ganador + perdedor).toBe(-500); // lo que salió de los clientes = corretaje de la casa
  });

  it("efectoEnSaldo coincide con apostar y cerrar", () => {
    for (const r of ["ganada", "perdida", "empate", "cancelada"] as const) {
      const { corretaje } = cierre(r, 1000, 0.1);
      expect(efectoEnSaldo(r, 1000, corretaje)).toBe(tras(0, 1000, r));
    }
    expect(efectoEnSaldo("", 1000, null)).toBe(-1000); // pendiente: se le retuvo el monto
  });

  it("editar una ganada de 1000 a 2000 ajusta el saldo por la diferencia de lo ganado", () => {
    const antes = efectoEnSaldo("ganada", 1000, 100); // +900
    const despues = efectoEnSaldo("ganada", 2000, cierre("ganada", 2000, 0.1).corretaje); // +1800
    expect(despues - antes).toBe(900);
  });

  it("anular deja la apuesta como si no hubiera existido", () => {
    for (const r of ["", "ganada", "perdida"] as const) {
      const corretaje = r === "" ? null : cierre(r, 1000, 0.1).corretaje;
      const devuelto = -efectoEnSaldo(r, 1000, corretaje);
      expect(efectoEnSaldo(r, 1000, corretaje) + devuelto).toBe(0);
    }
  });

  it("corretaje con centavos se redondea a 2 decimales", () => {
    expect(cierre("ganada", 777, 0.075)).toEqual({ corretaje: 58.28, neto: 718.72, saldoDelta: 1495.72 });
  });
});
