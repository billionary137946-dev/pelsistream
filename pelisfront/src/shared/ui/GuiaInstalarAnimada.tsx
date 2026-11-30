"use client";

// Guía animada para instalar la app (2026-11-30). Una mini película por dispositivo: un celular o navegador dibujado
// y un dedo que toca justo el botón correcto; cada paso avanza solo (y con ‹ ›). Termina SIEMPRE con lo que más se
// olvida: "sal del navegador y ábrela desde el ícono". Animaciones en globals.css (dedo, pulso, hoja, cae, abre);
// con "reducir movimiento" se ven los dibujos fijos y no avanza sola.
import { useEffect, useState, type ReactNode } from "react";

export type Plataforma =
  | "iphone-safari"
  | "iphone-otro"
  | "android-boton"
  | "android-menu"
  | "android-otro"
  | "pc-boton"
  | "pc-menu"
  | "pc-safari"
  | "pc-firefox"
  | "abrir-celular"
  | "abrir-pc";

type Escena = { texto: ReactNode; dibujo: ReactNode };
const DURACION = 3200;

/* ───────────── Piezas del dibujo ───────────── */

function Dedo({ x, y }: Readonly<{ x: string; y: string }>) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute z-20" style={{ left: x, top: y }}>
      <span className="absolute -left-4 -top-4 size-8 rounded-full border-2 border-gold animate-pulso" />
      <span className="absolute -left-1 -top-1 block text-[26px] leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,.6)] animate-dedo">👆</span>
    </span>
  );
}

function Telefono({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="relative mx-auto h-[300px] w-[172px] overflow-hidden rounded-[30px] border-[5px] border-white/20 bg-[#0b1430] shadow-2xl">
      <span className="absolute left-1/2 top-1.5 z-30 h-3.5 w-14 -translate-x-1/2 rounded-full bg-black" />
      {children}
    </div>
  );
}

function Navegador({ children, barra }: Readonly<{ children: ReactNode; barra?: ReactNode }>) {
  return (
    <div className="relative mx-auto h-[190px] w-[290px] overflow-hidden rounded-xl border border-white/20 bg-[#0b1430] shadow-2xl">
      <div className="flex items-center gap-1.5 border-b border-white/10 bg-white/[.06] px-2 py-1.5">
        <span className="size-2 rounded-full bg-red-400/70" />
        <span className="size-2 rounded-full bg-amber-300/70" />
        <span className="size-2 rounded-full bg-green-400/70" />
        <div className="ml-1 flex h-5 flex-1 items-center justify-between rounded-md bg-white/10 px-2 text-[9px] text-white/60">
          <span>🔒 pelistreams.vercel.app</span>
          {barra}
        </div>
        <span className="text-[11px] text-white/60">⋮</span>
      </div>
      {children}
    </div>
  );
}

/** Contenido de la página de fondo (bloques grises). */
function Pagina() {
  return (
    <div className="flex flex-col gap-2 p-3 pt-7 opacity-40">
      <div className="mx-auto size-9 rounded-xl bg-gold/60" />
      <div className="h-2.5 rounded bg-white/30" />
      <div className="h-2 w-4/5 rounded bg-white/20" />
      <div className="h-8 rounded-lg bg-white/15" />
      <div className="h-8 rounded-lg bg-white/15" />
    </div>
  );
}

