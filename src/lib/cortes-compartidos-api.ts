import type { Json } from "@/types/database";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { normalizePlanCorte } from "@/lib/plan-corte";
import { armarAprobacion, sumarDias, type CorteConciliado, type GrupoPiedra } from "@/lib/conciliacion";

/** Cortes aprobados juntos en Conciliación. */
export type AprobacionCorte = {
  aprobacionId: string;
  piedraLabel: string;
  cortes: CorteConciliado[];
  /** Si ya se cortó alguna plancha de esta aprobación, no se puede deshacer. */
  empezada: boolean;
};

export async function aprobarCortesCompartidos(
  grupo: GrupoPiedra,
): Promise<{ error: Error | null }> {
  if (!isSupabaseConfigured) return { error: new Error("Supabase no configurado.") };
  const { cortes, liberar, planes } = armarAprobacion(grupo);
  const { error } = await supabase.rpc("aprobar_cortes_compartidos", {
    p_cortes: cortes.map((c) => ({
      chapa_id: c.plancha.chapaId,
      material_label: grupo.piedraLabel,
      plancha: c.plancha,
      piezas: c.piezas,
      ot_ids: c.otIds,
    })) as unknown as Json,
    p_liberar: liberar.map((p) => p.id),
    p_planes: planes as unknown as Json,
  });
  return { error: error ? new Error(error.message) : null };
}

export async function deshacerAprobacionCorte(
  aprobacionId: string,
  motivo = "Se deshizo desde Conciliación",
): Promise<{ error: Error | null }> {
  if (!isSupabaseConfigured) return { error: new Error("Supabase no configurado.") };
  const { error } = await supabase.rpc("anular_aprobacion_corte", {
    p_aprobacion_id: aprobacionId,
    p_motivo: motivo,
  });
  return { error: error ? new Error(error.message) : null };
}

/** Grupos de OTs que se decidió cortar cada una con su plancha. */
export async function listOtsSeparadas(
  otIds: string[],
): Promise<{ data: string[][]; error: Error | null }> {
  if (!isSupabaseConfigured || otIds.length === 0) return { data: [], error: null };
  const { data, error } = await supabase
    .from("cortes_separados")
    .select("ot_ids")
    .overlaps("ot_ids", otIds);
  if (error) return { data: [], error: new Error(error.message) };
  return { data: data.map((d) => d.ot_ids), error: null };
}

/** Deja de proponer juntar estas OTs. No toca reservas ni planchas. */
export async function cortarPorSeparado(grupo: GrupoPiedra): Promise<{ error: Error | null }> {
  if (!isSupabaseConfigured) return { error: new Error("Supabase no configurado.") };
  const { error } = await supabase
    .from("cortes_separados")
    .insert({ ot_ids: grupo.ots.map((o) => o.otId) });
  return { error: error ? new Error(error.message) : null };
}

/** Vuelve a proponer juntar estas OTs. */
export async function volverAJuntar(grupo: GrupoPiedra): Promise<{ error: Error | null }> {
  if (!isSupabaseConfigured) return { error: new Error("Supabase no configurado.") };
  const { error } = await supabase
    .from("cortes_separados")
    .delete()
    .contains("ot_ids", grupo.ots.map((o) => o.otId));
  return { error: error ? new Error(error.message) : null };
}

/**
 * Da de baja las planchas compartidas de la OT (solo la primera OT que corta) y
 * devuelve cuáles son, para no volver a procesarlas.
 */
export async function cortarCompartidosDeOt(
  otId: string,
): Promise<{ data: string[]; error: Error | null }> {
  const { data, error } = await supabase.rpc("cortar_compartidos_de_ot", { p_ot_id: otId });
  if (error) return { data: [], error: new Error(error.message) };
  return { data: data ?? [], error: null };
}

export type CompartidoDeOt = {
  otId: string;
  aprobacionId: string;
  chapaId: string;
  estado: "aprobado" | "cortado";
  piezas: CorteConciliado["piezas"];
};

