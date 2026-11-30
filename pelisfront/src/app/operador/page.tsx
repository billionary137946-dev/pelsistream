// Panel del operador: registrar apuestas/quinielas, cerrar palenques,
// revisar historial y editar apuestas pendientes (ver v.2/funcionamiento.txt,
// sección 3 "OPERADOR"; y operador.html para el detalle exacto de UI que
// esta pantalla reproduce).
//
// Sistema de 5 "slots" en paralelo, igual que v2: cada slot recuerda su
// propio tipo (Apuesta/Quiniela) y datos, para poder tener varios palenques
// o una quiniela abiertos a la vez y cambiar entre ellos sin perder nada.
// Quiniela solo existe en el slot 1 (nunca en paralelo con otra quiniela).
//
// El buscador de cliente NUNCA permite texto libre: el botón de color solo
// se habilita si se eligió un cliente real de la lista de sugerencias (ver
// funcionamiento.txt, sección 6) — el negocio del cliente lo valida el
// backend, nunca se confía en lo que ya se ve en pantalla.
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSesion } from "@/shared/lib/useSesion";
import { api, ErrorApi } from "@/shared/lib/api";
import { PanelHeader } from "@/shared/ui/PanelHeader";
import { BottomNav } from "@/shared/ui/BottomNav";
import { PantallaApp } from "@/shared/ui/PantallaApp";
import { Campo } from "@/shared/ui/Campo";
import { Toast, type DatosToast } from "@/shared/ui/Toast";
import { LIMITES, limpiarDigitos, limpiarTexto, soloDigitos } from "@/shared/lib/inputs";
import { pesos } from "@/shared/lib/formato";
import { InstalarApp } from "@/shared/ui/InstalarApp";
import { Recorrido } from "@/shared/guia/Recorrido";
import { ListaClientes } from "@/features/operador/ListaClientes";
import type { Pantalla } from "@/shared/guia/recorridos";

interface ClienteBusqueda {
  celular: string;
  alias: string;
  saldo: number;
  limite_credito: number;
  en_juego?: number; // apostado en peleas sin cerrar (pestaña Clientes)
}

interface DetalleApuesta {
  alias: string;
  color: string;
  monto: number;
}

interface EventoAbierto {
  evento: string;
  apuestas: number;
  vol_rojo: number;
  vol_verde: number;
  equipo_rojo: string | null;
  equipo_verde: string | null;
  detalle: DetalleApuesta[];
}

interface Jugada {
  id: number;
  evento: string;
  cliente_celular: string;
  alias: string;
  color: string;
  monto: number;
  resultado: string;
  neto: number | null;
  fecha: string;
}

interface Apostador {
  nombre: string;
  lugar: number;
  ganador: boolean;
  pts: string;
  carta: string;
}

interface Slot {
  tipo: "Apuesta" | "Quiniela";
  nombre: string;
  numJugada: string;
  rojo: string;
  verde: string;
  invertido: boolean;
  montoLugar: string;
  lugares: string;
  subTipoQuiniela: string;
  iniciada: boolean;
  apostadores: Apostador[];
  cerrando: boolean;
  intentoCierreId: string | null;
}

const TIPOS_QUINIELA = ["Ventaja", "Quiniela", "Mano a mano", "Pares y nones"];

// Filtros del Historial: por resultado del TALÓN completo (el color que
// eligió el operador al cerrarlo) y también por saldo del talón (más o menos
// dinero en juego). No se cuenta lo que hizo cada apuesta por separado.
type FiltroHistorial = "todas" | EstadoTalon | "saldo-desc" | "saldo-asc";
const FILTROS_HISTORIAL: { id: FiltroHistorial; etiqueta: string; estado?: EstadoTalon }[] = [
  { id: "todas", etiqueta: "Todas" },
  { id: "pendiente", etiqueta: "Por cerrar", estado: "pendiente" },
  { id: "rojo", etiqueta: "Rojo", estado: "rojo" },
  { id: "verde", etiqueta: "Verde", estado: "verde" },
  { id: "empate", etiqueta: "Empates", estado: "empate" },
  { id: "cancelada", etiqueta: "Canceladas", estado: "cancelada" },
  { id: "saldo-desc", etiqueta: "Más saldo" },
  { id: "saldo-asc", etiqueta: "Menos saldo" },
];

function slotVacio(): Slot {
  return {
    tipo: "Apuesta",
    nombre: "",
    numJugada: "",
    rojo: "",
    verde: "",
    invertido: false,
    montoLugar: "",
    lugares: "",
    subTipoQuiniela: "Quiniela",
    iniciada: false,
    apostadores: [],
    cerrando: false,
    intentoCierreId: null,
  };
}

// El "evento" que viaja al backend combina palenque + N# jugada, para que
// dos jugadas del mismo palenque con número distinto se cierren por
// separado (si no llevan número, el palenque completo es un solo evento).
function eventoDeSlot(s: Slot): string {
  return s.numJugada ? `${s.nombre} #${s.numJugada}` : s.nombre;
}

// Inverso de eventoDeSlot -- para reconstruir nombre/numJugada de un evento
// que ya existe en el backend (abierto en otra sesión, otro dispositivo, o
// antes de recargar la página) y así poder representarlo en un slot local.
function partesDeEvento(evento: string): { nombre: string; numJugada: string } {
  const m = evento.match(/^(.*) #(\d+)$/);
  return m ? { nombre: m[1], numJugada: m[2] } : { nombre: evento, numJugada: "" };
}

function generarIntentoId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `intento-${Date.now()}-${Math.random()}`;
}

type Tab = "jugadas" | "clientes" | "historial";
type ResultadoEvento = "rojo" | "verde" | "empate" | "cancelada";