function BarraSafari() {
  return (
    <div className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-[#1b2440] px-1.5 pb-3 pt-1.5">
      <span className="grid size-6 place-items-center rounded-full bg-white/10 text-[10px] text-white/70">‹</span>
      <div className="flex h-6 flex-1 items-center gap-1 rounded-full bg-white/15 px-1.5 text-[8px] text-white/70">
        <span className="text-[11px] text-white">≡</span>
        <span className="truncate">pelistreams.vercel.app</span>
      </div>
      <span className="grid size-6 place-items-center rounded-full bg-white/10 text-[10px] text-white/70">⧉</span>
    </div>
  );
}

function Hoja({ titulo, items, marcado }: Readonly<{ titulo?: string; items: string[]; marcado: number }>) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 rounded-t-2xl bg-[#222b47] p-2 pb-4 animate-hoja">
      {titulo && <p className="mb-1.5 text-center text-[9px] font-bold text-white/50">{titulo}</p>}
      <ul className="flex flex-col gap-1">
        {items.map((it, i) => (
          <li
            key={it}
            className={`rounded-lg px-2 py-1.5 text-[10px] font-bold ${i === marcado ? "bg-gold/25 text-white ring-1 ring-gold" : "bg-white/[.06] text-white/60"}`}
          >
            {it}
          </li>
        ))}
      </ul>
    </div>
  );
}

const ICONO_APP = (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/icons/icon-192.png" alt="" width={34} height={34} className="size-[34px] rounded-[9px]" />
);

/** Pantalla de inicio con la app que "cae" en su lugar (y, si tocar=true, el dedo la abre). */
function Inicio({ tocar = false }: Readonly<{ tocar?: boolean }>) {
  const otras = ["bg-green-500/70", "bg-sky-500/70", "bg-pink-500/70", "bg-orange-400/70", "bg-violet-500/70", "bg-teal-400/70", "bg-white/40"];
  return (
    <Telefono>
      <div className="grid grid-cols-4 gap-2.5 px-3 pt-9">
        {otras.map((c) => (
          <span key={c} className={`size-[34px] rounded-[9px] ${c}`} />
        ))}
        <span className="relative rounded-[9px] animate-cae">
          <span className="block rounded-[9px] animate-brillo">{ICONO_APP}</span>
          <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap text-[7px] text-white">PeliStreams</span>
        </span>
      </div>
      {tocar && (
        <>
          <Dedo x="130px" y="94px" />
          <div className="absolute inset-0 z-10 grid place-items-center bg-navy animate-abre">
            <div className="flex flex-col items-center gap-2">
              {ICONO_APP}
              <span className="font-display text-sm tracking-widest text-gold">PELISTREAMS</span>
              <span className="rounded-lg bg-white/10 px-3 py-1 text-[9px] text-white/80">Tu número · Contraseña</span>
            </div>
          </div>
        </>
      )}
    </Telefono>
  );
}

function Escritorio({ tocar = false }: Readonly<{ tocar?: boolean }>) {
  return (
    <div className="relative mx-auto h-[190px] w-[290px] overflow-hidden rounded-xl border border-white/20 bg-gradient-to-br from-[#14306b] to-[#0b1430]">
      <div className="absolute left-4 top-4 flex flex-col items-center gap-1 animate-cae">
        <span className="block rounded-[9px] animate-brillo">{ICONO_APP}</span>
        <span className="text-[8px] text-white">PeliStreams</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex h-7 items-center justify-center gap-1.5 bg-black/40">
        <span className="size-4 rounded bg-sky-400/70" />
        <span className="size-4 rounded bg-white/40" />
        <span className="size-4 rounded bg-orange-400/70" />
        <span className="animate-cae">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={16} height={16} className="size-4 rounded" />
        </span>
      </div>
      {tocar && (
        <>
          <Dedo x="34px" y="34px" />
          <div className="absolute inset-3 z-10 grid place-items-center rounded-lg border border-white/20 bg-navy animate-abre">
            <span className="font-display text-sm tracking-widest text-gold">PELISTREAMS</span>
          </div>
        </>
      )}
    </div>
  );
}