/** Cortes compartidos vigentes (aprobados o ya cortados) de estas OTs. */
export async function listCompartidosDeOts(
  otIds: string[],
): Promise<{ data: CompartidoDeOt[]; error: Error | null }> {
  if (!isSupabaseConfigured || otIds.length === 0) return { data: [], error: null };
  const rel = await supabase
    .from("cortes_compartidos_ots")
    .select("corte_id,ot_id")
    .in("ot_id", otIds);
  if (rel.error) return { data: [], error: new Error(rel.error.message) };
  if (rel.data.length === 0) return { data: [], error: null };
  const cortes = await supabase
    .from("cortes_compartidos")
    .select("id,aprobacion_id,chapa_id,estado,piezas")
    .in("id", [...new Set(rel.data.map((r) => r.corte_id))])
    .neq("estado", "anulado");
  if (cortes.error) return { data: [], error: new Error(cortes.error.message) };
  const porId = new Map(cortes.data.map((c) => [c.id, c]));
  return {
    data: rel.data.flatMap((r) => {
      const c = porId.get(r.corte_id);
      if (!c) return [];
      return [
        {
          otId: r.ot_id,
          aprobacionId: c.aprobacion_id,
          chapaId: c.chapa_id,
          estado: c.estado as CompartidoDeOt["estado"],
          piezas: c.piezas as unknown as CorteConciliado["piezas"],
        },
      ];
    }),
    error: null,
  };
}

type FilaCorte = { plancha: Json; piezas: Json };

function corteDeFila(c: FilaCorte): CorteConciliado {
  const piezas = c.piezas as unknown as CorteConciliado["piezas"];
  return {
    plancha: c.plancha as unknown as CorteConciliado["plancha"],
    piezas,
    otIds: [...new Set(piezas.map((p) => p.otId))],
  };
}

type CorteHecho = AprobacionCorte & { cortadoEn: string };

/** Todo lo que se cortó en la semana que empieza ese lunes, junto o por separado. Lo último, primero. */
export async function listCortadosSemana(lunes: Date): Promise<{
  data: AprobacionCorte[];
  error: Error | null;
}> {
  if (!isSupabaseConfigured) return { data: [], error: null };
  const [juntos, solos] = await Promise.all([listCortadosJuntos(lunes), listCortadosSolos(lunes)]);
  return {
    data: [...juntos.data, ...solos.data].sort((a, b) => b.cortadoEn.localeCompare(a.cortadoEn)),
    error: juntos.error ?? solos.error,
  };
}