export default function PanelOperador() {
  const { sesion, cargando } = useSesion("operador");
  const [tab, setTab] = useState<Tab>("jugadas");

  const [clientes, setClientes] = useState<ClienteBusqueda[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [clienteElegido, setClienteElegido] = useState<ClienteBusqueda | null>(null);
  const [monto, setMonto] = useState("");
  const [intentoId, setIntentoId] = useState(generarIntentoId());
  const [enviando, setEnviando] = useState(false);
  const [conexionLenta, setConexionLenta] = useState(false);
  const [mensaje, setMensaje] = useState<DatosToast | null>(null);
  // Números de palenque ya usados, por nombre de palenque (para avisar si se repite).
  const [numerosUsados, setNumerosUsados] = useState<{ nombre: string; numeros: string[] } | null>(null);
  const [jugadaError, setJugadaError] = useState("");

  // ── Slots en paralelo ──
  const [slots, setSlots] = useState<Slot[]>(() => [
    slotVacio(),
    slotVacio(),
    slotVacio(),
    slotVacio(),
    slotVacio(),
  ]);
  const [slotActivo, setSlotActivo] = useState(0);
  const [slotsRevelados, setSlotsRevelados] = useState([true, false, false, false, false]);
  // Nombres de equipo por evento -- JUGADAS no tiene columnas para esto, así
  // que solo vive en memoria del navegador mientras dure la sesión (igual
  // que _nombresEquipos en v2).
  const [nombresEquipos, setNombresEquipos] = useState<
    Record<string, { rojo: string; verde: string; invertido: boolean }>
  >({});

  const [eventosAbiertos, setEventosAbiertos] = useState<EventoAbierto[]>([]);
  // Los palenques abiertos se muestran como pestañas (una tarjeta a la vez)
  // en vez de apilados -- con varios abiertos en paralelo, apilar todo
  // desbordaba la pantalla hacia abajo sin límite.
  const [palenqueTabActivo, setPalenqueTabActivo] = useState<string | null>(null);
  const [modalResultado, setModalResultado] = useState<{
    evento: string;
    datos: EventoAbierto;
    rojoNombre: string;
    verdeNombre: string;
  } | null>(null);
  const [resultadoElegido, setResultadoElegido] = useState<ResultadoEvento | null>(null);

  const [apostadorNombre, setApostadorNombre] = useState("");
  const [apostadorPts, setApostadorPts] = useState("");
  const [apostadorCarta, setApostadorCarta] = useState("");
  const [quinielaError, setQuinielaError] = useState("");

  const [historial, setHistorial] = useState<Jugada[]>([]);
  const [filtroHistorial, setFiltroHistorial] = useState<FiltroHistorial>("todas");
  const [apuestaAEditar, setApuestaAEditar] = useState<Jugada | null>(null);
  // Talón abierto en el modal (nombre del evento) o null si está cerrado.
  const [talonAbierto, setTalonAbierto] = useState<string | null>(null);

  const slotActivoObj = slots[slotActivo];
  const quinielaEnSlot1 = slots[0].tipo === "Quiniela";
  const paso: "definir" | "apuesta" | "quiniela" = !slotActivoObj.iniciada
    ? "definir"
    : slotActivoObj.tipo === "Quiniela"
      ? "quiniela"
      : "apuesta";

  function actualizarSlot(indice: number, patch: Partial<Slot>) {
    setSlots((prev) => prev.map((s, i) => (i === indice ? { ...s, ...patch } : s)));
  }
  function actualizarSlotActivo(patch: Partial<Slot>) {
    actualizarSlot(slotActivo, patch);
  }
  function revelarSiguienteSlot(indice: number) {
    setSlotsRevelados((prev) => {
      if (indice + 1 >= prev.length || prev[indice + 1]) return prev;
      const siguiente = [...prev];
      siguiente[indice + 1] = true;
      return siguiente;
    });
  }

  // Cada una atrapa su propio error -- así un token vencido o cualquier
  // falla de red queda como un mensaje manejable en pantalla en vez de un
  // "Runtime Error" de Next.js.
  // silencioso=true cuando se llama justo después de una acción que YA
  // mostró su propio toast de éxito -- si no, un hipo aquí podía pisar el
  // "registrada con éxito" que el usuario acababa de ver.
  async function cargarClientes(silencioso = false) {
    try {
      setClientes(await api.get<ClienteBusqueda[]>("/operador/clientes"));
    } catch (e) {
      if (!silencioso) {
        setMensaje({ tipo: "error", texto: e instanceof ErrorApi ? e.message : "No se pudo cargar la lista de clientes." });
      }
    }
  }
  async function cargarEventos(silencioso = false) {
    try {
      const r = await api.get<{ eventos: EventoAbierto[] }>("/operador/eventos-abiertos");
      setEventosAbiertos(r.eventos);
    } catch (e) {
      if (!silencioso) {
        setMensaje({ tipo: "error", texto: e instanceof ErrorApi ? e.message : "No se pudieron cargar los eventos." });
      }
    }
  }
  async function cargarHistorial(silencioso = false) {
    try {
      const r = await api.get<{ jugadas: Jugada[] }>("/operador/historial");
      setHistorial(r.jugadas);
      return r.jugadas;
    } catch (e) {
      if (!silencioso) {
        setMensaje({ tipo: "error", texto: e instanceof ErrorApi ? e.message : "No se pudo cargar el historial." });
      }
      return null;
    }
  }

  // Solo la primera vez que hay sesión (useSesion primero pone la sesión
  // guardada en localStorage y luego la reemplaza por la revalidada contra
  // el backend -- sin este candado, esto se disparaba dos veces seguidas).
  const yaCargado = useRef(false);
  useEffect(() => {
    if (!sesion || yaCargado.current) return;
    yaCargado.current = true;
    cargarClientes();
    cargarEventos();
    cargarHistorial();
  }, [sesion]);

  // Valida el número de palenque en cuanto el operador termina de escribir
  // nombre + número -- con debounce para no pegarle al backend en cada tecla.
  const nombrePalenque = slotActivoObj.nombre.trim();
  const numeroPalenque = slotActivoObj.numJugada.trim();
  const esApuesta = slotActivoObj.tipo === "Apuesta";
  // Derivado (no estado): solo cuenta si la lista consultada es del palenque que se está escribiendo.
  const numeroRepetido =
    esApuesta &&
    nombrePalenque !== "" &&
    numeroPalenque !== "" &&
    numerosUsados?.nombre === nombrePalenque &&
    numerosUsados.numeros.includes(numeroPalenque);

  useEffect(() => {
    if (!esApuesta || !nombrePalenque || !numeroPalenque) return;
    const temporizador = setTimeout(async () => {
      try {
        const r = await api.get<{ numeros: string[] }>(
          `/operador/numeros-usados?nombre_palenque=${encodeURIComponent(nombrePalenque)}`,
        );
        setNumerosUsados({ nombre: nombrePalenque, numeros: r.numeros });
      } catch {
        // si falla la validación, no bloquea el flujo -- el backend igual
        // no impide registrar, esto es solo un aviso preventivo
      }
    }, 400);
    return () => clearTimeout(temporizador);
  }, [esApuesta, nombrePalenque, numeroPalenque]);

  // Coordina la barra de slots con la realidad del backend: un palenque
  // abierto en otra sesión (u olvidado tras recargar la página, ya que los
  // slots son memoria local del navegador) no aparecía en la barra de
  // arriba aunque sí estuviera en "Palenques abiertos". Acomoda cada evento
  // huérfano en el primer slot realmente vacío (sin iniciar y sin texto sin
  // guardar) para no pisar lo que el operador esté escribiendo.
  useEffect(() => {
    // Sincroniza con datos externos (eventos del backend); el updater funcional evita pisar lo que se escribe.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSlots((prevSlots) => {
      const nuevos = [...prevSlots];
      const revelar: number[] = [];
      let cambio = false;

      for (const ev of eventosAbiertos) {
        const yaRepresentado = nuevos.some(
          (s) => s.tipo === "Apuesta" && s.iniciada && eventoDeSlot(s) === ev.evento,
        );
        if (yaRepresentado) continue;

        const idxLibre = nuevos.findIndex(
          (s, i) =>
            !s.iniciada &&
            s.nombre.trim() === "" &&
            s.numJugada.trim() === "" &&
            !(i === 0 && nuevos[0].tipo === "Quiniela"),
        );
        if (idxLibre === -1) continue; // sin espacio: esa jugada solo se ve en "Palenques abiertos"

        const { nombre, numJugada } = partesDeEvento(ev.evento);
        nuevos[idxLibre] = {
          ...slotVacio(),
          tipo: "Apuesta",
          nombre,
          numJugada,
          rojo: ev.equipo_rojo ?? "",
          verde: ev.equipo_verde ?? "",
          iniciada: true,
        };
        revelar.push(idxLibre);
        cambio = true;
      }

      if (!cambio) return prevSlots;
      setSlotsRevelados((prev) => {
        const siguiente = [...prev];
        revelar.forEach((i) => {
          siguiente[i] = true;
        });
        return siguiente;
      });
      return nuevos;
    });
  }, [eventosAbiertos]);

  const sugerencias =
    busqueda.length > 0
      ? clientes.filter(
          (c) =>
            c.alias.toLowerCase().includes(busqueda.toLowerCase()) || c.celular.includes(busqueda),
        )
      : [];

  // Mismo rango que v2 (operador.html: apMonto/quMontoLugar min=500 max=1000000)
  // y que el backend -- se valida aquí también para deshabilitar los botones
  // ANTES de mandar la petición, no solo después.
  const montoNum = Number(monto);
  const montoValido = monto !== "" && montoNum >= 500 && montoNum <= 1_000_000;
  const montoLugarNum = Number(slotActivoObj.montoLugar);
  const montoLugarValido =
    slotActivoObj.montoLugar !== "" && montoLugarNum >= 500 && montoLugarNum <= 1_000_000;

  // Un palenque solo se puede cerrar si ya hay apuestas de los DOS colores
  // -- si solo apostaron a uno, todavía no hay contra quién cerrar (mismo
  // candado que ya se agregó en el backend, esto solo evita el viaje al
  // servidor para que el error se vea antes de intentar).
  const eventoActivoDatos = eventosAbiertos.find((e) => e.evento === eventoDeSlot(slotActivoObj));
  const puedeCerrarApuesta = !!eventoActivoDatos && eventoActivoDatos.vol_rojo > 0 && eventoActivoDatos.vol_verde > 0;

  function elegirTipo(tipo: "Apuesta" | "Quiniela") {
    // La Quiniela solo existe una a la vez y siempre en el slot 1 -- nunca
    // en paralelo con otra. Cambiar de tipo siempre reinicia el paso de ESE
    // slot a "definir", aunque ya tuviera una jugada del otro tipo iniciada.
    const indice = tipo === "Quiniela" ? 0 : slotActivo;
    setSlotActivo(indice);
    setJugadaError("");
    actualizarSlot(indice, { tipo, iniciada: false });
  }

  function elegirSlot(indice: number) {
    setSlotActivo(indice);
    setJugadaError("");
  }

  function cambiarPosicion() {
    actualizarSlotActivo({ invertido: !slotActivoObj.invertido });
  }

  function iniciarJugada() {
    const s = slotActivoObj;
    if (s.tipo === "Quiniela") {
      if (!s.nombre.trim()) {
        setJugadaError("Ponle un nombre a la quiniela antes de iniciar.");
        return;
      }
      if (!montoLugarValido) {
        setJugadaError("El monto por lugar debe ser entre $500 y $1,000,000.");
        return;
      }
      setJugadaError("");
      actualizarSlotActivo({ iniciada: true, apostadores: [], cerrando: false, intentoCierreId: null });
      revelarSiguienteSlot(slotActivo);
      return;
    }

    const nombre = s.nombre.trim();
    const numero = s.numJugada.trim();
    if (!nombre) {
      setJugadaError("Ponle un nombre a la apuesta antes de iniciar.");
      return;
    }
    if (numeroRepetido) {
      setJugadaError(`Ya existe la jugada número ${numero} para el palenque "${nombre}".`);
      return;
    }
    // El N# de jugada no se puede repetir para el MISMO palenque -- primero
    // se revisa contra los otros slots activos en este navegador.
    if (numero) {
      const yaExisteLocal = slots.some(
        (otro, idx) =>
          idx !== slotActivo &&
          otro.iniciada &&
          otro.tipo === "Apuesta" &&
          otro.nombre === nombre &&
          otro.numJugada === numero,
      );
      if (yaExisteLocal) {
        setJugadaError(`Ya existe la jugada número ${numero} para el palenque "${nombre}".`);
        return;
      }
    }
    setJugadaError("");

    const evento = eventoDeSlot(s);
    setNombresEquipos((prev) => ({ ...prev, [evento]: { rojo: s.rojo, verde: s.verde, invertido: s.invertido } }));
    actualizarSlotActivo({ iniciada: true });
    revelarSiguienteSlot(slotActivo);
    setClienteElegido(null);
    setBusqueda("");
    setMonto("");
  }

  function volverALaJugada() {
    actualizarSlotActivo({ iniciada: false });
  }

  async function apostar(color: "rojo" | "verde") {
    if (!clienteElegido || !montoValido) return;
    const evento = eventoDeSlot(slotActivoObj);
    setEnviando(true);
    setMensaje(null);
    const avisoLento = setTimeout(() => setConexionLenta(true), 9000);

    try {
      await api.post("/apuestas", {
        intento_id: intentoId,
        evento,
        cliente_celular: clienteElegido.celular,
        color,
        monto: Number(monto),
        // Se manda en cada apuesta (no solo la primera) para que si el
        // nombre del equipo no quedó guardado en jugadas anteriores de este
        // mismo evento, se rellene con la siguiente que sí lo traiga.
        equipo_rojo: slotActivoObj.rojo || undefined,
        equipo_verde: slotActivoObj.verde || undefined,
      });
      // Se limpian cliente y monto pero se queda en el mismo palenque -- así
      // el operador sigue registrando apuestas de otros clientes contra la
      // misma jugada sin repetir nada.
      setClienteElegido(null);
      setBusqueda("");
      setMonto("");
      setIntentoId(generarIntentoId()); // libera el intento_id, la siguiente apuesta es nueva
      await Promise.all([cargarClientes(true), cargarEventos(true), cargarHistorial(true)]);
      setMensaje({ tipo: "ok", texto: `Apuesta ${color} registrada a ${clienteElegido.alias}.` });
    } catch (e) {
      setMensaje({ tipo: "error", texto: e instanceof ErrorApi ? e.message : "No se pudo registrar." });
    } finally {
      clearTimeout(avisoLento);
      setConexionLenta(false);
      setEnviando(false);
    }
  }

  // ── Quiniela activa: agregar apostadores y cerrar ──
  function agregarApostador() {
    const s = slotActivoObj;
    const nombre = apostadorNombre.trim();
    if (!nombre) {
      setQuinielaError("Escribe el nombre del apostador.");
      return;
    }
    const maxLugares = parseInt(s.lugares, 10) || 0;
    if (maxLugares && s.apostadores.length >= maxLugares) {
      setQuinielaError(`Ya se llenaron los ${maxLugares} lugares.`);
      return;
    }
    setQuinielaError("");
    const esPares = s.subTipoQuiniela === "Pares y nones";
    const nuevo: Apostador = {
      nombre,
      lugar: s.apostadores.length + 1,
      ganador: false,
      pts: esPares ? apostadorPts : "",
      carta: esPares ? apostadorCarta.trim() : "",
    };
    actualizarSlotActivo({ apostadores: [...s.apostadores, nuevo] });
    setApostadorNombre("");
    setApostadorPts("");
    setApostadorCarta("");
  }

  function toggleGanadorApostador(indice: number) {
    const s = slotActivoObj;
    if (!s.cerrando) return;
    const apostadores = s.apostadores.map((a, i) => (i === indice ? { ...a, ganador: !a.ganador } : a));
    actualizarSlotActivo({ apostadores });
  }

  function iniciarCierreQuiniela() {
    const s = slotActivoObj;
    if (!s.apostadores.length) {
      setQuinielaError("Agrega al menos un apostador antes de cerrar.");
      return;
    }
    setQuinielaError("");
    if (!s.cerrando) {
      actualizarSlotActivo({ cerrando: true });
      return;
    }
    confirmarCierreQuiniela();
  }

  async function confirmarCierreQuiniela() {
    const s = slotActivoObj;
    // Mismo intento_id mientras se reintente ESTE cierre -- si la conexión
    // se corta a medio camino y el operador vuelve a tocar "Confirmar
    // cierre", el backend reconoce que ya pagó esta quiniela y no la paga
    // dos veces.
    const intentoIdQuiniela = s.intentoCierreId ?? generarIntentoId();
    if (!s.intentoCierreId) actualizarSlotActivo({ intentoCierreId: intentoIdQuiniela });

    setEnviando(true);
    try {
      await api.post("/quinielas", {
        intento_id: intentoIdQuiniela,
        nombre: s.nombre,
        sub_tipo: s.subTipoQuiniela,
        monto_lugar: Number(s.montoLugar),
        apostadores: s.apostadores.map((a) => ({
          nombre: a.nombre,
          lugar: a.lugar,
          ganador: a.ganador,
          pts: a.pts,
          carta: a.carta,
        })),
      });
      setSlots((prev) => prev.map((sl, i) => (i === slotActivo ? slotVacio() : sl)));
      await cargarHistorial(true);
      setMensaje({ tipo: "ok", texto: `Quiniela "${s.nombre}" cerrada.` });
    } catch (e) {
      // Se deja "cerrando" en true a propósito -- así el botón sigue en
      // "Confirmar cierre" y el operador puede reintentar con el MISMO
      // intento_id sin volver a marcar ganadores.
      setMensaje({ tipo: "error", texto: e instanceof ErrorApi ? e.message : "No se pudo cerrar la quiniela." });
    } finally {
      setEnviando(false);
    }
  }

  // ── Modal "¿Quién ganó?" ──
  function abrirModalResultado() {
    const s = slotActivoObj;
    const evento = eventoDeSlot(s);
    const datos =
      eventosAbiertos.find((e) => e.evento === evento) ?? {
        evento,
        apuestas: 0,
        vol_rojo: 0,
        vol_verde: 0,
        equipo_rojo: null,
        equipo_verde: null,
        detalle: [],
      };
    setModalResultado({ evento, datos, rojoNombre: s.rojo || "Rojo", verdeNombre: s.verde || "Verde" });
    setResultadoElegido(null);
  }

  async function confirmarResultado() {
    if (!modalResultado || !resultadoElegido) return;
    setEnviando(true);
    try {
      await api.post(`/eventos/${encodeURIComponent(modalResultado.evento)}/cerrar`, {
        color_ganador: resultadoElegido,
      });
      setSlots((prev) => prev.map((sl, i) => (i === slotActivo ? slotVacio() : sl)));
      setModalResultado(null);
      setResultadoElegido(null);
      await Promise.all([cargarEventos(true), cargarHistorial(true), cargarClientes(true)]);
      setMensaje({ tipo: "ok", texto: `"${modalResultado.evento}" cerrado (${resultadoElegido}).` });
    } catch (e) {
      setMensaje({ tipo: "error", texto: e instanceof ErrorApi ? e.message : "No se pudo cerrar." });
    } finally {
      setEnviando(false);
    }
  }

  // Guarda UNA apuesta concreta (la del modal individual o una fila del modal
  // del talón). Devuelve true si quedó guardada, para que el que llama decida
  // si cierra su modal.
  async function actualizarApuesta(
    apuesta: Jugada,
    datos: {
      monto: number;
      color: "rojo" | "verde";
      nombre: string;
      numJugada: string;
    },
  ): Promise<boolean> {
    setEnviando(true);
    try {
      const eventoAnterior = apuesta.evento;
      const evento = datos.numJugada ? `${datos.nombre} #${datos.numJugada}` : datos.nombre;
      const r = await api.put<{ ajuste: number }>(`/apuestas/${apuesta.id}`, {
        monto_nuevo: datos.monto,
        color_nuevo: datos.color,
        evento_nuevo: evento,
        intento_id: generarIntentoId(), // si la red repite el envío, el servidor no ajusta dos veces
      });
      // Si esa jugada estaba abierta en un slot, que el slot muestre el
      // nombre nuevo (si no, quedaría apuntando a un evento que ya no existe).
      if (evento !== eventoAnterior) {
        setSlots((prev) =>
          prev.map((s) =>
            s.tipo === "Apuesta" && s.iniciada && eventoDeSlot(s) === eventoAnterior
              ? { ...s, nombre: datos.nombre, numJugada: datos.numJugada }
              : s,
          ),
        );
        // El modal del talón sigue abierto, ahora con el nombre nuevo.
        setTalonAbierto((prev) => (prev === eventoAnterior ? evento : prev));
      }
      await Promise.all([cargarHistorial(true), cargarEventos(true), cargarClientes(true)]);
      setMensaje({
        tipo: "ok",
        texto:
          r.ajuste !== 0
            ? `Apuesta actualizada. Saldo del cliente ajustado en ${r.ajuste > 0 ? "+" : "−"}$${Math.abs(r.ajuste).toLocaleString("es-MX")}.`
            : "Apuesta actualizada.",
      });
      return true;
    } catch (e) {
      setMensaje({ tipo: "error", texto: e instanceof ErrorApi ? e.message : "No se pudo editar." });
      return false;
    } finally {
      setEnviando(false);
    }
  }

  // Modal de una sola apuesta (pestaña Clientes / botón Editar del historial).
  async function guardarEdicion(datos: {
    monto: number;
    color: "rojo" | "verde";
    nombre: string;
    numJugada: string;
  }) {
    if (!apuestaAEditar) return;
    const guardada = await actualizarApuesta(apuestaAEditar, datos);
    if (guardada) setApuestaAEditar(null);
  }

  // No se borra: queda como "cancelada" en el historial y se devuelve el
  // dinero al cliente (si había ganado, también el corretaje de la casa).
  async function anularApuesta(apuesta: Jugada) {
    setEnviando(true);
    try {
      const eventoAnulado = apuesta.evento;
      const r = await api.borrar<{ devuelto: number }>(`/apuestas/${apuesta.id}?intento_id=${generarIntentoId()}`);
      if (apuestaAEditar?.id === apuesta.id) setApuestaAEditar(null);
      const jugadas = await cargarHistorial(true);
      await Promise.all([cargarEventos(true), cargarClientes(true)]);
      // Si esa jugada ya no tiene apuestas pendientes, el slot local deja de
      // representar algo real: se libera para no intentar cerrar un evento vacío.
      if (jugadas && !jugadas.some((j) => j.evento === eventoAnulado && j.resultado === "")) {
        setSlots((prev) =>
          prev.map((s) =>
            s.tipo === "Apuesta" && s.iniciada && eventoDeSlot(s) === eventoAnulado ? slotVacio() : s,
          ),
        );
      }
      // Si el talón se quedó sin ninguna apuesta, se cierra su modal.
      if (jugadas && !jugadas.some((j) => j.evento === eventoAnulado)) setTalonAbierto(null);
      setMensaje({
        tipo: "ok",
        texto:
          r.devuelto > 0
            ? `Apuesta anulada. Se devolvieron $${r.devuelto.toLocaleString("es-MX")} al cliente.`
            : "Apuesta anulada.",
      });
    } catch (e) {
      setMensaje({ tipo: "error", texto: e instanceof ErrorApi ? e.message : "No se pudo anular." });
    } finally {
      setEnviando(false);
    }
  }

  // Agrupado por talón (evento): la tarjeta abre un modal con los clientes
  // que apostaron ahí, cada uno con su monto editable. El orden de
  // `historial` (fecha desc) se conserva, así el talón más reciente va primero.
  // OJO: se agrupa SIEMPRE con el historial completo; el filtro se aplica
  // después, al talón entero, porque el resultado (y su valor) es del talón.
  const talones = useMemo(() => {
    const mapa = new Map<string, Jugada[]>();
    for (const j of historial) {
      const lista = mapa.get(j.evento);
      if (lista) lista.push(j);
      else mapa.set(j.evento, [j]);
    }
    return [...mapa.entries()].map(([evento, jugadas]) => {
      const resultado = resultadoTalon(jugadas);
      return {
        evento,
        jugadas,
        total: jugadas.reduce((s, j) => s + j.monto, 0),
        ultima: jugadas[0]?.fecha ?? "",
        resultado,
      };
    });
  }, [historial]);

  // El filtro del Historial es sobre el talón completo, no sobre cada apuesta.
  // "Más/Menos saldo" no filtra: ordena todos los talones por su total.
  const talonesFiltrados = useMemo(() => {
    if (filtroHistorial === "saldo-desc") return [...talones].sort((a, b) => b.total - a.total);
    if (filtroHistorial === "saldo-asc") return [...talones].sort((a, b) => a.total - b.total);
    if (filtroHistorial === "todas") return talones;
    return talones.filter((t) => t.resultado.estado === filtroHistorial);
  }, [talones, filtroHistorial]);

  // Cuántos talones hay de cada resultado: se muestra en el selector.
  const conteosHistorial = useMemo(() => {
    const conteo: Record<EstadoTalon, number> = {
      pendiente: 0,
      rojo: 0,
      verde: 0,
      empate: 0,
      cancelada: 0,
    };
    for (const t of talones) conteo[t.resultado.estado]++;
    return conteo;
  }, [talones]);

  const talonSeleccionado = talones.find((g) => g.evento === talonAbierto) ?? null;

  // Qué recorrido de ayuda toca según lo que está en pantalla (textos en shared/guia/recorridos.ts).
  function pantallaDeAyuda(): Pantalla {
    if (apuestaAEditar) return "operadorEditar";
    if (modalResultado) return "operadorCerrar";
    if (tab === "historial") return "operadorHistorial";
    if (tab === "clientes") return "operadorClientes";
    if (paso === "apuesta") return "operadorApuesta";
    if (paso === "quiniela") return "operadorQuiniela";
    return "operadorJugadas";
  }
  const pantallaGuia = pantallaDeAyuda();

  // Con hasta 5 jugadas abiertas en paralelo, hace falta dejar claro a qué
  // slot corresponde cada tarjeta de "Palenques abiertos".
  function slotDeEvento(evento: string): number | null {
    for (let i = 0; i < slots.length; i++) {
      if (slots[i].tipo === "Apuesta" && slots[i].iniciada && eventoDeSlot(slots[i]) === evento) return i + 1;
    }
    return null;
  }

  if (cargando || !sesion) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center">
        <span className="spinner-grande" />
      </div>
    );
  }

  return (
    <div>
      {/* Encabezado y menú fijos; solo el contenido hace scroll (shared/ui/PantallaApp.tsx). */}
      <PantallaApp
        encabezado={<PanelHeader titulo={tab === "jugadas" ? "Nueva jugada" : tab === "clientes" ? "Mis clientes" : "Historial"} alias={sesion.alias} />}
        pie={
    <BottomNav
            activo={tab}
            onCambiar={(id) => {
              setTab(id as Tab);
              if (id === "clientes") cargarClientes(true); // saldos al día al abrir la pestaña
            }}
            items={[
              { id: "jugadas", etiqueta: "Jugadas", icono: <span>🎯</span> },
              { id: "clientes", etiqueta: "Clientes", icono: <span>👥</span> },
              { id: "historial", etiqueta: "Historial", icono: <span>📋</span> },
            ]}
          />
        }
      >

      <Toast datos={mensaje} onCerrar={() => setMensaje(null)} />

      {/* Celular: una columna. Tablet: más ancha. PC: jugada a la izquierda y palenques a la derecha. */}
      <main className="p-4 max-w-lg md:max-w-2xl lg:max-w-6xl mx-auto flex flex-col gap-4">
        {conexionLenta && (
          <p className="text-sm text-amber-300">Tu conexión está lenta, espera un momento…</p>
        )}

        {tab === "jugadas" && (
          <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
            <div className="flex flex-col gap-4 min-w-0">
            {/* Encabezado persistente: Tipo + Slots, siempre visible sin
                importar el paso. */}
            <section className="bg-card border border-border rounded-2xl p-4">
              <p className="font-display text-gold text-xl tracking-wide mb-3">Nueva jugada</p>
              <div data-guia="op-tipo" className="flex gap-2 mb-3">
                <button
                  type="button"
                  onClick={() => elegirTipo("Apuesta")}
                  className={`flex-1 py-3.5 rounded-2xl font-black text-sm transition-all active:scale-95 ${
                    slotActivoObj.tipo === "Apuesta" ? "bg-gold text-navy shadow-gold" : "bg-navy/60 border border-border text-white/50"
                  }`}
                >
                  🎲 Apuesta
                </button>
                <button
                  type="button"
                  onClick={() => elegirTipo("Quiniela")}
                  className={`flex-1 py-3.5 rounded-2xl font-black text-sm transition-all active:scale-95 ${
                    slotActivoObj.tipo === "Quiniela" && slotActivo === 0
                      ? "bg-gold text-navy shadow-gold"
                      : "bg-navy/60 border border-border text-white/50"
                  }`}
                >
                  📋 Quiniela
                </button>
              </div>

              <div data-guia="op-slots" className="flex items-center justify-around bg-navy/60 border border-border rounded-2xl p-2 gap-1">
                {slots.map((s, i) => {
                  const visible = quinielaEnSlot1 ? i === 0 : slotsRevelados[i];
                  if (!visible) return null;
                  const activo = i === slotActivo;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => elegirSlot(i)}
                      className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 px-1 rounded-xl font-black text-sm transition-all active:scale-95 ${
                        activo ? "bg-gold text-navy shadow-gold" : "text-white/40"
                      }`}
                    >
                      <span>{i + 1}</span>
                      <span className="text-[.6rem] font-bold normal-case leading-none truncate max-w-full opacity-60">
                        {s.iniciada && s.nombre ? s.nombre : "Libre"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {paso === "definir" && (
              <section className="bg-card border border-border rounded-2xl p-4 flex flex-col gap-3">
                <Campo etiqueta="Tipo">
                  <div className="py-2.5 px-3 bg-white/[.04] border border-border/60 rounded-xl font-bold">
                    {slotActivoObj.tipo}
                  </div>
                </Campo>

                {slotActivoObj.tipo === "Apuesta" ? (
                  <>
                    <div data-guia="op-palenque" className="grid grid-cols-[1fr_auto] gap-3">
                      <Campo etiqueta="Nombre del palenque">
                        <input
                          value={slotActivoObj.nombre}
                          maxLength={LIMITES.nombreEvento}
                          onChange={(e) => actualizarSlotActivo({ nombre: limpiarTexto(e.target.value, LIMITES.nombreEvento) })}
                          placeholder="Ej. Corrida principal"
                          className="w-full py-3 px-4 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none placeholder:text-white/25 placeholder:font-normal focus:border-gold"
                        />
                      </Campo>
                      <Campo etiqueta="N# Jugada">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={slotActivoObj.numJugada}
                          onChange={(e) => actualizarSlotActivo({ numJugada: limpiarDigitos(e.target.value, LIMITES.numeroJugada) })}
                          onKeyDown={soloDigitos}
                          placeholder="1"
                          className={`w-16 py-3 px-3 bg-white/[.06] border-2 rounded-xl font-bold text-center outline-none placeholder:text-white/25 focus:border-gold ${
                            numeroRepetido ? "border-red-500/60" : "border-border/80"
                          }`}
                        />
                      </Campo>
                    </div>

                    <button
                      type="button"
                      onClick={cambiarPosicion}
                      data-guia="op-posicion"
                      className="flex items-center gap-1 text-xs font-bold text-white/40 hover:text-gold transition-colors py-1 px-2 self-center"
                    >
                      <span>⇄</span> Cambiar posición
                    </button>

                    <div data-guia="op-equipos" className="grid grid-cols-2 gap-2 relative">
                      {(slotActivoObj.invertido
                        ? [
                            { color: "verde" as const, valor: slotActivoObj.verde },
                            { color: "rojo" as const, valor: slotActivoObj.rojo },
                          ]
                        : [
                            { color: "rojo" as const, valor: slotActivoObj.rojo },
                            { color: "verde" as const, valor: slotActivoObj.verde },
                          ]
                      ).map(({ color, valor }) => (
                        <div
                          key={color}
                          className={`border-t-2 rounded-t-lg bg-white/[.03] p-3 ${
                            color === "rojo" ? "border-red-500" : "border-green-500"
                          }`}
                        >
                          <div
                            className={`flex items-center gap-1.5 text-xs font-extrabold mb-1.5 ${
                              color === "rojo" ? "text-red-300" : "text-green-300"
                            }`}
                          >
                            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${color === "rojo" ? "bg-red-500" : "bg-green-500"}`} />
                            {color.toUpperCase()}
                          </div>
                          <input
                            value={valor}
                            maxLength={LIMITES.nombreEquipo}
                            onChange={(e) => {
                              const v = limpiarTexto(e.target.value, LIMITES.nombreEquipo);
                              actualizarSlotActivo(color === "rojo" ? { rojo: v } : { verde: v });
                            }}
                            placeholder="Nombre equipo"
                            className="w-full bg-transparent outline-none font-bold placeholder:text-white/25 placeholder:font-normal"
                          />
                        </div>
                      ))}
                      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/30 text-[.65rem] font-black bg-card px-1.5 rounded">
                        VS
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <Campo etiqueta="Tipo de quiniela">
                      <select
                        data-guia="op-q-tipo"
                        value={slotActivoObj.subTipoQuiniela}
                        onChange={(e) => actualizarSlotActivo({ subTipoQuiniela: e.target.value })}
                        className="campo"
                      >
                        {TIPOS_QUINIELA.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </Campo>
                    <Campo etiqueta="Nombre de quiniela">
                      <input
                        value={slotActivoObj.nombre}
                        maxLength={LIMITES.nombreEvento}
                        onChange={(e) => actualizarSlotActivo({ nombre: limpiarTexto(e.target.value, LIMITES.nombreEvento) })}
                        placeholder="Ej. 24 de Mayo Huamantla"
                        className="w-full py-3 px-4 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none placeholder:text-white/25 placeholder:font-normal focus:border-gold"
                      />
                    </Campo>
                    <div className="grid grid-cols-[1fr_auto] gap-3">
                      <Campo etiqueta="Monto por lugar" ayuda="$500–$1,000,000">
                        <input
                          type="text"
                          inputMode="numeric"
                          data-guia="op-q-monto"
                          value={slotActivoObj.montoLugar}
                          onChange={(e) => actualizarSlotActivo({ montoLugar: limpiarDigitos(e.target.value, 7) })}
                          onKeyDown={soloDigitos}
                          placeholder="500"
                          className="w-full py-3 px-4 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none placeholder:text-white/25 placeholder:font-normal focus:border-gold"
                        />
                      </Campo>
                      <Campo etiqueta="Lugares">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={slotActivoObj.lugares}
                          onChange={(e) => actualizarSlotActivo({ lugares: limpiarDigitos(e.target.value, LIMITES.lugares) })}
                          onKeyDown={soloDigitos}
                          placeholder="20"
                          className="w-16 py-3 px-3 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold text-center outline-none placeholder:text-white/25 focus:border-gold"
                        />
                      </Campo>
                    </div>
                  </>
                )}

                {jugadaError && <p className="text-red-300 text-xs font-bold">{jugadaError}</p>}

                <button
                  type="button"
                  onClick={iniciarJugada}
                  data-guia="op-iniciar"
                  className="w-full py-3 mt-1 bg-gradient-to-br from-gold to-gold-2 text-navy rounded-xl font-black transition-all active:scale-[.98] flex items-center justify-center gap-2"
                >
                  <span>▶</span> {slotActivoObj.tipo === "Quiniela" ? "Iniciar Quiniela" : "Iniciar Apuesta"}
                </button>
              </section>
            )}

            {paso === "apuesta" && (
              <section className="bg-card border border-border rounded-2xl p-4 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={volverALaJugada}
                  data-guia="op-volver"
                  className="self-start flex items-center gap-1.5 text-xs font-bold text-gold border border-gold/30 px-3 py-2 min-h-9 rounded-lg hover:bg-gold/10 transition-colors"
                >
                  ← Volver a la jugada
                </button>
                <p className="font-bold text-sm">
                  Registrar apuesta — <span className="text-gold">{eventoDeSlot(slotActivoObj)}</span>
                </p>

                <Campo etiqueta="Cliente">
                  <div className="relative">
                    <input
                      value={clienteElegido ? clienteElegido.alias : busqueda}
                      maxLength={LIMITES.alias}
                      onChange={(e) => {
                        setClienteElegido(null);
                        setBusqueda(limpiarTexto(e.target.value, LIMITES.alias));
                      }}
                      data-guia="op-cliente"
                      placeholder="Buscar por alias o celular…"
                      className="w-full py-3 px-4 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none placeholder:text-white/25 placeholder:font-normal focus:border-gold"
                    />
                    {sugerencias.length > 0 && !clienteElegido && (
                      <div className="sin-scrollbar absolute z-10 top-full left-0 right-0 mt-1 bg-card border border-border rounded-xl overflow-hidden max-h-56 overflow-y-auto animate-tarjeta">
                        {sugerencias.map((c) => (
                          <button
                            key={c.celular}
                            type="button"
                            onClick={() => {
                              setClienteElegido(c);
                              setBusqueda("");
                            }}
                            className="w-full text-left px-4 py-2.5 hover:bg-gold/10 border-b border-border/60 last:border-0"
                          >
                            <p className="font-bold text-sm">{c.alias}</p>
                            <p className="text-white/40 text-xs">
                              {c.celular} · saldo ${c.saldo.toLocaleString("es-MX")}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {!clienteElegido && busqueda.length > 0 && sugerencias.length === 0 && (
                    <p className="text-white/30 text-xs mt-1.5">Ningún cliente activo de tu negocio coincide.</p>
                  )}
                </Campo>

                <Campo etiqueta="Monto" ayuda="mín. $500 · máx. $1,000,000">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={monto}
                    onChange={(e) => setMonto(limpiarDigitos(e.target.value, 7))}
                    onKeyDown={soloDigitos}
                    data-guia="op-monto"
                    placeholder="500.00"
                    className="w-full py-3 px-4 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none placeholder:text-white/25 placeholder:font-normal focus:border-gold"
                  />
                  {monto !== "" && !montoValido && (
                    <p className="text-red-300 text-xs mt-1.5">Debe estar entre $500 y $1,000,000.</p>
                  )}
                </Campo>

                {/* Al tocar un color se registra la apuesta de inmediato, no
                    hace falta otro botón (igual que operador.html en v2). */}
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide text-white/50 mb-1.5">Color</p>
                  <div data-guia="op-colores" className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!clienteElegido || !montoValido || enviando}
                      onClick={() => apostar("rojo")}
                      className="py-3 rounded-xl font-black text-sm bg-red-500/10 border-2 border-red-500/30 text-red-300 disabled:opacity-40 disabled:pointer-events-none"
                    >
                      🔴 {slotActivoObj.rojo || "Rojo"}
                    </button>
                    <button
                      type="button"
                      disabled={!clienteElegido || !montoValido || enviando}
                      onClick={() => apostar("verde")}
                      className="py-3 rounded-xl font-black text-sm bg-green-500/10 border-2 border-green-500/30 text-green-300 disabled:opacity-40 disabled:pointer-events-none"
                    >
                      🟢 {slotActivoObj.verde || "Verde"}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!puedeCerrarApuesta}
                  onClick={abrirModalResultado}
                  data-guia="op-cerrar"
                  className="w-full py-3 bg-gradient-to-br from-gold to-gold-2 text-navy rounded-xl font-black transition-all active:scale-[.98] disabled:opacity-40 disabled:pointer-events-none"
                >
                  ✓ Cerrar apuesta
                </button>
                {!puedeCerrarApuesta && (
                  <p className="text-white/30 text-xs text-center -mt-1">
                    Necesitas al menos una apuesta de cada color (rojo y verde) para poder cerrar.
                  </p>
                )}
              </section>
            )}

            {paso === "quiniela" && (
              <section className="bg-card border border-border rounded-2xl p-4 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={volverALaJugada}
                  data-guia="op-volver"
                  className="self-start flex items-center gap-1.5 text-xs font-bold text-gold border border-gold/30 px-3 py-2 min-h-9 rounded-lg hover:bg-gold/10 transition-colors"
                >
                  ← Volver a la jugada
                </button>
                <p className="font-bold text-sm">
                  {slotActivoObj.nombre || `Quiniela ${slotActivo + 1}`} · {slotActivoObj.subTipoQuiniela}
                </p>

                {slotActivoObj.subTipoQuiniela === "Pares y nones" && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={apostadorPts}
                      onChange={(e) => setApostadorPts(limpiarDigitos(e.target.value, LIMITES.puntos))}
                      placeholder="Puntos"
                      className="w-full py-2.5 px-3 bg-white/[.06] border-2 border-border rounded-xl font-bold outline-none focus:border-gold"
                    />
                    <input
                      value={apostadorCarta}
                      maxLength={LIMITES.carta}
                      onChange={(e) => setApostadorCarta(limpiarTexto(e.target.value, LIMITES.carta))}
                      placeholder="Carta"
                      className="w-full py-2.5 px-3 bg-white/[.06] border-2 border-border rounded-xl font-bold outline-none focus:border-gold"
                    />
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    value={apostadorNombre}
                    maxLength={LIMITES.nombreApostador}
                    onChange={(e) => setApostadorNombre(limpiarTexto(e.target.value, LIMITES.nombreApostador))}
                    onKeyDown={(e) => e.key === "Enter" && agregarApostador()}
                    data-guia="op-q-apostador"
                    placeholder="Nombre del apostador"
                    className="flex-1 py-2.5 px-3 bg-white/[.06] border-2 border-border rounded-xl font-bold outline-none focus:border-gold"
                  />
                  <button
                    type="button"
                    onClick={agregarApostador}
                    className="px-4 rounded-xl font-black text-sm bg-gold text-navy transition-all active:scale-95"
                  >
                    + Agregar
                  </button>
                </div>

                {quinielaError && <p className="text-red-300 text-xs font-bold">{quinielaError}</p>}

                <button
                  type="button"
                  disabled={enviando}
                  onClick={iniciarCierreQuiniela}
                  data-guia="op-q-cerrar"
                  className="w-full py-3 bg-gradient-to-br from-gold to-gold-2 text-navy rounded-xl font-black transition-all active:scale-[.98] disabled:opacity-50"
                >
                  {slotActivoObj.cerrando ? "✓ Confirmar cierre" : "▶ Cerrar Quiniela"}
                </button>
              </section>
            )}

            </div>

            <div className="min-w-0 lg:sticky lg:top-24">
            {/* Columna/sección de apoyo: Palenques abiertos, salvo cuando hay
                una quiniela activa, donde se muestra su lista de apostadores. */}
            {paso === "quiniela" ? (
              <section>
                <div className="flex items-center justify-between mb-2">
                  <p className="font-bold text-sm">Apostadores</p>
                  <p className="text-white/40 text-xs">
                    {slotActivoObj.apostadores.length} lugares · Total $
                    {(slotActivoObj.apostadores.length * (Number(slotActivoObj.montoLugar) || 0)).toLocaleString("es-MX")}
                  </p>
                </div>
                <div data-guia="op-q-lista" className="max-h-[45dvh] lista-scroll flex flex-col gap-1.5">
                  {slotActivoObj.apostadores.length === 0 && (
                    <div className="bg-white/[.03] border border-border/60 rounded-xl p-4 text-center text-white/30 text-sm">
                      Sin apostadores aún.
                    </div>
                  )}
                  {slotActivoObj.apostadores.map((a, i) => {
                    const seleccionable = slotActivoObj.cerrando;
                    const extra =
                      a.pts || a.carta ? ` · ${a.pts ? `${a.pts} pts` : ""}${a.carta ? ` ${a.carta}` : ""}` : "";
                    return (
                      <button
                        key={i}
                        type="button"
                        disabled={!seleccionable}
                        onClick={() => toggleGanadorApostador(i)}
                        className={`flex items-center justify-between py-2.5 px-3 rounded-xl border transition-all text-left ${
                          seleccionable && a.ganador ? "bg-gold/10 border-gold" : "bg-white/[.03] border-border/60"
                        } ${seleccionable ? "active:scale-[.98]" : ""}`}
                      >
                        <span className="flex items-center gap-2 font-bold text-sm">
                          {seleccionable && <span>{a.ganador ? "🏆" : "⬜"}</span>}#{a.lugar} — {a.nombre}
                          {extra}
                        </span>
                        <span className="text-white/40 text-xs">
                          ${(Number(slotActivoObj.montoLugar) || 0).toLocaleString("es-MX")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : (
              <section data-guia="op-palenques">
                <div className="flex items-center justify-between mb-2">
                  <p className="font-bold text-sm">Palenques abiertos</p>
                  <button
                    onClick={() => cargarEventos()}
                    className="text-xs font-bold text-white/40 hover:text-gold transition-colors"
                  >
                    ↻ Actualizar
                  </button>
                </div>
                {eventosAbiertos.length === 0 && (
                  <div className="bg-card border border-border/80 rounded-2xl p-6 text-center text-white/30 text-sm">
                    No hay palenques con apuestas pendientes.
                  </div>
                )}
                {eventosAbiertos.length > 0 &&
                  (() => {
                    // Si el evento seleccionado ya cerró o no existe, se cae
                    // al primero disponible en vez de quedar en blanco.
                    const tabActivo = eventosAbiertos.some((e) => e.evento === palenqueTabActivo)
                      ? palenqueTabActivo
                      : eventosAbiertos[0].evento;
                    const evActivo = eventosAbiertos.find((e) => e.evento === tabActivo)!;
                    return (
                      <>
                        {eventosAbiertos.length > 1 && (
                          <div className="flex gap-1.5 mb-2 overflow-x-auto sin-scrollbar">
                            {eventosAbiertos.map((ev) => {
                              const slotNum = slotDeEvento(ev.evento);
                              const activo = ev.evento === tabActivo;
                              return (
                                <button
                                  key={ev.evento}
                                  type="button"
                                  onClick={() => setPalenqueTabActivo(ev.evento)}
                                  className={`flex-shrink-0 px-3 py-2 min-h-9 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                                    activo ? "bg-gold text-navy" : "bg-navy/60 border border-border text-white/50"
                                  }`}
                                >
                                  {slotNum ? `Slot ${slotNum} · ` : ""}
                                  {ev.evento}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <TarjetaEvento
                          evento={evActivo}
                          nombres={nombresEquipos[evActivo.evento]}
                          slotNum={slotDeEvento(evActivo.evento)}
                        />
                      </>
                    );
                  })()}
              </section>
            )}
            </div>
          </div>
        )}

        {tab === "clientes" && (
          <ListaClientes
            clientes={clientes}
            apuestas={historial}
            onEditarApuesta={(a) => setApuestaAEditar(a)}
            onActualizar={() => {
              void cargarClientes();
              void cargarHistorial(true);
            }}
          />
        )}

        {tab === "historial" && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              {/* Un solo selector en lugar de las pastillas: filtra por
                  resultado del talón completo o lo ordena por saldo. */}
              <select
                data-guia="op-filtros"
                value={filtroHistorial}
                onChange={(e) => setFiltroHistorial(e.target.value as FiltroHistorial)}
                aria-label="Filtrar u ordenar los talones"
                className="flex-1 min-h-9 rounded-lg bg-card border border-border text-xs font-bold px-3 py-2 text-white focus:border-gold focus:outline-none"
              >
                {FILTROS_HISTORIAL.map((f) => {
                  const n = f.estado
                    ? conteosHistorial[f.estado]
                    : f.id === "todas"
                      ? talones.length
                      : 0;
                  return (
                    <option key={f.id} value={f.id} className="bg-card text-white">
                      {f.etiqueta}
                      {n > 0 ? ` (${n})` : ""}
                    </option>
                  );
                })}
              </select>
              <button
                onClick={() => cargarHistorial()}
                data-guia="op-actualizar"
                className="flex-shrink-0 text-xs font-bold text-white/40 hover:text-gold transition-colors"
              >
                ↻ Actualizar
              </button>
            </div>

            {talonesFiltrados.length === 0 && (
              <p className="text-white/30 text-sm">
                {talones.length === 0
                  ? "No hay jugadas que mostrar."
                  : `No hay talones ${FILTROS_HISTORIAL.find((f) => f.id === filtroHistorial)?.etiqueta.toLowerCase() ?? ""}.`}
              </p>
            )}
            {/* Una tarjeta por talón. Al tocarla se abre el modal con TODOS
                los clientes que apostaron ahí y sus montos editables. */}
            <div data-guia="op-historial" className="grid content-start gap-2 lg:grid-cols-2 max-h-[65dvh] lista-scroll">
              {talonesFiltrados.map((g, indice) => {
                const jugadores = new Set(g.jugadas.map((j) => j.cliente_celular)).size;
                return (
                <button
                  key={g.evento}
                  type="button"
                  onClick={() => setTalonAbierto(g.evento)}
                  data-guia={indice === 0 ? "op-editar" : undefined}
                  className="bg-card/60 border border-border rounded-xl p-4 flex flex-col gap-2.5 text-left flex-shrink-0 hover:border-gold/60"
                >
                  {/* Arriba: nombre del talón y, a la derecha y bien grande,
                      el total que hay jugado. La fecha y los jugadores van
                      debajo para que se lean sin entrecerrar los ojos. */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex flex-col gap-1">
                      <p className="font-bold text-base leading-tight">{g.evento}</p>
                      <p className="text-white/45 text-xs tabular-nums">
                        {jugadores} {jugadores === 1 ? "jugador" : "jugadores"}
                        {g.ultima &&
                          ` · ${new Date(g.ultima).toLocaleString("es-MX", {
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}`}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      <span className="font-black text-xl text-gold tabular-nums leading-none">
                        {pesos(g.total)}
                      </span>
                      <span className="text-xs font-bold text-gold/70">Editar ›</span>
                    </div>
                  </div>
                  {/* Resultado del TALÓN completo: una franja de color bien
                      visible con el color del cierre y lo que hay de cada
                      lado. Los nombres de los clientes se ven al abrirlo. */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border px-3 py-2.5 ${claseEstadoTalon(g.resultado)}`}
                  >
                    <span className="text-base font-black uppercase tracking-wide">
                      {etiquetaEstadoTalon(g.resultado)}
                    </span>
                    <span className="text-xs font-semibold tabular-nums opacity-80">
                      {detalleEstadoTalon(g.jugadas)}
                    </span>
                  </div>
                </button>
                );
              })}
            </div>
          </section>
        )}
      </main>
      </PantallaApp>


      {modalResultado && (
        <ModalResultado
          modalResultado={modalResultado}
          resultadoElegido={resultadoElegido}
          enviando={enviando}
          onElegir={setResultadoElegido}
          onCambiar={() => setResultadoElegido(null)}
          onConfirmar={confirmarResultado}
          onCerrar={() => {
            setModalResultado(null);
            setResultadoElegido(null);
          }}
        />
      )}

      {talonSeleccionado && (
        <ModalTalon
          key={talonSeleccionado.evento}
          evento={talonSeleccionado.evento}
          jugadas={talonSeleccionado.jugadas}
          enviando={enviando}
          onGuardar={actualizarApuesta}
          onAnular={anularApuesta}
          onCerrar={() => setTalonAbierto(null)}
        />
      )}

      {apuestaAEditar && (
        <ModalEditarApuesta
          apuesta={apuestaAEditar}
          enviando={enviando}
          onCancelar={() => setApuestaAEditar(null)}
          onGuardar={guardarEdicion}
          onAnular={() => anularApuesta(apuestaAEditar)}
        />
      )}

      {/* En el palenque se trabaja desde el celular: igual que HGC, en celular se pide instalarla. */}
      <InstalarApp nombre="PeliStreams" forma="pantalla" />

      {/* Ayuda guiada (como HGC): sale sola la primera vez en cada parte; el "?" del encabezado la repite. */}
      <Recorrido key={pantallaGuia} pantalla={pantallaGuia} />
    </div>
  );
}

function TarjetaEvento({
  evento,
  nombres,
  slotNum,
}: {
  evento: EventoAbierto;
  nombres?: { rojo: string; verde: string; invertido: boolean };
  slotNum: number | null;
}) {
  // El nombre real guardado en la base (evento.equipo_rojo/verde) es la
  // fuente de verdad -- funciona entre sesiones/dispositivos. El mapa local
  // "nombres" solo se usa de respaldo si por lo que sea esa jugada nunca
  // trajo el nombre desde el backend.
  const nombreRojo = evento.equipo_rojo || nombres?.rojo || "Rojo";
  const nombreVerde = evento.equipo_verde || nombres?.verde || "Verde";
  const invertido = nombres?.invertido ?? false;

  function listaColor(color: "rojo" | "verde") {
    const filas = evento.detalle.filter((d) => d.color === color);
    if (!filas.length) {
      return <div className="text-white/20 text-[.7rem] text-center py-2 px-2">Sin apuestas</div>;
    }
    return filas.map((d, i) => (
      <div key={i} className="flex items-center justify-between px-2.5 py-1 text-xs">
        <span className="text-white/70 font-bold truncate">{d.alias}</span>
        <span className="text-white/50 font-bold flex-shrink-0 ml-1">${d.monto.toLocaleString("es-MX")}</span>
      </div>
    ));
  }

  const headerVerde = (
    <div key="header-verde" className="flex-1 py-2 px-2 bg-green-600/25 border-t-2 border-green-500">
      <span className="text-green-300 font-black text-sm truncate block">🟢 {nombreVerde}</span>
    </div>
  );
  const headerRojo = (
    <div key="header-rojo" className="flex-1 py-2 px-2 bg-red-600/25 border-t-2 border-red-500 border-l border-navy">
      <span className="text-red-300 font-black text-sm truncate block">🔴 {nombreRojo}</span>
    </div>
  );
  const columnaVerde = (
    <div key="columna-verde" className="py-1">
      {listaColor("verde")}
      <div className="flex items-center justify-between px-2.5 py-1.5 mt-1 border-t border-border/40 font-black text-xs text-green-300">
        <span>Total</span>
        <span>${evento.vol_verde.toLocaleString("es-MX")}</span>
      </div>
    </div>
  );
  const columnaRojo = (
    <div key="columna-rojo" className="py-1">
      {listaColor("rojo")}
      <div className="flex items-center justify-between px-2.5 py-1.5 mt-1 border-t border-border/40 font-black text-xs text-red-300">
        <span>Total</span>
        <span>${evento.vol_rojo.toLocaleString("es-MX")}</span>
      </div>
    </div>
  );

  return (
    <div className="bg-card border border-border/80 rounded-2xl overflow-hidden">
      <div className="p-4 pb-3">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          <div className="font-bold">{evento.evento}</div>
          {slotNum && (
            <span className="text-[.65rem] font-extrabold uppercase px-2 py-1 rounded-full bg-gold/15 text-gold whitespace-nowrap">
              Slot {slotNum}
            </span>
          )}
        </div>
        <div className="text-white/40 text-xs">{evento.apuestas} apuestas</div>
      </div>

      <div className="flex">{invertido ? [headerRojo, headerVerde] : [headerVerde, headerRojo]}</div>

      <div className="grid grid-cols-2 divide-x divide-border/60 border-t border-border/60 max-h-[160px] lista-scroll">
        {invertido ? [columnaRojo, columnaVerde] : [columnaVerde, columnaRojo]}
      </div>
    </div>
  );
}

function ModalResultado({
  modalResultado,
  resultadoElegido,
  enviando,
  onElegir,
  onCambiar,
  onConfirmar,
  onCerrar,
}: {
  modalResultado: { evento: string; datos: EventoAbierto; rojoNombre: string; verdeNombre: string };
  resultadoElegido: ResultadoEvento | null;
  enviando: boolean;
  onElegir: (r: ResultadoEvento) => void;
  onCambiar: () => void;
  onConfirmar: () => void;
  onCerrar: () => void;
}) {
  const { evento, datos, rojoNombre, verdeNombre } = modalResultado;

  return (
    <div className="fixed inset-0 bg-navy/90 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-sm bg-card border border-border rounded-2xl p-5 animate-tarjeta max-h-[90dvh] overflow-y-auto">
        {resultadoElegido === null ? (
          <>
            <div className="text-center mb-4">
              <p className="text-[.65rem] font-extrabold uppercase tracking-[.15em] text-white/40 mb-1">¿Quién ganó?</p>
              <p className="font-display text-gold text-xl tracking-wide">{evento}</p>
            </div>

            <div data-guia="op-r-ganador" className="flex gap-2 mb-2">
              <button
                type="button"
                onClick={() => onElegir("verde")}
                className="flex-1 py-3 px-2 rounded-xl bg-green-600/15 border-2 border-green-500/40 transition-all active:scale-95"
              >
                <div className="text-green-300 font-black text-sm truncate">🟢 {verdeNombre}</div>
                <div className="text-white/50 text-xs font-bold">${datos.vol_verde.toLocaleString("es-MX")}</div>
              </button>
              <button
                type="button"
                onClick={() => onElegir("rojo")}
                className="flex-1 py-3 px-2 rounded-xl bg-red-600/15 border-2 border-red-500/40 transition-all active:scale-95"
              >
                <div className="text-red-300 font-black text-sm truncate">🔴 {rojoNombre}</div>
                <div className="text-white/50 text-xs font-bold">${datos.vol_rojo.toLocaleString("es-MX")}</div>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onElegir("empate")}
              data-guia="op-r-empate"
              className="w-full py-2.5 rounded-xl bg-amber-500/10 border-2 border-amber-500/30 text-amber-300 font-black text-sm mb-2 transition-all active:scale-95"
            >
              ⚖ Empate
              <span className="block text-[10px] font-bold text-amber-200/70">murieron los dos gallos</span>
            </button>
            <button
              type="button"
              onClick={() => onElegir("cancelada")}
              data-guia="op-r-cancelada"
              className="w-full py-2.5 rounded-xl bg-white/[.04] border-2 border-border text-white/50 font-black text-sm mb-4 transition-all active:scale-95"
            >
              ✕ Cancelada
            </button>

            <button type="button" onClick={onCerrar} className="w-full text-center text-xs font-bold text-white/40 hover:text-gold transition-colors">
              ← Volver
            </button>
          </>
        ) : (
          <>
            {(() => {
              const esNeutro = resultadoElegido === "empate" || resultadoElegido === "cancelada";
              const nombreGanador = resultadoElegido === "rojo" ? rojoNombre : verdeNombre;
              const filas = esNeutro
                ? datos.detalle
                : datos.detalle.filter((d) => d.color === resultadoElegido);

              return (
                <>
                  <div className="text-center mb-1">
                    <p
                      className={`font-display text-xl tracking-wide ${
                        resultadoElegido === "empate"
                          ? "text-amber-300"
                          : resultadoElegido === "cancelada"
                            ? "text-white"
                            : resultadoElegido === "rojo"
                              ? "text-red-300"
                              : "text-green-300"
                      }`}
                    >
                      {resultadoElegido === "empate"
                        ? "⚖ Empate (murieron los dos gallos)"
                        : resultadoElegido === "cancelada"
                          ? "✕ Cancelada"
                          : `${resultadoElegido === "rojo" ? "🔴" : "🟢"} ${nombreGanador}`}
                    </p>
                    <p className="text-white/40 text-xs mb-3">
                      {esNeutro
                        ? "Se le devuelve su apuesta íntegra a todos, sin corretaje."
                        : `${filas.length} apostador${filas.length !== 1 ? "es" : ""} ganó${filas.length !== 1 ? "aron" : ""}`}
                    </p>
                  </div>

                  <div className="max-h-[45vh] overflow-y-auto mb-4">
                    {filas.length === 0 && (
                      <p className="text-white/30 text-sm text-center py-3">
                        {esNeutro ? "Sin apuestas registradas." : "Nadie apostó a este color."}
                      </p>
                    )}
                    {filas.map((d, i) => (
                      <div key={i} className="flex items-center justify-between px-2.5 py-1.5 text-sm border-b border-border/40">
                        <span className="font-bold">
                          {esNeutro ? "" : "🏆 "}
                          {d.alias}
                        </span>
                        <span className="text-white/50">${d.monto.toLocaleString("es-MX")}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={onCambiar}
                      className="flex-1 py-3 rounded-xl bg-white/[.04] border-2 border-border text-white/60 font-black text-sm transition-all active:scale-95"
                    >
                      ← Cambiar
                    </button>
                    <button
                      type="button"
                      disabled={enviando}
                      onClick={onConfirmar}
                      data-guia="op-r-confirmar"
                      className="flex-[2] py-3 rounded-xl bg-gradient-to-br from-gold to-gold-2 text-navy font-black text-sm transition-all active:scale-[.98] disabled:opacity-50"
                    >
                      {enviando ? "Cerrando…" : "✓ Confirmar"}
                    </button>
                  </div>
                </>
              );
            })()}
          </>
        )}
      </div>
    </div>
  );
}

function ModalEditarApuesta({
  apuesta,
  enviando,
  onCancelar,
  onGuardar,
  onAnular,
}: {
  apuesta: Jugada;
  enviando: boolean;
  onCancelar: () => void;
  onGuardar: (datos: {
    monto: number;
    color: "rojo" | "verde";
    nombre: string;
    numJugada: string;
  }) => void;
  onAnular: () => void;
}) {
  const partes = partesDeEvento(apuesta.evento);
  const [nombre, setNombre] = useState(partes.nombre);
  const [numJugada, setNumJugada] = useState(partes.numJugada);
  const [monto, setMonto] = useState(String(apuesta.monto));
  const [color, setColor] = useState<"rojo" | "verde">(apuesta.color === "verde" ? "verde" : "rojo");
  const [confirmarAnular, setConfirmarAnular] = useState(false);

  const montoNum = Number(monto);
  // Mismo límite que codigo.gs/apuestas.py: $500–$1,000,000.
  const montoValido = montoNum >= LIMITES.apuestaMin && montoNum <= LIMITES.apuestaMax;
  const nombreValido = nombre.trim() !== "";
  const cerrada = apuesta.resultado !== "";
  // El operador solo mueve dinero de apuestas pendientes; las cerradas las corrige el admin
  // (el servidor también lo impide). En una cerrada solo se puede renombrar la jugada.
  const puedeAnular = !cerrada;

  return (
    <div className="fixed inset-0 bg-navy/90 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto lista-scroll bg-card border border-border rounded-2xl p-5 animate-tarjeta">
        <h3 className="font-display text-gold text-lg tracking-wide mb-1">Editar apuesta</h3>
        <p className="text-white/40 text-sm mb-3">
          <span className="font-bold text-white/70">{apuesta.alias}</span> · {apuesta.evento} ·{" "}
          <span className="font-bold">{apuesta.resultado || "pendiente"}</span>
        </p>

        {cerrada && (
          <div className="mb-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[.7rem] text-amber-200 font-bold leading-snug">
            Esta apuesta ya está cerrada: solo puedes cambiar el nombre de la jugada. Para corregir el monto,
            el color o anularla, pídeselo al administrador.
          </div>
        )}

        <label className="block text-xs text-white/50 mb-1.5 font-bold">Nombre de la jugada</label>
        <div className="grid grid-cols-[1fr_auto] gap-3 mb-1">
          <input
            value={nombre}
            maxLength={LIMITES.nombreEvento}
            onChange={(e) => setNombre(limpiarTexto(e.target.value, LIMITES.nombreEvento))}
            placeholder="Ej. Inter arandas"
            className="w-full py-3 px-4 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none placeholder:text-white/25 placeholder:font-normal focus:border-gold"
          />
          <input
            type="text"
            inputMode="numeric"
            value={numJugada}
            onChange={(e) => setNumJugada(limpiarDigitos(e.target.value, LIMITES.numeroJugada))}
            onKeyDown={soloDigitos}
            placeholder="N#"
            className="w-16 py-3 px-3 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold text-center outline-none placeholder:text-white/25 focus:border-gold"
          />
        </div>
        <p className="text-white/30 text-[.65rem] mb-3 leading-snug">
          El nombre se cambia para todas las apuestas de esta jugada.
        </p>
        {!nombreValido && (
          <p className="text-red-300 text-xs -mt-2 mb-3">Ponle un nombre a la jugada.</p>
        )}

        <label className="block text-xs text-white/50 mb-1.5 font-bold">Monto ($500–$1,000,000)</label>
        <input
          type="text"
          inputMode="numeric"
          data-guia="op-e-monto"
          value={monto}
          disabled={cerrada}
          onChange={(e) => setMonto(limpiarDigitos(e.target.value, 7))}
          onKeyDown={soloDigitos}
          className="w-full py-3 px-4 mb-3 bg-white/[.06] border-2 border-border/80 rounded-xl font-bold outline-none focus:border-gold disabled:opacity-50"
        />
        {!montoValido && <p className="text-red-300 text-xs -mt-2 mb-3">Debe estar entre $500 y $1,000,000.</p>}

        <span className="block text-xs text-white/50 mb-1.5 font-bold">Color del apostador</span>
        <div data-guia="op-e-color" className="grid grid-cols-2 gap-3 mb-4">
          <button
            type="button"
            disabled={cerrada}
            onClick={() => setColor("rojo")}
            className={`py-3 rounded-xl font-black disabled:opacity-50 ${color === "rojo" ? "bg-red-500" : "border border-border text-white/50"}`}
          >
            ROJO
          </button>
          <button
            type="button"
            disabled={cerrada}
            onClick={() => setColor("verde")}
            className={`py-3 rounded-xl font-black disabled:opacity-50 ${color === "verde" ? "bg-green-500" : "border border-border text-white/50"}`}
          >
            VERDE
          </button>
        </div>

        <button
          disabled={!montoValido || !nombreValido || enviando}
          onClick={() => onGuardar({ monto: montoNum, color, nombre: nombre.trim(), numJugada })}
          data-guia="op-e-guardar"
          className="w-full py-3 bg-gradient-to-br from-gold to-gold-2 text-navy rounded-xl font-black disabled:opacity-50"
        >
          {enviando ? "Guardando…" : "Guardar cambios"}
        </button>

        {puedeAnular &&
          (confirmarAnular ? (
            <div className="mt-3 rounded-xl border border-red-400/40 bg-red-500/10 p-3">
              <p className="text-red-200 text-xs font-bold mb-2 leading-snug">
                ¿Anular esta apuesta? Se le devuelve el dinero al cliente y queda como “cancelada”.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={enviando}
                  onClick={onAnular}
                  className="py-2.5 rounded-xl bg-red-500 text-white font-black text-xs disabled:opacity-50"
                >
                  Sí, anular
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmarAnular(false)}
                  className="py-2.5 rounded-xl border border-border text-white/60 font-black text-xs"
                >
                  No
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmarAnular(true)}
              className="w-full mt-3 py-2.5 rounded-xl border border-red-400/40 text-red-300 text-xs font-bold hover:bg-red-500/10"
            >
              Anular apuesta
            </button>
          ))}

        <button onClick={onCancelar} className="w-full mt-2 py-2 text-white/40 text-sm hover:text-white">
          Cerrar
        </button>
      </div>
    </div>
  );
}

// Modal de UN talón: el nombre de la jugada (se cambia para todas sus
// apuestas) y la lista de clientes que apostaron ahí, cada uno con su monto
// y color editables y su botón para anular. Todo se guarda con el mismo
// endpoint ya probado del historial (recalcula saldo/corretaje).
function ModalTalon({
  evento,
  jugadas,
  enviando,
  onGuardar,
  onAnular,
  onCerrar,
}: {
  evento: string;
  jugadas: Jugada[];
  enviando: boolean;
  onGuardar: (
    apuesta: Jugada,
    datos: { monto: number; color: "rojo" | "verde"; nombre: string; numJugada: string },
  ) => Promise<boolean>;
  onAnular: (apuesta: Jugada) => Promise<void>;
  onCerrar: () => void;
}) {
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

  function datosDe(j: Jugada) {
    const c = cambios[j.id] ?? { monto: String(j.monto), color: colorDe(j) };
    return { monto: Number(c.monto), montoTexto: c.monto, color: c.color };
  }

  async function guardar(j: Jugada) {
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
            // El operador solo corrige o anula apuestas pendientes; las cerradas las corrige el admin.
            const editable = j.resultado === "";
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
                  </div>
                  <span
                    className={`flex-shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${claseResultadoBadge(j.resultado)}`}
                  >
                    {etiquetaResultado(j.resultado, 1)}
                  </span>
                </div>

                {editable ? (
                  <>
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
                    {j.color} · {pesos(j.monto)} · ya cerrada: para corregirla, pídeselo al administrador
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

function colorDe(j: Jugada): "rojo" | "verde" {
  return j.color === "verde" ? "verde" : "rojo";
}

function montoOk(texto: string): boolean {
  const n = Number(texto);
  return n >= LIMITES.apuestaMin && n <= LIMITES.apuestaMax;
}

// Resultado del TALÓN completo, tal como lo eligió el operador al cerrarlo:
// rojo o verde (ganó ese gallo), empate (murieron los dos gallos al mismo
// tiempo) o cancelada. Mientras tenga apuestas pendientes está "por cerrar".
// No se cuenta cuántas apuestas ganaron: eso es de cada cliente y se ve
// dentro del talón. El empate NO se deduce de los colores ni de los montos.
type EstadoTalon = "pendiente" | "rojo" | "verde" | "empate" | "cancelada";

interface ResultadoTalon {
  estado: EstadoTalon;
}

function resultadoTalon(jugadas: Jugada[]): ResultadoTalon {
  if (jugadas.some((j) => j.resultado === "")) return { estado: "pendiente" };
  const vivas = jugadas.filter((j) => j.resultado !== "cancelada");
  if (vivas.length === 0) return { estado: "cancelada" };
  const ganadora = vivas.find((j) => j.resultado === "ganada");
  if (ganadora) return { estado: colorDe(ganadora) };
  const perdedora = vivas.find((j) => j.resultado === "perdida");
  if (perdedora) return { estado: colorDe(perdedora) === "rojo" ? "verde" : "rojo" };
  return { estado: "empate" };
}

function etiquetaEstadoTalon(resultado: ResultadoTalon): string {
  if (resultado.estado === "pendiente") return "Por cerrar";
  if (resultado.estado === "cancelada") return "Cancelada";
  if (resultado.estado === "empate") return "Empate";
  return resultado.estado === "rojo" ? "Ganó ROJO" : "Ganó VERDE";
}

function claseEstadoTalon(resultado: ResultadoTalon): string {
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
function detalleEstadoTalon(jugadas: Jugada[]): string {
  const vivas = jugadas.filter((j) => j.resultado !== "cancelada");
  if (vivas.length === 0) return "Se anuló y se devolvió todo";
  if (vivas.every((j) => j.resultado === "empate")) return "Murieron los dos gallos · se devolvió todo";
  const anuladas = jugadas.length - vivas.length;
  const sufijoAnuladas = anuladas ? ` · ${anuladas} anulada${anuladas === 1 ? "" : "s"}` : "";
  const monto = (color: "rojo" | "verde") =>
    vivas.filter((j) => colorDe(j) === color).reduce((s, j) => s + j.monto, 0);
  return `rojo ${pesos(monto("rojo"))} · verde ${pesos(monto("verde"))}${sufijoAnuladas}`;
}

function etiquetaResultado(estado: string, n: number): string {
  if (estado === "") return n === 1 ? "pendiente" : "pendientes";
  if (estado === "ganada") return n === 1 ? "ganada" : "ganadas";
  if (estado === "perdida") return n === 1 ? "perdida" : "perdidas";
  if (estado === "empate") return n === 1 ? "empate" : "empates";
  if (estado === "cancelada") return n === 1 ? "anulada" : "anuladas";
  return estado;
}

// Color de la etiqueta de resultado (distinto de claseResultado, que es solo
// para texto suelto): fondo tenue + borde para que se lea de un vistazo.
function claseResultadoBadge(estado: string): string {
  if (estado === "") return "text-amber-300 border-amber-300/30 bg-amber-300/10";
  if (estado === "ganada") return "text-green-300 border-green-300/30 bg-green-300/10";
  if (estado === "perdida") return "text-red-300 border-red-300/30 bg-red-300/10";
  if (estado === "empate") return "text-sky-300 border-sky-300/30 bg-sky-300/10";
  return "text-white/50 border-white/15 bg-white/5";
}
