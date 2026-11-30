// WhatsApp y número con país (2026-11-30). Solo México (+52) y EE. UU./Canadá (+1).
export type Pais = "52" | "1";
// "corto" va en pantalla: las banderas no se dibujan en Windows (salen como "us").
export const PAISES: { id: Pais; bandera: string; nombre: string; corto: string }[] = [
  { id: "52", bandera: "🇲🇽", nombre: "México", corto: "+52 México" },
  { id: "1", bandera: "🇺🇸", nombre: "EE. UU. / Canadá", corto: "+1 EE. UU." },
];

/** Separa país y 10 dígitos de lo que se escribió o pegó: "+1 914 359 7319", "001 650…", "+52 55…", "+521 55…".
 *  Si solo vienen 10 dígitos, el país queda null (se respeta el que ya estaba elegido). */
export function separarPais(texto: string): { pais: Pais | null; celular: string } {
  const crudo = texto.trim();
  const d = crudo.replace(/\D/g, "");
  if (d.startsWith("001") && d.length === 13) return { pais: "1", celular: d.slice(3) };
  if (d.startsWith("00") && d.length >= 12) return separarPais(`+${d.slice(2)}`);
  if (d.startsWith("521") && d.length === 13) return { pais: "52", celular: d.slice(3) };
  if (d.startsWith("52") && d.length === 12) return { pais: "52", celular: d.slice(2) };
  if (d.startsWith("1") && d.length === 11) return { pais: "1", celular: d.slice(1) };
  return { pais: null, celular: d.slice(0, 10) };
}

/** "55 1234 5678" / "(914) 359-7319" para mostrarlo bonito. */
export function formatoCelular(pais: Pais | null, celular: string): string {
  const d = celular.replace(/\D/g, "");
  if (d.length !== 10) return d;
  return pais === "1" ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}`;
}

export type DatosAcceso = { enlace: string; celular: string; pais: string; alias: string; horas: number };

/** Mensaje listo para mandar. tipo "recuperar" = olvidó su contraseña. */
export function mensajeAcceso(d: DatosAcceso, tipo: "acceso" | "recuperar" = "acceso"): string {
  const nombre = d.alias.split(" ")[0];
  const intro =
    tipo === "recuperar"
      ? `Hola ${nombre}, aquí está tu link para crear una contraseña nueva de PeliStreams 👇`
      : `Hola ${nombre}, ya tienes acceso a PeliStreams 👇`;
  return `${intro}\n${d.enlace}\n\n1) Abre el link y confirma tu número.\n2) Crea tu contraseña.\n3) Instala la app y entra desde su ícono.\n\nEl link sirve una sola vez y vence en ${d.horas} horas.`;
}

/** Abre WhatsApp con el número y el mensaje ya puestos. */
export const enlaceWhatsApp = (d: DatosAcceso, tipo: "acceso" | "recuperar" = "acceso") =>
  `https://wa.me/${d.pais}${d.celular}?text=${encodeURIComponent(mensajeAcceso(d, tipo))}`;
