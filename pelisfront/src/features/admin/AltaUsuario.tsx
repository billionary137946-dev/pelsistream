"use client";

// Alta de cliente u operador (2026-11-30). Solo el admin. Todos los campos son obligatorios; si falta uno, no se
// guarda (y el servidor lo vuelve a revisar). Sin contraseña: al crear sale la ventana para mandar su link por
// WhatsApp, y la persona crea su contraseña con él.
//   Cliente: saldo inicial obligatorio, $20,000 de entrada; arriba de $100,000 pide confirmar; máximo $1,000,000.
import { useState, type FormEvent } from "react";
import { api, ErrorApi } from "@/shared/lib/api";
import { LIMITES, limpiarTexto } from "@/shared/lib/inputs";
import { pesos } from "@/shared/lib/formato";
import type { DatosAcceso, Pais } from "@/shared/lib/whatsapp";
import { Campo } from "@/shared/ui/Campo";
import { CampoCelular } from "@/shared/ui/CampoCelular";
import { EnviarAcceso } from "@/shared/ui/EnviarAcceso";

export function AltaUsuario({
  rol,
  negocios,
  onCerrar,
  onCreado,
}: Readonly<{
  rol: "operador" | "cliente";
  negocios: string[];
  onCerrar: () => void;
  /** Para recargar las listas del panel. */
  onCreado: () => void;
}>) {
  const [alias, setAlias] = useState("");
  const [pais, setPais] = useState<Pais | "">("");
  const [celular, setCelular] = useState("");
  const [negocio, setNegocio] = useState(negocios.length === 1 ? negocios[0] : "");
  const [saldo, setSaldo] = useState(String(LIMITES.saldoInicial));
  const [confirmarAlto, setConfirmarAlto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [acceso, setAcceso] = useState<DatosAcceso | null>(null);

  const esCliente = rol === "cliente";
  const saldoNum = Number(saldo);
  const faltante = (() => {
    if (!alias.trim()) return "Escribe el nombre.";
    if (!pais) return "Selecciona el país.";
    if (celular.length !== 10) return "El celular debe tener 10 dígitos.";
    if (/^[01]/.test(celular)) return "Revisa el celular: no puede empezar en 0 ni en 1.";
    if (!negocio) return "Selecciona el negocio.";
    if (esCliente && (!saldo || saldoNum <= 0)) return "Pon el saldo inicial.";
    if (esCliente && saldoNum > LIMITES.saldoInicialMax) return `El máximo es ${pesos(LIMITES.saldoInicialMax)}.`;
    return null;
  })();

  async function crear(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (faltante) return setError(faltante);
    if (esCliente && saldoNum > LIMITES.saldoInicialAviso && !confirmarAlto) return setConfirmarAlto(true);
    setEnviando(true);
    try {
      const r = await api.post<{ acceso: DatosAcceso }>(esCliente ? "/clientes" : "/operadores", {
        alias: alias.trim(),
        pais,
        celular,
        negocio_id: negocio,
        ...(esCliente ? { saldo: saldoNum } : {}),
      });
      onCreado();
      setAcceso(r.acceso);
    } catch (err) {
      setError(err instanceof ErrorApi ? err.message : "No se pudo crear.");
      setConfirmarAlto(false);
    } finally {
      setEnviando(false);
    }
  }

  if (acceso) return <EnviarAcceso datos={acceso} titulo={`${esCliente ? "Cliente" : "Operador"} creado: manda su acceso`} onCerrar={onCerrar} />;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/90 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center">
      <div className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-border bg-card p-5 animate-tarjeta">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-lg tracking-wide text-gold">Nuevo {esCliente ? "cliente" : "operador"}</h3>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="text-xl leading-none text-white/40 hover:text-white">
            ×
          </button>
        </div>
        <form onSubmit={crear} className="flex flex-col gap-3">
          <Campo etiqueta="Nombre" ayuda="Cómo se le identifica en el sistema y en el talón.">
            <input
              value={alias}
              maxLength={LIMITES.alias}
              onChange={(e) => setAlias(limpiarTexto(e.target.value, LIMITES.alias))}
              placeholder="Ej. Rafa Piña"
              className="campo"
            />
          </Campo>
          <Campo etiqueta="Celular" ayuda="Con él entra a la app. El país es para mandarle el WhatsApp.">
            <CampoCelular
              pais={pais}
              celular={celular}
              onCambiar={(p, c) => {
                setPais(p);
                setCelular(c);
              }}
            />
          </Campo>
          <Campo etiqueta="Negocio">
            <select value={negocio} onChange={(e) => setNegocio(e.target.value)} className="campo">
              <option value="">Selecciona el negocio</option>
              {negocios.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Campo>
          {esCliente && (
            <Campo etiqueta="Saldo inicial" ayuda={`${saldoNum > 0 ? pesos(saldoNum) + " · " : ""}Obligatorio. Máximo ${pesos(LIMITES.saldoInicialMax)}.`}>
              <input
                type="text"
                inputMode="numeric"
                value={saldo}
                onChange={(e) => {
                  setSaldo(e.target.value.replace(/\D/g, "").slice(0, 7));
                  setConfirmarAlto(false);
                }}
                className="campo tabular-nums"
                aria-label="Saldo inicial"
              />
            </Campo>
          )}

          {confirmarAlto && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm">
              <p className="font-bold text-amber-200">
                ¿Seguro? Vas a darle {pesos(saldoNum)} a {alias.trim() || "este cliente"}.
              </p>
              <p className="mt-0.5 text-xs text-white/60">Es más de {pesos(LIMITES.saldoInicialAviso)}.</p>
            </div>
          )}
          {error && <p className="text-sm text-red-300">{error}</p>}

          <button type="submit" disabled={enviando} className="btn-gold mt-1 disabled:opacity-60">
            {enviando ? "Creando…" : confirmarAlto ? "Sí, crear y mandar acceso" : "Crear y mandar acceso"}
          </button>
          {confirmarAlto && (
            <button type="button" onClick={() => setConfirmarAlto(false)} className="min-h-10 text-sm font-bold text-white/60 hover:text-white">
              Corregir el saldo
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
