"use client";

// Celular con país (2026-11-30): el MISMO campo en login, registro, alta y "olvidé". Se elige el país (🇲🇽 +52 /
// 🇺🇸 +1) y se escriben los 10 dígitos; si se pega el número con prefijo (+1…, 001…, +52…), el país cambia solo.
// Para entrar se usan los 10 dígitos; el país sirve para mandar el WhatsApp.
import { PAISES, separarPais, type Pais } from "@/shared/lib/whatsapp";

export function CampoCelular({
  pais,
  celular,
  onCambiar,
  pedirPais = true,
  id,
  autoFocus = false,
}: Readonly<{
  pais: Pais | "";
  celular: string;
  onCambiar: (pais: Pais | "", celular: string) => void;
  /** false = solo los 10 dígitos (el país no se pide, ej. el login también funciona sin él). */
  pedirPais?: boolean;
  id?: string;
  autoFocus?: boolean;
}>) {
  const faltan = 10 - celular.length;
  return (
    <div>
      <div className={`grid gap-2 ${pedirPais ? "grid-cols-[8.5rem_minmax(0,1fr)]" : "grid-cols-1"}`}>
        {pedirPais && (
          <select
            value={pais}
            onChange={(e) => onCambiar(e.target.value as Pais | "", celular)}
            aria-label="País del celular"
            className={`campo min-w-0 px-2.5 ${pais ? "" : "text-white/50"}`}
          >
            <option value="">País…</option>
            {PAISES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.corto}
              </option>
            ))}
          </select>
        )}
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          autoFocus={autoFocus}
          value={celular}
          onChange={(e) => {
            const r = separarPais(e.target.value);
            onCambiar(r.pais ?? pais, r.celular);
          }}
          placeholder="10 dígitos"
          aria-label="Número de celular"
          className="campo min-w-0 tabular-nums"
        />
      </div>
      {/^[01]/.test(celular) && (
        <p className="mt-1 text-[11px] text-red-300">Revisa el número: un celular de México o EE. UU. no empieza en 0 ni en 1.</p>
      )}
      {celular.length > 0 && faltan > 0 && !/^[01]/.test(celular) && (
        <p className="mt-1 text-[11px] text-amber-200/80">
          Faltan {faltan} dígito{faltan === 1 ? "" : "s"}.
        </p>
      )}
    </div>
  );
}
