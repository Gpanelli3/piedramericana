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
import { elementoComoPdfBlob } from "@/lib/descargar-pdf";
import type { PlanEvento } from "@/lib/planificacion-api";
import { coalesceTipoEntrega, etiquetaTipoEntrega } from "@/lib/planificacion-reglas";
import { cargarConfiguracionEmpresa } from "@/lib/configuracion-api";
import { bachaConstancia, piezaConstancia } from "@/lib/constancia-entrega";
import { fetchMedidasOt } from "@/lib/ot-medidas-api";

export type ConstanciaEntrega = { datos: ConstanciaEntregaDatos; nombreArchivo: string };

/** Junta los datos de la constancia de entrega (o de retiro) de un trabajo del calendario. */
export async function cargarConstanciaEntrega(
  ev: PlanEvento,
): Promise<{ data: ConstanciaEntrega; error: null } | { data: null; error: Error }> {
  const ot = ev.ot;
  if (ev.tipo !== "entrega" || !ot) {
    return { data: null, error: new Error("Solo las entregas tienen constancia.") };
  }

  // Los datos de la empresa van en el encabezado: tienen que estar antes de armar el PDF.
  const [medidas] = await Promise.all([fetchMedidasOt(ot.orden.id), cargarConfiguracionEmpresa()]);
  if (medidas.error) return { data: null, error: medidas.error };

  const tipo = coalesceTipoEntrega(ot.orden.tipo_entrega);
  const horario = ev.hora_desde
    ? ` · ${horaCorta(ev.hora_desde)}${ev.hora_hasta ? ` a ${horaCorta(ev.hora_hasta)}` : ""}`
    : "";
  const datos: ConstanciaEntregaDatos = {
    tipo,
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
    piezas: (medidas.data?.items ?? []).map(piezaConstancia),
    bacha: bachaConstancia(ot.orden),
    notas: (ev.notas ?? "").trim(),
  };
  const prefijo = tipo === "retira" ? "Retiro" : "Entrega";
  return {
    data: { datos, nombreArchivo: `${prefijo}_${[ot.presupuestoNumero, otTituloDisplay(ot)].join("_")}` },
    error: null,
  };
}

const COPIAS = [
  { nombre: "Original", para: "Para la empresa" },
  { nombre: "Duplicado", para: "Para el cliente" },
];

/** Original y duplicado, en hojas A4 con sus márgenes: iguales en la vista previa, el PDF y la impresión. */
export function ConstanciaEntregaHojas({ datos }: { datos: ConstanciaEntregaDatos }) {
  return (
    <>
      {COPIAS.map((copia, i) => (
        <div
          key={copia.nombre}
          style={{
            width: "210mm",
            padding: "10mm",
            boxSizing: "border-box",
            background: "#ffffff",
            breakAfter: i < COPIAS.length - 1 ? "page" : undefined,
          }}
        >
          <ConstanciaEntregaDocumento datos={datos} copia={copia} />
        </div>
      ))}
    </>
  );
}

/** Arma la constancia fuera de pantalla, en tamaño real, y la devuelve como PDF. */
export async function constanciaEntregaPdf({ datos, nombreArchivo }: ConstanciaEntrega): Promise<File> {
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
    root.render(<ConstanciaEntregaHojas datos={datos} />);
  });

  try {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    const hojas = Array.from(host.children).filter((n): n is HTMLElement => n instanceof HTMLElement);
    const { blob, filename } = await elementoComoPdfBlob(hojas, nombreArchivo);
    return new File([blob], filename, { type: "application/pdf" });
  } finally {
    root.unmount();
    host.remove();
  }
}
