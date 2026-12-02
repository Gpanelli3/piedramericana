import type { MedidaItemEditable } from "@/lib/ot-medidas-api";
import { formatMetraje, labelUnidad, parseDecimalInput } from "@/lib/presupuesto-calculos";
import { formatoDimRotulo, textoBachaRotulo } from "@/lib/rotulo-ot-api";
import type { UnidadArticuloDb } from "@/types/database";

/** Lo que se imprime en la constancia de entrega (reglas puras, testeables). */

export type ConstanciaPieza = { cantidad: string; articulo: string; medidas: string };

type PiezaInput = Pick<
  MedidaItemEditable,
  "articuloLabel" | "unidad" | "modoIngreso" | "altoM" | "anchoM" | "cantidad"
>;

/**
 * Cuántas van y de qué medida. Sin los m² calculados: incluyen el desperdicio
 * y a quien recibe no le cierran con las medidas.
 */
export function piezaConstancia(p: PiezaInput): ConstanciaPieza {
  const articulo = p.articuloLabel.trim() || "Pieza";
  const cant = parseDecimalInput(p.cantidad);
  const alto = parseDecimalInput(p.altoM);
  const ancho = parseDecimalInput(p.anchoM);
  const cantidad = cant > 0 ? formatoDimRotulo(p.cantidad) : "—";

  if (p.unidad === "M2" && p.modoIngreso === "manual") {
    // Cargada por superficie: lo que se escribió en cantidad son los m².
    return { cantidad: cant > 0 ? `${formatMetraje(cant)} m²` : "—", articulo, medidas: "—" };
  }
  if (p.unidad === "M2") {
    const medidas = alto > 0 && ancho > 0 ? `${formatoDimRotulo(p.altoM)} × ${formatoDimRotulo(p.anchoM)} m` : "—";
    // Con medidas y sin cantidad es una sola pieza, igual que en el presupuesto.
    return { cantidad: medidas !== "—" && p.cantidad.trim() === "" ? "1" : cantidad, articulo, medidas };
  }
  if (p.unidad === "ML") {
    return {
      cantidad: cant > 0 ? `${cantidad} ml` : "—",
      articulo,
      medidas: alto > 0 ? `alto ${formatoDimRotulo(p.altoM)} m` : "—",
    };
  }
  const conUnidad = p.unidad === "KG" || p.unidad === "TON";
  return {
    cantidad: cant > 0 && conUnidad ? `${cantidad} ${labelUnidad(p.unidad as UnidadArticuloDb)}` : cantidad,
    articulo,
    medidas: "—",
  };
}

/** Bacha del trabajo en una línea; vacío si no lleva. */
export function bachaConstancia(orden: {
  bacha_requerida: boolean;
  bacha_id: string | null;
  bacha_tipo: string | null;
  bacha_origen: string | null;
}): string {
  if (!orden.bacha_requerida) return "";
  const { titulo, detalle } = textoBachaRotulo({
    requerida: true,
    asignada: Boolean(orden.bacha_id),
    tipo: orden.bacha_tipo,
    origen: orden.bacha_origen,
  });
  return [titulo, detalle].filter(Boolean).join(" · ");
}