const Dialogo = ({ boton }: Readonly<{ boton: string }>) => (
  <div className="absolute inset-x-3 top-1/2 z-10 -translate-y-1/2 rounded-xl bg-[#222b47] p-3 shadow-2xl animate-aparecer">
    <div className="flex items-center gap-2">
      {ICONO_APP}
      <div>
        <p className="text-[11px] font-bold text-white">¿Instalar app?</p>
        <p className="text-[9px] text-white/50">PeliStreams</p>
      </div>
    </div>
    <div className="mt-3 flex justify-end gap-2 text-[10px] font-bold">
      <span className="px-2 py-1 text-white/50">Cancelar</span>
      <span className="rounded-md bg-sky-500 px-3 py-1 text-white">{boton}</span>
    </div>
  </div>
);

/* ───────────── Escenas por plataforma ───────────── */

const SALIR_CEL = (
  <>
    <b>¡Listo!</b> Sal del navegador: el ícono de <b>PeliStreams</b> ya está en tu pantalla de inicio.
  </>
);
const ABRIR_CEL = (
  <>
    Ábrela <b>desde el ícono</b> y entra con tu número. Ya no uses el link del navegador.
  </>
);
const SALIR_PC = (
  <>
    <b>¡Listo!</b> Cierra esta pestaña: PeliStreams ya está en tu escritorio y en la barra de tareas.
  </>
);
const ABRIR_PC = (
  <>
    Ábrela <b>desde su ícono</b> y entra con tu número.
  </>
);