/** OTs que se cortaron con su propia plancha, sin pasar por un corte compartido. */
async function listCortadosSolos(
  lunes: Date,
): Promise<{ data: CorteHecho[]; error: Error | null }> {
  const movs = await supabase
    .from("stock_movimientos")
    .select("chapa_id,ot_id,created_at")
    .eq("tipo", "consumo")
    .not("ot_id", "is", null)
    .not("chapa_id", "is", null)
    .gte("created_at", lunes.toISOString())
    .lt("created_at", sumarDias(lunes, 7).toISOString())
    .order("created_at", { ascending: false });
  if (movs.error) return { data: [], error: new Error(movs.error.message) };
  if (movs.data.length === 0) return { data: [], error: null };

  const otIds = [...new Set(movs.data.map((m) => m.ot_id!))];
  const [compartidas, ots] = await Promise.all([
    supabase
      .from("cortes_compartidos")
      .select("chapa_id")
      .eq("estado", "cortado")
      .in("chapa_id", [...new Set(movs.data.map((m) => m.chapa_id!))]),
    supabase.from("ordenes_trabajo").select("id,titulo,id_cliente,plan_corte").in("id", otIds),
  ]);
  const err = compartidas.error ?? ots.error;
  if (err) return { data: [], error: new Error(err.message) };
  const clienteIds = [...new Set(ots.data!.map((o) => o.id_cliente).filter(Boolean))] as string[];
  const chapaIds = [...new Set(movs.data.map((m) => m.chapa_id!))];
  const [clientes, chapasRes] = await Promise.all([
    supabase.from("clients").select("id,name").in("id", clienteIds),
    supabase.from("chapas_inventario").select("id,material_id").in("id", chapaIds),
  ]);
  const err2 = clientes.error ?? chapasRes.error;
  if (err2) return { data: [], error: new Error(err2.message) };
  const materialIds = [...new Set(chapasRes.data!.map((c) => c.material_id).filter(Boolean))] as string[];
  const materiales = await supabase.from("materials").select("id,name").in("id", materialIds);
  if (materiales.error) return { data: [], error: new Error(materiales.error.message) };
  const nombre = new Map(clientes.data!.map((c) => [c.id, c.name]));
  const nombrePiedra = new Map(materiales.data.map((m) => [m.id, m.name]));
  const materialDeChapa = new Map(chapasRes.data!.map((c) => [c.id, c.material_id]));
  const yaJuntas = new Set(compartidas.data!.map((c) => c.chapa_id));

  const data = otIds.flatMap((otId): CorteHecho[] => {
    const ot = ots.data!.find((o) => o.id === otId);
    const plan = normalizePlanCorte(ot?.plan_corte);
    if (!ot || !plan) return [];
    const propios = movs.data.filter((m) => m.ot_id === otId && !yaJuntas.has(m.chapa_id!));
    const chapas = new Set(propios.map((m) => m.chapa_id));
    const planchas = plan.planchas.filter((p) => chapas.has(p.chapaId));
    if (planchas.length === 0) return [];
    return [
      {
        aprobacionId: `ot-${otId}`,
        piedraLabel: nombrePiedra.get(materialDeChapa.get(planchas[0]!.chapaId) ?? "") ?? plan.materialLabel,
        empezada: true,
        cortadoEn: propios[0]!.created_at,
        cortes: planchas.map((plancha) => ({
          plancha,
          otIds: [otId],
          piezas: plancha.piezas.map((p) => ({
            key: p.key,
            otId,
            cliente: (ot.id_cliente && nombre.get(ot.id_cliente)) || "Sin cliente",
            tituloOt: ot.titulo?.trim() || "OT",
            label: p.label,
            largoCm: p.largoCm,
            anchoCm: p.anchoCm,
          })),
        })),
      },
    ];
  });
  return { data, error: null };
}

async function listCortadosJuntos(
  lunes: Date,
): Promise<{ data: CorteHecho[]; error: Error | null }> {
  const { data, error } = await supabase
    .from("cortes_compartidos")
    .select("*")
    .eq("estado", "cortado")
    .gte("updated_at", lunes.toISOString())
    .lt("updated_at", sumarDias(lunes, 7).toISOString())
    .order("updated_at", { ascending: false });
  if (error) return { data: [], error: new Error(error.message) };
  const ids = [...new Set(data.map((c) => c.aprobacion_id))];
  return {
    data: ids.map((aprobacionId) => {
      const filas = data.filter((c) => c.aprobacion_id === aprobacionId);
      return {
        aprobacionId,
        piedraLabel: filas[0]!.material_label,
        empezada: true,
        cortadoEn: filas[0]!.updated_at,
        cortes: filas.map(corteDeFila),
      };
    }),
    error: null,
  };
}

/** Aprobaciones con algún corte pendiente. */
export async function listAprobacionesPendientes(): Promise<{
  data: AprobacionCorte[];
  error: Error | null;
}> {
  if (!isSupabaseConfigured) return { data: [], error: null };
  const pendientes = await supabase
    .from("cortes_compartidos")
    .select("aprobacion_id")
    .eq("estado", "aprobado");
  if (pendientes.error) return { data: [], error: new Error(pendientes.error.message) };
  const ids = [...new Set(pendientes.data.map((c) => c.aprobacion_id))];
  if (ids.length === 0) return { data: [], error: null };
  const res = await supabase
    .from("cortes_compartidos")
    .select("*")
    .in("aprobacion_id", ids)
    .order("created_at", { ascending: true });
  if (res.error) return { data: [], error: new Error(res.error.message) };

  const data = ids.map((aprobacionId): AprobacionCorte => {
    const filas = res.data.filter((c) => c.aprobacion_id === aprobacionId);
    return {
      aprobacionId,
      piedraLabel: filas[0]?.material_label ?? "",
      empezada: filas.some((c) => c.estado === "cortado"),
      cortes: filas
        .filter((c) => c.estado === "aprobado")
        .map(corteDeFila),
    };
  });
  return { data, error: null };
}
