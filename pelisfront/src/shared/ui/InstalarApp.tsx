"use client";

// "Instala la app" (PWA). Lógica copiada tal cual de HGC; solo cambia lo visual (navy + dorado). Dos formas:
// - tarjeta: aviso dentro de la pantalla. Con "Ahora no" (lo esconde 14 días) o fija (sin cerrar: se queda
//   hasta que la abra como app).
// - pantalla: OBLIGATORIA en celular y computadora. Cubre la app, sin "Ahora no" ni "Ya la instalé": solo se pasa
//   abriéndola como app. Guía animada por dispositivo (GuiaInstalarAnimada).
//   · iPhone no deja instalar con botón ni saber desde Safari si ya se hizo → guía animada; pasa al abrirla del ícono.
//   · Android con Chrome: botón "Instalar" de un toque. Samsung/Firefox (sin botón) → guía del menú ⋮ + "Abrir en Chrome".
//   · Chrome/Edge avisan al instalar (appinstalled) o si ya estaba (getInstalledRelatedApps) → "ábrela desde tu inicio".
//   · También en COMPUTADORA (2026-11-30, decisión del dueño): Chrome/Edge con botón, Safari de Mac con Archivo →
//     Agregar al Dock; Firefox no instala → ábrela en Chrome o Edge. No se obliga en http://192.168… (ahí no se
//     puede instalar) ni en localhost (?instalar=1 la muestra).
// La detección y el aviso atrapado viven en shared/lib/pwa.ts.
import { useEffect, useState } from "react";
import {
  esCelular,
  esIphone,
  esLocal,
  forzarVista,
  instaladaEnEsteDispositivo,
  iphoneFueraDeSafari,
  linkChrome,
  navegadorAndroid,
  navegadorPC,
  PASOS_MENU,
  registrarServicio,
  sePuedeInstalar,
  useInstalacion,
  yaInstalada,
  type NavegadorAndroid,
  type NavegadorPC,
} from "@/shared/lib/pwa";
import { GuiaInstalarAnimada, type Plataforma } from "@/shared/ui/GuiaInstalarAnimada";

const LLAVE_OCULTO = "peli-instalar-oculto";
const DIAS_OCULTO = 14;

// Variantes de botón (las mismas tres de HGC, con los colores de Pelis).
const BOTON = {
  dorado:
    "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-gold to-gold-2 text-navy font-black transition-transform active:scale-[.98]",
  vidrio:
    "inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 text-white font-bold ring-1 ring-white/20 hover:bg-white/15",
  suave: "rounded-full px-4 py-3 text-sm font-semibold text-white/70 underline-offset-4 hover:text-white hover:underline",
} as const;
const TAMANO = { chico: "px-4 py-2 text-sm", grande: "w-full px-5 py-3.5 text-base" } as const;

// "Ahora no" se recuerda en este dispositivo (localStorage); "Ya la agregué", solo mientras esté abierta (sessionStorage).
function leer(llave: string, donde: "local" | "sesion" = "local") {
  try {
    return (donde === "local" ? localStorage : sessionStorage).getItem(llave);
  } catch {
    return null;
  }
}
function guardar(llave: string, valor: string, donde: "local" | "sesion" = "local") {
  try {
    (donde === "local" ? localStorage : sessionStorage).setItem(llave, valor);
  } catch {
    // sin almacenamiento: solo vale por ahora
  }
}

/** Ícono "Compartir" de Safari (cuadro con flecha hacia arriba). */
function IconoCompartir() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="-mt-1 inline size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8" />
    </svg>
  );
}

type Props = Readonly<{ nombre: string; forma?: "tarjeta" | "pantalla"; /** Tarjeta sin "Ahora no": se queda hasta instalar. */ fija?: boolean; className?: string }>;

/** nombre = cómo se llama la app instalada (ej. "PeliStreams"). */
export function InstalarApp({ forma = "tarjeta", ...props }: Props) {
  return forma === "pantalla" ? <PantallaInstalar {...props} /> : <TarjetaInstalar {...props} />;
}

/* ───────────── Tarjeta (con "Ahora no") ───────────── */