function escenas(p: Plataforma): Escena[] {
  const finalCel: Escena[] = [
    { texto: SALIR_CEL, dibujo: <Inicio /> },
    { texto: ABRIR_CEL, dibujo: <Inicio tocar /> },
  ];
  const finalPC: Escena[] = [
    { texto: SALIR_PC, dibujo: <Escritorio /> },
    { texto: ABRIR_PC, dibujo: <Escritorio tocar /> },
  ];
  switch (p) {
    case "iphone-safari":
      return [
        {
          texto: (
            <>
              Abajo, toca <b>≡</b> (o <b>⋯</b>) junto a la dirección. Si ves el botón <b>⬆ Compartir</b>, tócalo directo.
            </>
          ),
          dibujo: (
            <Telefono>
              <Pagina />
              <BarraSafari />
              <Dedo x="44px" y="272px" />
            </Telefono>
          ),
        },
        {
          texto: (
            <>
              Toca <b>⬆ Compartir</b>.
            </>
          ),
          dibujo: (
            <Telefono>
              <Pagina />
              <Hoja items={["Agregar a favoritos", "⬆  Compartir", "Buscar en la página", "Ajustes del sitio"]} marcado={1} />
              <Dedo x="70px" y="196px" />
            </Telefono>
          ),
        },
        {
          texto: (
            <>
              Baja y toca <b>⊞ Agregar a inicio</b>.
            </>
          ),
          dibujo: (
            <Telefono>
              <Pagina />
              <Hoja titulo="pelistreams.vercel.app" items={["Copiar", "Agregar a la lista de lectura", "⊞  Agregar a inicio", "Imprimir"]} marcado={2} />
              <Dedo x="78px" y="226px" />
            </Telefono>
          ),
        },
        {
          texto: (
            <>
              Toca <b>Agregar</b> (arriba a la derecha).
            </>
          ),
          dibujo: (
            <Telefono>
              <div className="flex items-center justify-between px-3 pt-8 text-[10px] font-bold">
                <span className="text-sky-400">Cancelar</span>
                <span className="text-white">Agregar a inicio</span>
                <span className="rounded bg-gold/25 px-1 text-sky-300 ring-1 ring-gold">Agregar</span>
              </div>
              <div className="m-3 flex items-center gap-2 rounded-xl bg-white/[.07] p-2">
                {ICONO_APP}
                <span className="text-[11px] font-bold text-white">PeliStreams</span>
              </div>
              <Dedo x="142px" y="40px" />
            </Telefono>
          ),
        },
        ...finalCel,
      ];
    case "iphone-otro":
      return [
        {
          texto: (
            <>
              En iPhone solo <b>Safari</b> instala apps. Toca <b>Copiar link</b> (abajo).
            </>
          ),
          dibujo: (
            <Telefono>
              <Pagina />
              <div className="absolute inset-x-3 bottom-8 rounded-xl bg-gold py-2 text-center text-[11px] font-black text-navy">🔗 Copiar link</div>
              <Dedo x="86px" y="262px" />
            </Telefono>
          ),
        },
        {
          texto: (
            <>
              Abre <b>Safari</b>, pega el link y sigue los pasos que te mostrará.
            </>
          ),
          dibujo: (
            <Inicio />
          ),
        },
      ];
    case "android-boton":
      return [
        {
          texto: (
            <>
              Toca el botón <b>Instalar PeliStreams</b> (abajo).
            </>
          ),
          dibujo: (
            <Telefono>
              <Pagina />
              <div className="absolute inset-x-3 bottom-8 rounded-xl bg-gold py-2 text-center text-[11px] font-black text-navy">📱 Instalar PeliStreams</div>
              <Dedo x="86px" y="262px" />
            </Telefono>
          ),
        },
        {
          texto: (
            <>
              En el aviso del celular toca <b>Instalar</b>.
            </>
          ),
          dibujo: (
            <Telefono>
              <Pagina />
              <Dialogo boton="Instalar" />
              <Dedo x="138px" y="166px" />
            </Telefono>
          ),
        },
        ...finalCel,
      ];
    case "android-menu":
      return [
        {
          texto: (
            <>
              Arriba a la derecha toca el menú <b>⋮</b>.
            </>
          ),
          dibujo: (
            <Telefono>
              <div className="flex items-center gap-1 bg-[#1b2440] px-2 pb-1.5 pt-7 text-[8px] text-white/70">
                <span className="flex-1 truncate rounded-full bg-white/15 px-2 py-1">pelistreams.vercel.app</span>
                <span className="text-[13px] text-white">⋮</span>
              </div>
              <Pagina />
              <Dedo x="152px" y="40px" />
            </Telefono>
          ),
        },
        {
          texto: (
            <>
              Toca <b>Instalar app</b> o <b>Agregar a la pantalla principal</b>.
            </>
          ),
          dibujo: (
            <Telefono>
              <Pagina />
              <div className="absolute right-2 top-8 z-10 w-[128px] rounded-lg bg-[#222b47] p-1 text-[9px] font-bold shadow-2xl animate-aparecer">
                {["Nueva pestaña", "Historial", "Instalar app", "Configuración"].map((it) => (
                  <p key={it} className={`rounded px-2 py-1.5 ${it === "Instalar app" ? "bg-gold/25 text-white ring-1 ring-gold" : "text-white/60"}`}>
                    {it}
                  </p>
                ))}
              </div>
              <Dedo x="96px" y="104px" />
            </Telefono>
          ),
        },
        ...finalCel,
      ];
    case "android-otro":
      // Samsung Internet, Firefox, etc.: lo más fácil es abrirla en Chrome, que instala con un toque.
      return [
        {
          texto: (
            <>
              Toca <b>Abrir en Chrome</b> (abajo). Ahí se instala con un toque.
            </>
          ),
          dibujo: (
            <Telefono>
              <Pagina />
              <div className="absolute inset-x-3 bottom-8 rounded-xl bg-gold py-2 text-center text-[11px] font-black text-navy">Abrir en Chrome</div>
              <Dedo x="86px" y="262px" />
            </Telefono>
          ),
        },
        {
          texto: (
            <>
              En Chrome toca <b>Instalar</b>.
            </>
          ),
          dibujo: (
            <Telefono>
              <Pagina />
              <Dialogo boton="Instalar" />
              <Dedo x="138px" y="166px" />
            </Telefono>
          ),
        },
        ...finalCel,
      ];
    case "pc-boton":
      return [
        {
          texto: (
            <>
              Haz clic en <b>Instalar PeliStreams</b> (abajo).
            </>
          ),
          dibujo: (
            <Navegador>
              <div className="absolute inset-x-16 bottom-8 rounded-lg bg-gold py-2 text-center text-[11px] font-black text-navy">📱 Instalar PeliStreams</div>
              <Dedo x="144px" y="160px" />
            </Navegador>
          ),
        },
        {
          texto: (
            <>
              En el aviso del navegador haz clic en <b>Instalar</b>.
            </>
          ),
          dibujo: (
            <Navegador>
              <Dialogo boton="Instalar" />
              <Dedo x="252px" y="122px" />
            </Navegador>
          ),
        },
        ...finalPC,
      ];
    case "pc-menu":
      return [
        {
          texto: (
            <>
              A la derecha de la dirección haz clic en el ícono <b>⊕ Instalar</b>.
            </>
          ),
          dibujo: (
            <Navegador barra={<span className="rounded bg-gold/30 px-1 text-[10px] text-white ring-1 ring-gold">⊕</span>}>
              <Pagina />
              <Dedo x="252px" y="16px" />
            </Navegador>
          ),
        },
        {
          texto: (
            <>
              ¿No lo ves? Menú <b>⋮</b> → <b>Instalar PeliStreams</b> (en Edge: <b>Aplicaciones → Instalar este sitio</b>).
            </>
          ),
          dibujo: (
            <Navegador>
              <Pagina />
              <div className="absolute right-2 top-8 z-10 w-[140px] rounded-lg bg-[#222b47] p-1 text-[9px] font-bold shadow-2xl animate-aparecer">
                {["Nueva pestaña", "Historial", "Instalar PeliStreams…", "Configuración"].map((it) => (
                  <p key={it} className={`rounded px-2 py-1 ${it.startsWith("Instalar") ? "bg-gold/25 text-white ring-1 ring-gold" : "text-white/60"}`}>
                    {it}
                  </p>
                ))}
              </div>
              <Dedo x="222px" y="84px" />
            </Navegador>
          ),
        },
        {
          texto: (
            <>
              En el aviso haz clic en <b>Instalar</b>.
            </>
          ),
          dibujo: (
            <Navegador>
              <Dialogo boton="Instalar" />
              <Dedo x="252px" y="122px" />
            </Navegador>
          ),
        },
        ...finalPC,
      ];
    case "pc-safari":
      return [
        {
          texto: (
            <>
              En la barra de arriba de tu Mac haz clic en <b>Archivo</b>.
            </>
          ),
          dibujo: (
            <Navegador>
              <div className="flex gap-3 px-3 py-1 text-[9px] font-bold text-white/60">

                <span>Safari</span>
                <span className="rounded bg-gold/25 px-1 text-white ring-1 ring-gold">Archivo</span>
                <span>Editar</span>
              </div>
              <Pagina />
              <Dedo x="78px" y="44px" />
            </Navegador>
          ),
        },
        {
          texto: (
            <>
              Elige <b>Agregar al Dock…</b> y luego <b>Agregar</b>.
            </>
          ),
          dibujo: (
            <Navegador>
              <div className="absolute left-14 top-9 z-10 w-[130px] rounded-lg bg-[#222b47] p-1 text-[9px] font-bold shadow-2xl animate-aparecer">
                {["Nueva ventana", "Abrir archivo…", "Agregar al Dock…", "Cerrar ventana"].map((it) => (
                  <p key={it} className={`rounded px-2 py-1 ${it.startsWith("Agregar") ? "bg-gold/25 text-white ring-1 ring-gold" : "text-white/60"}`}>
                    {it}
                  </p>
                ))}
              </div>
              <Dedo x="128px" y="96px" />
            </Navegador>
          ),
        },
        ...finalPC,
      ];
    case "pc-firefox":
      return [
        {
          texto: (
            <>
              Firefox no instala apps. Haz clic en <b>Copiar link</b> (abajo).
            </>
          ),
          dibujo: (
            <Navegador>
              <div className="absolute inset-x-16 bottom-8 rounded-lg bg-gold py-2 text-center text-[11px] font-black text-navy">🔗 Copiar link</div>
              <Dedo x="144px" y="160px" />
            </Navegador>
          ),
        },
        {
          texto: (
            <>
              Abre <b>Chrome</b> o <b>Edge</b>, pega el link y sigue los pasos que te mostrará.
            </>
          ),
          dibujo: <Escritorio />,
        },
      ];
    case "abrir-celular":
      return [
        {
          texto: (
            <>
              <b>Ya tienes la app instalada.</b> Sal del navegador y búscala en tu pantalla de inicio.
            </>
          ),
          dibujo: <Inicio />,
        },
        { texto: ABRIR_CEL, dibujo: <Inicio tocar /> },
      ];
    case "abrir-pc":
      return [
        {
          texto: (
            <>
              <b>Ya tienes la app instalada.</b> Cierra esta pestaña y búscala en tu escritorio o barra de tareas.
            </>
          ),
          dibujo: <Escritorio />,
        },
        { texto: ABRIR_PC, dibujo: <Escritorio tocar /> },
      ];
  }
}

