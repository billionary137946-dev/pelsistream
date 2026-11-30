// Editar o anular UNA apuesta (Historial / talón).
//
// Quién puede qué (2026-11-30):
//   - Operador: cambia monto/color o anula SOLO apuestas pendientes (sin cerrar). En las cerradas solo puede
//     cambiar el nombre de la jugada (no mueve dinero). Corregir dinero ya pagado es del admin.
//   - Admin: puede corregir también apuestas cerradas; el saldo se ajusta por la diferencia.
//
// PUT    -- monto, color y/o nombre de la jugada. Si se cambia el color de una apuesta cerrada, el resultado se
//           invierte (gana el otro). Corretaje/neto/saldo salen de lib/pagos.ts (probado).
// DELETE -- anula: queda "cancelada" y el saldo vuelve a como estaba antes de apostar. La fila no se borra.
//
// Las dos escrituras de dinero usan intento_id (tabla intentos_procesados): un doble toque no aplica dos veces.
// Renombrar una jugada renombra TODAS sus apuestas (y sus movimientos) en el negocio.
import { NextRequest, NextResponse } from "next/server";
import type { TransactionSql } from "postgres";
import { sql } from "@/lib/server/db";
import { ErrorHttp, exigirRol, manejarRuta } from "@/lib/server/auth";
import { corretajePctDe } from "@/lib/server/apuestas";
import { recordarIntento, resultadoDeIntento } from "@/lib/server/dedupe";
import * as V from "@/lib/server/validar";
import { cierre, efectoEnSaldo, RESULTADOS, type Resultado } from "@/lib/pagos";

interface FilaApuesta {
  id: number;
  monto: string | number;
  evento: string;
  color: string;
  resultado: string;
  corretaje: string | number | null;
  cliente_celular: string;
  negocio_id: string | null;
  estatus?: string;
}

const SOLO_ADMIN = "Esta apuesta ya se cerró: solo el administrador puede corregir su monto, color o anularla.";

/** Bloquea la apuesta y revisa que el usuario la pueda tocar. */
async function apuestaBloqueada(tx: TransactionSql, id: string, usuario: { rol: string; negocio_id: string | null }) {
  const [apuesta] = (await tx`
    select j.id, j.monto, j.evento, j.color, j.resultado, j.corretaje,
      j.cliente_celular, u.negocio_id, u.estatus
    from jugadas j
    join usuarios u on u.celular = j.cliente_celular
    where j.id = ${id}
    for update of j
  `) as FilaApuesta[];
  if (!apuesta) throw new ErrorHttp(404, "Esa apuesta no existe o no se encontró.");
  if (usuario.rol === "operador" && apuesta.negocio_id !== usuario.negocio_id) {
    throw new ErrorHttp(403, "Esa apuesta no pertenece a tu negocio.");
  }
  if (!RESULTADOS.includes(apuesta.resultado as Resultado)) {
    throw new ErrorHttp(400, "Esa apuesta tiene un resultado desconocido.");
  }
  return apuesta;
}

/** Aplica un cambio al saldo del cliente y deja su movimiento. Devuelve el saldo nuevo. */
async function moverSaldo(
  tx: TransactionSql,
  cliente: string,
  delta: number,
  tipo: string,
  evento: string,
  autor: string,
  revisarCredito: boolean,
) {
  const [fila] = await tx`select saldo, limite_credito from usuarios where celular = ${cliente} for update`;
  if (!fila) throw new ErrorHttp(404, "No se encontró al cliente de esta apuesta.");
  const saldoAntes = Number(fila.saldo);
  const saldoDespues = Math.round((saldoAntes + delta) * 100) / 100;
  if (revisarCredito && delta < 0 && saldoDespues < -Number(fila.limite_credito)) {
    throw new ErrorHttp(400, "El cliente no tiene saldo/crédito suficiente para este nuevo monto.");
  }
  await tx`update usuarios set saldo = ${saldoDespues} where celular = ${cliente}`;
  await tx`
    insert into movimientos (cliente_celular, tipo, evento, monto, saldo_antes, saldo_despues, operador_celular)
    values (${cliente}, ${tipo}, ${evento}, ${delta}, ${saldoAntes}, ${saldoDespues}, ${autor})
  `;
  return saldoDespues;
}