function TarjetaInstalar({ nombre, fija = false, className = "" }: Omit<Props, "forma">) {
  const { evento, instaladaAhora, gastar } = useInstalacion();
  const [visible, setVisible] = useState(false);
  const [celular, setCelular] = useState(false);
  const [nav, setNav] = useState<NavegadorAndroid>("chrome");

  useEffect(() => {
    registrarServicio();
    const t = setTimeout(() => {
      setCelular(esCelular());
      setNav(navegadorAndroid() ?? "chrome");
      setVisible(!yaInstalada() && (fija || Date.now() >= Number(leer(LLAVE_OCULTO) ?? 0)));
    }, 0);
    return () => clearTimeout(t);
  }, [fija]);

  const iphone = visible && esIphone();
  // Sin botón ni iPhone: solo se muestra (con la guía del menú) si es fija y en celular.
  if (!visible || instaladaAhora || (!evento && !iphone && !(fija && celular))) return null;

  const ahoraNo = () => {
    guardar(LLAVE_OCULTO, String(Date.now() + DIAS_OCULTO * 86_400_000));
    setVisible(false);
  };
  const instalar = async () => {
    if (!evento) return;
    await evento.prompt();
    const { outcome } = await evento.userChoice;
    gastar();
    if (outcome === "accepted") setVisible(false);
  };

  return (
    <section
      aria-label="Instalar la app"
      className={`relative flex items-start gap-3 overflow-hidden rounded-2xl bg-card border border-gold/30 p-4 text-white sombra-tarjeta ${className}`}
    >
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-gold/20 blur-2xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={44} height={44} className="relative size-11 shrink-0 rounded-xl" />
      <div className="relative flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <p className="font-bold">Instala {nombre} en tu celular</p>
          {evento && <p className="text-sm text-white/70">Ábrela como app, en pantalla completa y con un toque.</p>}
          {!evento && iphone && (
            <p className="text-sm text-white/70">
              {iphoneFueraDeSafari() ? (
                <>
                  Ábrela en <b className="text-white">Safari</b> y toca{" "}
                </>
              ) : (
                <>Toca </>
              )}
              <IconoCompartir /> <b className="text-white">Compartir</b> → <b className="text-white">“Agregar a inicio”</b>.
            </p>
          )}
          {!evento && !iphone && (
            <p className="text-sm text-white/70">
              {PASOS_MENU[nav].map(([a, b], k) => (
                <span key={b}>
                  {k > 0 && " → "}
                  {a}
                  <b className="text-white">{b}</b>
                </span>
              ))}
              .
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 empty:hidden">
          {!evento && !iphone && nav !== "chrome" && (
            <a href={linkChrome()} className={`${BOTON.dorado} ${TAMANO.chico}`}>
              Abrir en Chrome
            </a>
          )}
          {evento && (
            <button type="button" onClick={() => void instalar()} className={`${BOTON.dorado} ${TAMANO.chico}`}>
              Instalar
            </button>
          )}
          {!fija && (
            <button type="button" onClick={ahoraNo} className="rounded-full px-3 py-2 text-sm font-semibold text-white/70 hover:text-white">
              Ahora no
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/* ───────────── Pantalla obligatoria ───────────── */

/** Qué película mostrar. "abrir-*" = ya está instalada: solo falta abrirla desde el ícono. */
function plataformaDe(o: {
  instalada: boolean;
  caso: "safari" | "otro-iphone" | "android" | "pc";
  pc: NavegadorPC | null;
  conBoton: boolean;
  chrome: boolean;
}): Plataforma {
  if (o.instalada) return o.caso === "pc" ? "abrir-pc" : "abrir-celular";
  if (o.caso === "safari") return "iphone-safari";
  if (o.caso === "otro-iphone") return "iphone-otro";
  if (o.conBoton) return o.caso === "pc" ? "pc-boton" : "android-boton";
  if (o.caso === "pc") {
    if (o.pc === "safari") return "pc-safari";
    if (o.pc === "firefox") return "pc-firefox";
    return "pc-menu";
  }
  return o.chrome ? "android-menu" : "android-otro";
}

// Sin botón "Ya la instalé" (decisión del dueño, 2026-11-30): solo se pasa abriéndola como app (display-mode
// standalone). Chrome/Edge avisan al instalar (appinstalled) o si ya estaba (getInstalledRelatedApps) → la pantalla
// cambia sola a "ábrela desde tu inicio". En iPhone Apple no deja saberlo desde Safari: se queda hasta abrirla del ícono.
function PantallaInstalar({ nombre, className = "" }: Omit<Props, "forma">) {
  const { evento, instaladaAhora, gastar } = useInstalacion();
  const [visible, setVisible] = useState(false);
  const [caso, setCaso] = useState<"safari" | "otro-iphone" | "android" | "pc">("android");
  const [pc, setPc] = useState<NavegadorPC | null>(null);
  const [yaLaTiene, setYaLaTiene] = useState(false);
  const [rechazo, setRechazo] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [nav, setNav] = useState<NavegadorAndroid>("chrome");

  useEffect(() => {
    registrarServicio();
    let vigente = true;
    const t = setTimeout(() => {
      setNav(navegadorAndroid() ?? "chrome");
      // Obligatoria en celular Y en computadora (solo con https y fuera de localhost; ?instalar=1 la fuerza).
      setVisible((forzarVista() || (sePuedeInstalar() && !esLocal())) && !yaInstalada());
      const enPC = navegadorPC();
      setPc(enPC);
      if (iphoneFueraDeSafari()) setCaso("otro-iphone");
      else if (esIphone()) setCaso("safari");
      else if (enPC) setCaso("pc");
      void instaladaEnEsteDispositivo().then((si) => vigente && setYaLaTiene(si));
    }, 0);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, []);

  if (!visible) return null;

  const instalar = async () => {
    if (!evento) return;
    setRechazo(false);
    await evento.prompt();
    const { outcome } = await evento.userChoice;
    gastar();
    if (outcome !== "accepted") setRechazo(true);
  };
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(globalThis.location.origin + globalThis.location.pathname);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  };

  const plataforma = plataformaDe({ instalada: instaladaAhora || yaLaTiene, caso, pc, conBoton: Boolean(evento), chrome: nav === "chrome" });
  const abrir = plataforma.startsWith("abrir");
  const dondeVive = caso === "pc" ? "computadora" : "celular";
  const boton = `${BOTON.dorado} ${TAMANO.grande}`;

  return (
    <section
      data-bloquea-guia
      aria-labelledby="instalar-titulo"
      className={`fixed inset-0 z-[90] overflow-y-auto overflow-x-hidden overscroll-contain bg-navy text-white ${className}`}
    >
      {/* Luces de fondo */}
      <span aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-gold/20 blur-3xl" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-28 -right-20 size-80 rounded-full bg-border/60 blur-3xl" />

      <div className="relative mx-auto flex min-h-full w-full max-w-sm flex-col items-center justify-center gap-5 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-center">
        <div className="flex items-center gap-3 animate-aparecer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={48} height={48} className="size-12 rounded-[14px] sombra-dorada ring-1 ring-white/15" />
          <div className="text-left">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/60">{abrir ? "✓ Ya está instalada" : "⚡ Último paso"}</span>
            <h1 id="instalar-titulo" className="font-display text-gold text-[26px] leading-none tracking-[1.5px]">
              {abrir ? `Ábrela desde tu ${caso === "pc" ? "escritorio" : "inicio"}` : `Instala ${nombre} en tu ${dondeVive}`}
            </h1>
          </div>
        </div>
        <p className="-mt-2 text-sm text-white/70">
          {abrir ? "Aquí en el navegador no se puede entrar." : "Tu cuenta vive en la app: sin instalarla no se puede entrar. Mira cómo:"}
        </p>

        <GuiaInstalarAnimada key={plataforma} plataforma={plataforma} />

        <div className="flex w-full flex-col items-center gap-2.5">
          {evento && !abrir && (
            <button type="button" onClick={() => void instalar()} className={boton}>
              📱 Instalar {nombre}
            </button>
          )}
          {rechazo && (
            <div className="flex w-full flex-col items-center gap-2 rounded-2xl bg-gold/10 px-4 py-3 text-sm ring-1 ring-gold/40">
              <p className="font-bold">Necesitas aceptar la instalación para entrar.</p>
              <button type="button" onClick={() => globalThis.location.reload()} className={`${BOTON.dorado} ${TAMANO.chico}`}>
                Intentar de nuevo
              </button>
            </div>
          )}
          {(plataforma === "iphone-otro" || plataforma === "pc-firefox") && (
            <button type="button" onClick={() => void copiar()} className={boton}>
              {copiado ? "✓ Link copiado" : "🔗 Copiar link"}
            </button>
          )}
          {plataforma === "android-otro" && (
            <a href={linkChrome()} className={boton}>
              Abrir en Chrome
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
