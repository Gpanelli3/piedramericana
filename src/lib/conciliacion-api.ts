import type { ArticuloConPrecio } from "@/types/articulos";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { piezasDesdeOrden } from "@/lib/plan-corte";
import { listCompartidosDeOts, listOtsSeparadas } from "@/lib/cortes-compartidos-api";
import { esChapaRetazo } from "@/lib/stock-api";
import type { ChapaInventarioRow } from "@/lib/stock-ot-api";
import {
  hydratePresupuestoPayloadV1,
  isPresupuestoPayloadV1,
  type PresupuestoPayloadV1,
} from "@/types/presupuesto-payload";
import {
  conciliarSemana,
  lunesDeSemana,
  otAtrasada,
  otEnSemana,
  rangoEntregasDeSemana,
  type GrupoPiedra,
  type OtConciliacion,
  type PlanchaStock,
} from "@/lib/conciliacion";

/** Etapas en las que la OT todavía no se cortó. */
const ETAPAS_PENDIENTES_CORTE = ["medicion", "corte"];

type OtRow = {
  id: string;
  titulo: string | null;
  etapa: string | null;
  estado: string | null;
  medidas_confirmadas: boolean | null;
  fecha_programada: string | null;
  orden_key: string | null;
  venta_id: string | null;
  id_cliente: string | null;
};

function normalizar(s: string): string {
  return s.trim().toLowerCase();
}

/**
 * Trae las OTs cuya fecha de taller (entrega − 3 días) cae en la semana, con sus piezas,
 * y el Stock disponible de cada piedra, y arma la propuesta de cortes.
 * En la semana actual suma aparte lo atrasado y lo que no tiene fecha.
 * Solo lee: no reserva ni cambia nada.
 */
