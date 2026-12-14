import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { HojaCorteDocumento } from "@/components/produccion/HojaCorteDocumento";
import { RotuloOtDocumento } from "@/components/produccion/RotuloOtDocumento";
import { descargarElementoComoPdf } from "@/lib/descargar-pdf";
import type { HojaCorte } from "@/lib/hoja-corte";
import { fetchHojasCorte } from "@/lib/hoja-corte-api";
import { fetchRotuloOt } from "@/lib/rotulo-ot-api";

/** Arma las páginas fuera de pantalla y las baja en un solo PDF. */
async function descargarPaginas(
  paginas: ReactNode[],
  nombre: string,
): Promise<{ error: Error | null }> {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.position = "fixed";
  host.style.left = "0";
  host.style.top = "0";
  host.style.width = "210mm";
  host.style.background = "#ffffff";
  host.style.zIndex = "-1";
  host.style.pointerEvents = "none";
  document.body.appendChild(host);

  const root = createRoot(host);
  flushSync(() => {
    root.render(
      paginas.map((pagina, i) => (
        <div key={i} style={{ width: "210mm", background: "#ffffff" }}>
          {pagina}
        </div>
      )),
    );
  });

  try {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    const elementos = [...host.children].filter((el) => el instanceof HTMLElement);
    await descargarElementoComoPdf(elementos, nombre);
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e : new Error("No se pudo descargar el PDF.") };
  } finally {
    root.unmount();
    host.remove();
  }
}

const paginaDeCorte = (h: HojaCorte) => <HojaCorteDocumento hoja={h} />;

/** Baja el rótulo con sus hojas de corte como PDF, sin abrir otra vista. */
export async function descargarRotuloOt(otId: string): Promise<{ error: Error | null }> {
  const [res, hojas] = await Promise.all([fetchRotuloOt(otId), fetchHojasCorte(otId)]);
  if (res.error || !res.data) {
    return { error: res.error ?? new Error("No se pudo armar el rótulo.") };
  }
  if (hojas.error) return { error: hojas.error };
  const base = [res.data.presupuestoNumero, res.data.titulo].filter(Boolean).join("_");
  return descargarPaginas(
    [<RotuloOtDocumento datos={res.data} />, ...hojas.data.map(paginaDeCorte)],
    `Rotulo_${base || "OT"}`,
  );
}

/** Baja solo las hojas de corte, una por plancha. */
export function descargarHojasCorte(hojas: HojaCorte[]): Promise<{ error: Error | null }> {
  return descargarPaginas(
    hojas.map(paginaDeCorte),
    `Hoja_de_corte_${hojas.map((h) => h.plancha.bulto).join("_")}`,
  );
}
