"use client";

// Link de acceso (2026-11-30): lo abre la persona desde WhatsApp. 1) confirma su número, 2) crea su contraseña,
// 3) pasa a instalar la app (la pantalla obligatoria sale en /login). Aquí NO se pide instalar antes: sin contraseña
// no podría entrar a la app instalada.
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { api, ErrorApi } from "@/shared/lib/api";
import { FondoAuth } from "@/shared/ui/FondoAuth";
import { LogoPeli } from "@/shared/ui/LogoPeli";
import { Campo } from "@/shared/ui/Campo";
import { CampoCelular } from "@/shared/ui/CampoCelular";
import { CampoContrasenaNueva } from "@/shared/ui/CampoContrasenaNueva";
import type { Pais } from "@/shared/lib/whatsapp";

type Invitacion = { alias: string; pais: string; pista: string; tipo: "acceso" | "recuperar" };
const CAMPO =
  "w-full py-3 px-4 bg-white/[.06] border-2 border-border/80 rounded-[clamp(11px,3vw,14px)] font-bold outline-none placeholder:text-white/25 placeholder:font-normal focus:border-gold focus:bg-gold/5";

function FormularioActivar() {
  const token = useSearchParams().get("c") ?? "";
  const [inv, setInv] = useState<Invitacion | null>(null);
  const [errorLink, setErrorLink] = useState<string | null>(null);
  const [pais, setPais] = useState<Pais | "">("");
  const [celular, setCelular] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [repetida, setRepetida] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    let vigente = true;
    api
      .get<Invitacion>(`/auth/activar?c=${encodeURIComponent(token)}`)
      .then((r) => {
        if (!vigente) return;
        setInv(r);
        setPais(r.pais === "1" ? "1" : "52");
      })
      .catch((e: unknown) => vigente && setErrorLink(e instanceof ErrorApi ? e.message : "No se pudo abrir el link."));
    return () => {
      vigente = false;
    };
  }, [token]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (celular.length !== 10) return setError("Escribe tus 10 dígitos.");
    if (contrasena !== repetida) return setError("Las dos contraseñas no son iguales.");
    setEnviando(true);
    try {
      await api.post("/auth/activar", { c: token, celular, contrasena });
      setListo(true);
    } catch (err) {
      setError(err instanceof ErrorApi ? err.message : "No se pudo guardar. Intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  const boton =
    "w-full flex items-center justify-center gap-2 mt-2 py-[clamp(.8rem,2.5vw,1.1rem)] bg-gradient-to-br from-gold to-gold-2 text-navy rounded-[clamp(12px,3vw,16px)] font-black tracking-wide sombra-dorada transition-all active:scale-[.98] disabled:opacity-60";

  let contenido;
  if (errorLink) {
    contenido = (
      <div className="text-center">
        <p className="text-4xl">⌛</p>
        <p className="mt-2 font-bold text-red-300">{errorLink}</p>
        <p className="mt-1 text-sm text-white/50">El administrador te puede mandar uno nuevo por WhatsApp.</p>
      </div>
    );
  } else if (!inv) {
    contenido = (
      <div className="flex justify-center py-6">
        <span className="spinner-grande" />
      </div>
    );
  } else if (listo) {
    contenido = (
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-green-500 text-2xl text-white">✓</span>
        <p className="text-lg font-bold">¡Listo, {inv.alias.split(" ")[0]}!</p>
        <p className="text-sm text-white/70">
          Tu contraseña quedó guardada. <b className="text-white">Último paso:</b> instala la app y entra desde su ícono con tu número y tu contraseña.
        </p>
        <a href="/login" className={boton}>
          Continuar: instalar la app
        </a>
      </div>
    );
  } else {
    contenido = (
      <form onSubmit={enviar} className="flex flex-col gap-4">
        <p className="-mt-1 text-center text-sm text-white/70">
          Hola <b className="text-gold">{inv.alias}</b>. {inv.tipo === "recuperar" ? "Crea tu contraseña nueva." : "Activa tu cuenta en 2 pasos."}
        </p>
        <Campo etiqueta="1. Confirma tu número" ayuda={`Es el que termina en ${inv.pista.slice(-2)} (${inv.pista}).`}>
          <CampoCelular
            pais={pais}
            celular={celular}
            onCambiar={(p, c) => {
              setPais(p);
              setCelular(c);
            }}
            autoFocus
          />
        </Campo>
        <Campo etiqueta="2. Crea tu contraseña">
          <CampoContrasenaNueva valor={contrasena} onCambiar={setContrasena} className={CAMPO} />
        </Campo>
        <Campo etiqueta="Repítela">
          <input
            type="password"
            autoComplete="new-password"
            value={repetida}
            onChange={(e) => setRepetida(e.target.value)}
            className={CAMPO}
            aria-label="Repite la contraseña"
          />
        </Campo>
        {error && <p className="text-sm text-red-300">{error}</p>}
        <button type="submit" disabled={enviando} className={boton}>
          {enviando ? <span className="spinner" /> : "Guardar y continuar"}
        </button>
      </form>
    );
  }

  return (
    <div className="relative isolate flex min-h-[100dvh] items-center justify-center overflow-x-hidden p-5">
      <FondoAuth />
      <div className="w-full max-w-sm animate-tarjeta">
        <div className="mb-8 flex flex-col items-center text-center">
          <LogoPeli tamano="lg" />
          <h1 className="mt-2 font-display text-[clamp(1.5rem,5vw,2rem)] leading-none tracking-[3px] text-gold">PeliStreams</h1>
          <p className="mt-2 text-sm text-white/50">Tu acceso</p>
        </div>
        <div className="rounded-[clamp(18px,5vw,28px)] border border-border bg-card/90 p-[clamp(1.4rem,5vw,2.5rem)] backdrop-blur-md sombra-tarjeta">{contenido}</div>
      </div>
    </div>
  );
}

export function Activar() {
  return (
    <Suspense fallback={null}>
      <FormularioActivar />
    </Suspense>
  );
}
