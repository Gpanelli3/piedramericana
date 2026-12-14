import { listCompartidosDeOts } from "@/lib/cortes-compartidos-api";
import { armarHojasCorte, type HojaCorte } from "@/lib/hoja-corte";
import { normalizePlanCorte } from "@/lib/plan-corte";
import { getOtProduccionById } from "@/lib/produccion-api";
import { listChapasPorOt } from "@/lib/stock-ot-api";

/** Hojas de corte de la OT. Vacío si faltan confirmar medidas: el dibujo todavía puede cambiar. */
export async function fetchHojasCorte(
  otId: string,
): Promise<{ data: HojaCorte[]; error: Error | null }> {
  const otRes = await getOtProduccionById(otId);
  if (otRes.error || !otRes.data) {
    return { data: [], error: otRes.error ?? new Error("No se encontró la OT.") };
  }
  const item = otRes.data;
  if (!item.orden.medidas_confirmadas) return { data: [], error: null };
  const [chapas, compartidos] = await Promise.all([
    listChapasPorOt(otId, ["Reservada", "Usada"]),
    listCompartidosDeOts([otId]),
  ]);
  const error = chapas.error ?? compartidos.error;
  if (error) return { data: [], error };
  return {
    data: armarHojasCorte({
      ot: {
        id: otId,
        cliente: item.cliente,
        trabajo: item.orden.titulo ?? "",
        // Sin la medida: cada hoja muestra la de su plancha.
        material: item.materialLabel.replace(/ · [\d.,×+ ]+ cm$/, ""),
      },
      plan: normalizePlanCorte(item.orden.plan_corte),
      chapaIds: chapas.data.map((c) => c.id),
      compartidos: compartidos.data,
    }),
    error: null,
  };
}