export async function fetchConciliacionSemana(
  lunes: Date,
): Promise<{ data: GrupoPiedra[]; atrasados: GrupoPiedra[]; sinFecha: GrupoPiedra[]; error: Error | null }> {
  const vacio = { data: [], atrasados: [], sinFecha: [] };
  if (!isSupabaseConfigured) return { ...vacio, error: null };
  const { desde, hasta } = rangoEntregasDeSemana(lunes);
  const esSemanaActual = lunes.getTime() === lunesDeSemana(new Date()).getTime();

  const consulta = supabase
    .from("ordenes_trabajo")
    .select("id,titulo,etapa,estado,medidas_confirmadas,fecha_programada,orden_key,venta_id,id_cliente")
    .in("etapa", ETAPAS_PENDIENTES_CORTE)
    .not("estado", "in", "(cancelled,done)");
  const otsRes = await (esSemanaActual
    ? consulta.or(`fecha_programada.is.null,fecha_programada.lte.${hasta}T23:59:59`)
    : consulta
        .gte("fecha_programada", `${desde}T00:00:00`)
        .lte("fecha_programada", `${hasta}T23:59:59`));
  if (otsRes.error) return { ...vacio, error: new Error(otsRes.error.message) };
  // Las que ya tienen un corte compartido (aprobado o cortado) no se vuelven a proponer.
  const compartidos = await listCompartidosDeOts((otsRes.data ?? []).map((o) => o.id));
  if (compartidos.error) return { ...vacio, error: compartidos.error };
  const yaAprobadas = new Set(compartidos.data.map((c) => c.otId));
  const ots = ((otsRes.data ?? []) as OtRow[]).filter((o) => {
    if (yaAprobadas.has(o.id)) return false;
    const fecha = o.fecha_programada?.slice(0, 10) ?? null;
    if (fecha && otEnSemana(fecha, lunes)) return true;
    return esSemanaActual && (!fecha || otAtrasada(fecha, lunes));
  });
  if (ots.length === 0) return { ...vacio, error: null };

  const separadas = await listOtsSeparadas(ots.map((o) => o.id));
  if (separadas.error) return { ...vacio, error: separadas.error };

  // Presupuesto de cada venta (de ahí salen las piezas y la piedra).
  const ventaIds = [...new Set(ots.map((o) => o.venta_id).filter(Boolean))] as string[];
  const ventasRes = await supabase.from("ventas").select("id,presupuesto_id").in("id", ventaIds);
  if (ventasRes.error) return { ...vacio, error: new Error(ventasRes.error.message) };
  const presIdPorVenta = new Map(
    (ventasRes.data ?? []).map((v) => [v.id as string, v.presupuesto_id as string | null]),
  );
  const presIds = [...new Set([...presIdPorVenta.values()].filter(Boolean))] as string[];
  const presRes = await supabase.from("presupuestos").select("id,payload").in("id", presIds);
  if (presRes.error) return { ...vacio, error: new Error(presRes.error.message) };
  const payloadPorPres = new Map<string, PresupuestoPayloadV1>();
  for (const p of presRes.data ?? []) {
    if (isPresupuestoPayloadV1(p.payload)) {
      payloadPorPres.set(p.id as string, hydratePresupuestoPayloadV1(p.payload));
    }
  }

  const ordenDeOt = (ot: OtRow) => {
    const presId = ot.venta_id ? presIdPorVenta.get(ot.venta_id) : null;
    const payload = presId ? payloadPorPres.get(presId) : null;
    if (!payload) return null;
    const key = (ot.orden_key ?? "").trim();
    return (key ? payload.ordenes.find((o) => o.key === key) : null) ?? payload.ordenes[0] ?? null;
  };

  const ordenes = ots.map((ot) => ({ ot, orden: ordenDeOt(ot) }));
  const articuloIds = [
    ...new Set(ordenes.flatMap(({ orden }) => orden?.items.map((i) => i.articuloId) ?? [])),
  ].filter(Boolean);
  const materialIds = [
    ...new Set(ordenes.map(({ orden }) => orden?.materialId).filter(Boolean)),
  ] as string[];
  const clienteIds = [...new Set(ots.map((o) => o.id_cliente).filter(Boolean))] as string[];

  const [artRes, matRes, cliRes, stockRes] = await Promise.all([
    articuloIds.length
      ? supabase
          .from("articulos")
          .select("id, codigo, descripcion, unidad, calcula_material, medida_estandar_m2, prefer_modo_manual, sort_order")
          .in("id", articuloIds)
      : Promise.resolve({ data: [], error: null }),
    materialIds.length
      ? supabase.from("materials").select("id,name").in("id", materialIds)
      : Promise.resolve({ data: [], error: null }),
    clienteIds.length
      ? supabase.from("clients").select("id,name").in("id", clienteIds)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("chapas_inventario").select("*").in("estado", ["Disponible", "Reservada"]),
  ]);
  const err = artRes.error ?? matRes.error ?? cliRes.error ?? stockRes.error;
  if (err) return { ...vacio, error: new Error(err.message) };

  const articulos = ((artRes.data ?? []) as Record<string, unknown>[]).map((a) => ({
    ...a,
    precio: null,
    moneda: "ars" as const,
  })) as ArticuloConPrecio[];
  const nombreMaterial = new Map(
    ((matRes.data ?? []) as { id: string; name: string }[]).map((m) => [m.id, m.name]),
  );
  const nombreCliente = new Map(
    ((cliRes.data ?? []) as { id: string; name: string }[]).map((c) => [c.id, c.name]),
  );

  const otsConciliacion: OtConciliacion[] = [];
  for (const { ot, orden } of ordenes) {
    if (!orden || orden.piedraDelCliente) continue;
    const materialId = orden.materialId?.trim() || "";
    const piedraLabel =
      (materialId && nombreMaterial.get(materialId)) ||
      orden.materialLibre?.trim() ||
      orden.planCorte?.materialLabel ||
      "";
    if (!piedraLabel && !materialId) continue;
    otsConciliacion.push({
      otId: ot.id,
      titulo: (ot.titulo ?? "").trim() || orden.titulo?.trim() || "OT",
      cliente: (ot.id_cliente && nombreCliente.get(ot.id_cliente)) || "Sin cliente",
      fechaEntrega: ot.fecha_programada?.slice(0, 10) ?? null,
      medidasConfirmadas: ot.medidas_confirmadas === true,
      piedraKey: materialId || normalizar(piedraLabel),
      piedraLabel: piedraLabel || "Piedra sin nombre",
      piezas: piezasDesdeOrden(orden, articulos),
    });
  }

  // Cada plancha se asigna a las piedras con las que coincide (por material o por nombre).
  const piedras = new Map<string, { materialId: string; label: string }>();
  for (const o of otsConciliacion) {
    piedras.set(o.piedraKey, {
      materialId: o.piedraKey === normalizar(o.piedraLabel) ? "" : o.piedraKey,
      label: normalizar(o.piedraLabel),
    });
  }
  const stock: PlanchaStock[] = [];
  for (const c of (stockRes.data ?? []) as ChapaInventarioRow[]) {
    for (const [key, piedra] of piedras) {
      const coincide =
        (piedra.materialId && c.material_id === piedra.materialId) ||
        (piedra.label && normalizar(c.material_label ?? "").includes(piedra.label));
      if (!coincide) continue;
      stock.push({
        id: c.id,
        bulto: c.bulto,
        largoCm: Number(c.largo_cm),
        anchoCm: Number(c.ancho_cm),
        loteCodigo: c.lote_codigo,
        esRetazo: esChapaRetazo({ chapaOrigenId: c.chapa_origen_id, motivoEstado: c.motivo_estado }),
        espesorCm: c.espesor_cm != null ? Number(c.espesor_cm) : null,
        piedraKey: key,
        otReservaId: c.estado === "Reservada" ? c.ot_reserva_id : null,
      });
    }
  }
  // Las planchas se reparten por urgencia: lo atrasado, la semana y al final lo que no tiene fecha.
  const usadas = new Set<string>();
  const esAtrasada = (o: OtConciliacion) => otAtrasada(o.fechaEntrega, lunes);
  const atrasados = conciliarSemana(otsConciliacion.filter(esAtrasada), stock, usadas, separadas.data);
  const data = conciliarSemana(
    otsConciliacion.filter((o) => o.fechaEntrega && !esAtrasada(o)),
    stock,
    usadas,
    separadas.data,
  );
  const sinFecha = conciliarSemana(
    otsConciliacion.filter((o) => !o.fechaEntrega),
    stock,
    usadas,
    separadas.data,
  );
  return { data, atrasados, sinFecha, error: null };
}