/* ───────────── La película ───────────── */

export function GuiaInstalarAnimada({ plataforma }: Readonly<{ plataforma: Plataforma }>) {
  const lista = escenas(plataforma);
  const [paso, setPaso] = useState(0);
  const [quieto, setQuieto] = useState(false);
  const [vuelta, setVuelta] = useState(0); // vuelve a montar la escena para repetir su animación

  useEffect(() => {
    const m = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
    const t = setTimeout(() => setQuieto(Boolean(m?.matches)), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (quieto) return;
    const t = setTimeout(() => {
      setPaso((p) => (p + 1) % lista.length);
      setVuelta((v) => v + 1);
    }, DURACION);
    return () => clearTimeout(t);
  }, [paso, vuelta, quieto, lista.length]);

  const ir = (n: number) => {
    setPaso((n + lista.length) % lista.length);
    setVuelta((v) => v + 1);
  };
  const actual = lista[Math.min(paso, lista.length - 1)];

  return (
    <div className="flex w-full flex-col items-center gap-3" aria-live="polite">
      <div key={`${paso}-${vuelta}`} className="w-full">
        {actual.dibujo}
      </div>

      <div className="flex w-full items-start gap-3 rounded-2xl bg-white/[0.06] px-3.5 py-3 text-left text-sm leading-relaxed text-white/90 ring-1 ring-white/10">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-gold text-xs font-black text-navy">{paso + 1}</span>
        <span>{actual.texto}</span>
      </div>

      <div className="flex w-full items-center justify-between gap-2">
        <button type="button" onClick={() => ir(paso - 1)} aria-label="Paso anterior" className="grid size-9 place-items-center rounded-full bg-white/10 text-white/70 hover:text-white">
          ‹
        </button>
        <div className="flex flex-1 items-center justify-center gap-1.5">
          {lista.map((e, i) => (
            <button
              // La lista es fija para cada plataforma: el número de paso sirve de llave.
              key={`punto-${i + 1}`}
              type="button"
              onClick={() => ir(i)}
              aria-label={`Paso ${i + 1}`}
              aria-current={i === paso ? "step" : undefined}
              className={`h-1.5 overflow-hidden rounded-full transition-all ${i === paso ? "w-8 bg-white/20" : "w-1.5 bg-white/25"}`}
            >
              {i === paso && !quieto && (
                <span
                  key={vuelta}
                  className="block h-full origin-left bg-gold"
                  style={{ animation: `barra-avanza ${DURACION}ms linear both` }}
                />
              )}
              {i === paso && quieto && <span className="block h-full bg-gold" />}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => ir(paso + 1)} aria-label="Paso siguiente" className="grid size-9 place-items-center rounded-full bg-white/10 text-white/70 hover:text-white">
          ›
        </button>
      </div>
    </div>
  );
}
