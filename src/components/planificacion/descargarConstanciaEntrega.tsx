import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import {
  ConstanciaEntregaDocumento,
  type ConstanciaEntregaDatos,
} from "@/components/planificacion/ConstanciaEntregaDocumento";
import { horaCorta } from "@/components/planificacion/plan-ui";
import { otTituloDisplay } from "@/components/produccion/ot-ui";
import { descargarElementoComoPdf } from "@/lib/descargar-pdf";
import type { PlanEvento } from "@/lib/planificacion-api";
import { coalesceTipoEntrega, etiquetaTipoEntrega } from "@/lib/planificacion-reglas";
import { fetchRotuloOt } from "@/lib/rotulo-ot-api";

/** Arma la constancia de entrega (o de retiro) fuera de pantalla y la baja como PDF para imprimir. */
export async function descargarConstanciaEntrega(ev: PlanEvento): Promise<{ error: Error | null }> {
  const ot = ev.ot;
  if (ev.tipo !== "entrega" || !ot) return { error: new Error("Solo las entregas tienen constancia.") };

  // Las piezas con sus medidas, igual que en el rótulo de la OT.
  const rotulo = await fetchRotuloOt(ot.orden.id);
  if (rotulo.error || !rotulo.data) {
    return { error: rotulo.error ?? new Error("No se pudieron cargar las piezas de la OT.") };
  }

  const tipo = coalesceTipoEntrega(ot.orden.tipo_entrega);
  const horario = ev.hora_desde
    ? ` · ${horaCorta(ev.hora_desde)}${ev.hora_hasta ? ` a ${horaCorta(ev.hora_hasta)}` : ""}`
    : "";
  const datos: ConstanciaEntregaDatos = {
    retiraEnFabrica: tipo === "retira",
    tipoEntrega: etiquetaTipoEntrega(tipo),
    cliente: ot.cliente,
    presupuestoNumero: ot.presupuestoNumero,
    ot: otTituloDisplay(ot),
    cuando: `${format(parseISO(ev.fecha), "dd/MM/yyyy", { locale: es })}${horario}`,
    direccion: ot.direccionObra !== "—" ? ot.direccionObra : "",
    referencia: ot.referenciaObra !== ot.direccionObra ? ot.referenciaObra : "",
    contacto: ot.contacto,
    telefono: ot.telefono,
    quienesVan: ev.empleados.map((e) => e.nombre).join(", "),
    material: ot.materialLabel,
    piezas: rotulo.data.piezas,
    notas: (ev.notas ?? "").trim(),
  };

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, {
    position: "fixed",
    left: "0",
    top: "0",
    width: "210mm",
    background: "#ffffff",
    zIndex: "-1",
    pointerEvents: "none",
  });
  document.body.appendChild(host);

  const root = createRoot(host);
  flushSync(() => {
    root.render(
      <div style={{ width: "210mm", background: "#ffffff" }}>
        <ConstanciaEntregaDocumento datos={datos} />
      </div>,
    );
  });

  try {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    const el = host.firstElementChild;
    if (!(el instanceof HTMLElement)) return { error: new Error("No se pudo generar el PDF.") };
    const prefijo = datos.retiraEnFabrica ? "Retiro" : "Entrega";
    await descargarElementoComoPdf(el, `${prefijo}_${[ot.presupuestoNumero, otTituloDisplay(ot)].join("_")}`);
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e : new Error("No se pudo descargar la constancia.") };
  } finally {
    root.unmount();
    host.remove();
  }
}