function validarId(id: string) {
  if (!/^\d{1,12}$/.test(id)) throw new ErrorHttp(404, "Apuesta no encontrada.");
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return manejarRuta(async () => {
    const usuario = await exigirRol(request, "operador", "admin");
    const { id } = await params;
    validarId(id);
    const datos = await request.json();
    const intentoId = V.intentoId(datos.intento_id);
    const previo = await resultadoDeIntento(intentoId);
    if (previo !== null) return NextResponse.json(previo);

    // Cada campo solo acepta su tipo de dato (lib/server/validar.ts).
    const colorNuevo = V.unoDe(datos.color_nuevo, ["rojo", "verde"] as const, "Color");
    const montoNuevo = V.montoApuesta(datos.monto_nuevo);
    const eventoNuevo =
      datos.evento_nuevo === undefined || datos.evento_nuevo === null || datos.evento_nuevo === ""
        ? null
        : V.texto(datos.evento_nuevo, "El nombre de la jugada", { max: V.LIMITES.nombreEvento + V.LIMITES.numeroJugada + 2 });
    if (usuario.rol === "operador" && !usuario.negocio_id) {
      throw new ErrorHttp(400, "No se pudo identificar tu negocio.");
    }

    const salida = await sql.begin(async (tx) => {
      const apuesta = await apuestaBloqueada(tx, id, usuario);
      const montoAnterior = Number(apuesta.monto);
      const colorAnterior = String(apuesta.color).toLowerCase();
      const resultadoAnterior = apuesta.resultado as Resultado;
      const corretajeAnterior = apuesta.corretaje === null ? null : Number(apuesta.corretaje);
      const tocaDinero = montoNuevo !== montoAnterior || colorNuevo !== colorAnterior;

      if (tocaDinero && resultadoAnterior !== "" && usuario.rol !== "admin") throw new ErrorHttp(403, SOLO_ADMIN);
      if (tocaDinero && apuesta.estatus !== "activo") throw new ErrorHttp(403, "Ese cliente no está activo.");

      // Si estaba cerrada y le cambian el color, gana el otro: se invierte.
      let resultadoNuevo: Resultado = resultadoAnterior;
      if ((resultadoNuevo === "ganada" || resultadoNuevo === "perdida") && colorNuevo !== colorAnterior) {
        resultadoNuevo = resultadoNuevo === "ganada" ? "perdida" : "ganada";
      }

      let corretajeNuevo: number | null = null;
      let netoNuevo: number | null = null;
      if (resultadoNuevo !== "") {
        // Se conserva el % con el que se cerró; si no hay % histórico, el actual del negocio.
        const pct =
          resultadoAnterior === "ganada" && montoAnterior > 0 && Number(corretajeAnterior ?? 0) > 0
            ? Number(corretajeAnterior) / montoAnterior
            : (await corretajePctDe(tx, apuesta.negocio_id ?? "")) / 100;
        ({ corretaje: corretajeNuevo, neto: netoNuevo } = cierre(resultadoNuevo, montoNuevo, pct));
      }

      const ajuste =
        Math.round((efectoEnSaldo(resultadoNuevo, montoNuevo, corretajeNuevo) - efectoEnSaldo(resultadoAnterior, montoAnterior, corretajeAnterior)) * 100) / 100;

      // Nombre de la jugada: se cambia a TODAS sus apuestas del negocio.
      if (eventoNuevo !== null && eventoNuevo !== apuesta.evento) {
        const [choque] = await tx`
          select 1 from jugadas j join usuarios u on u.celular = j.cliente_celular
          where j.evento = ${eventoNuevo} and u.negocio_id = ${apuesta.negocio_id} and j.evento <> ${apuesta.evento}
          limit 1
        `;
        if (choque) throw new ErrorHttp(400, "Ya existe otra jugada con ese nombre en tu negocio.");
        await tx`
          update jugadas set evento = ${eventoNuevo}
          where evento = ${apuesta.evento}
            and cliente_celular in (select celular from usuarios where negocio_id = ${apuesta.negocio_id})
        `;
        await tx`
          update movimientos set evento = ${eventoNuevo}
          where evento = ${apuesta.evento}
            and cliente_celular in (select celular from usuarios where negocio_id = ${apuesta.negocio_id})
        `;
      }

      const saldo =
        ajuste !== 0
          ? await moverSaldo(tx, apuesta.cliente_celular, ajuste, "ajuste", eventoNuevo ?? apuesta.evento, usuario.celular, true)
          : null;

      await tx`
        update jugadas
        set monto = ${montoNuevo}, color = ${colorNuevo}, resultado = ${resultadoNuevo},
            corretaje = ${corretajeNuevo}, neto = ${netoNuevo}
        where id = ${id}
      `;
      return { ok: true, saldo, ajuste, resultado: resultadoNuevo };
    });

    await recordarIntento(intentoId, salida);
    return NextResponse.json(salida);
  });
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return manejarRuta(async () => {
    const usuario = await exigirRol(request, "operador", "admin");
    const { id } = await params;
    validarId(id);
    const intentoId = V.intentoId(request.nextUrl.searchParams.get("intento_id"));
    const previo = await resultadoDeIntento(intentoId);
    if (previo !== null) return NextResponse.json(previo);
    if (usuario.rol === "operador" && !usuario.negocio_id) {
      throw new ErrorHttp(400, "No se pudo identificar tu negocio.");
    }

    const salida = await sql.begin(async (tx) => {
      const apuesta = await apuestaBloqueada(tx, id, usuario);
      if (apuesta.resultado === "cancelada") return { ok: true, yaEstaba: true, devuelto: 0 };
      if (apuesta.resultado !== "" && usuario.rol !== "admin") throw new ErrorHttp(403, SOLO_ADMIN);

      // Que el efecto total de la apuesta quede en 0 (como si no hubiera apostado).
      const devuelto = -efectoEnSaldo(apuesta.resultado as Resultado, Number(apuesta.monto), apuesta.corretaje === null ? null : Number(apuesta.corretaje));
      const saldo =
        devuelto !== 0
          ? await moverSaldo(tx, apuesta.cliente_celular, devuelto, "devolución (cancelada)", apuesta.evento, usuario.celular, false)
          : null;

      await tx`update jugadas set resultado = 'cancelada', corretaje = 0, neto = 0 where id = ${id}`;
      return { ok: true, yaEstaba: false, devuelto, saldo };
    });

    await recordarIntento(intentoId, salida);
    return NextResponse.json(salida);
  });
}
