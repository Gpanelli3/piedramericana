import {
  planificarCorte,
  type PiezaPlanCorte,
  type PlanchaCandidata,
  type PlanCortePlancha,
} from "@/lib/plan-corte";

/** Días que el trabajo tiene que estar listo en el taller antes de la entrega. */
export const DIAS_TALLER_ANTES = 3;

/** Una OT pendiente de corte, con lo necesario para conciliar. */
export type OtConciliacion = {
  otId: string;
  titulo: string;
  cliente: string;
  /** yyyy-mm-dd */
  fechaEntrega: string;
  medidasConfirmadas: boolean;
  /** Clave de la piedra para agrupar (material_id o nombre en minúsculas). */
  piedraKey: string;
  piedraLabel: string;
  piezas: PiezaPlanCorte[];
};

/** Plancha o sobrante de Stock que puede usarse para una piedra. */
export type PlanchaStock = PlanchaCandidata & {
  piedraKey: string;
  /** Si está reservada, para qué OT. */
  otReservaId: string | null;
};

export type PiezaDeCorte = {
  otId: string;
  cliente: string;
  tituloOt: string;
  label: string;
  largoCm: number;
  anchoCm: number;
};

export type CorteConciliado = {
  plancha: PlanCortePlancha;
  /** Pieza del plan (por key) → de qué OT y cliente es. */
  piezas: Array<PiezaDeCorte & { key: string }>;
  /** OTs distintas que usan esta plancha. */
  otIds: string[];
};

export type GrupoPiedra = {
  piedraKey: string;
  piedraLabel: string;
  /** OTs medidas que entran en la propuesta. */
  ots: OtConciliacion[];
  /** OTs de esta piedra que todavía no tienen medidas confirmadas. */
  otsEsperandoMedidas: OtConciliacion[];
  cortes: CorteConciliado[];
  /** Piezas que no entran en ninguna plancha disponible. */
  piezasSinCabida: PiezaDeCorte[];
  /** Cuántas planchas harían falta si cada OT se cortara por separado. */
  cortesPorSeparado: number;
  m2Piezas: number;
};

const SEP = "§";

function isoDia(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function desdeIso(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

/** Lunes de la semana de `fecha` (semana de lunes a domingo). */
export function lunesDeSemana(fecha: Date): Date {
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  const dia = d.getDay(); // 0 domingo
  d.setDate(d.getDate() - (dia === 0 ? 6 : dia - 1));
  return d;
}

export function sumarDias(fecha: Date, dias: number): Date {
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  d.setDate(d.getDate() + dias);
  return d;
}

/** Fecha en que el trabajo tiene que estar en el taller (entrega − 3 días). */
export function fechaTaller(fechaEntrega: string): string {
  return isoDia(sumarDias(desdeIso(fechaEntrega), -DIAS_TALLER_ANTES));
}

/** Si la fecha de taller de la OT cae en la semana que empieza en `lunes`. */
export function otEnSemana(fechaEntrega: string, lunes: Date): boolean {
  const t = fechaTaller(fechaEntrega);
  return t >= isoDia(lunes) && t <= isoDia(sumarDias(lunes, 6));
}

/** Rango de entregas que corresponde a la semana de taller (para pedir a la base). */
export function rangoEntregasDeSemana(lunes: Date): { desde: string; hasta: string } {
  return {
    desde: isoDia(sumarDias(lunes, DIAS_TALLER_ANTES)),
    hasta: isoDia(sumarDias(lunes, 6 + DIAS_TALLER_ANTES)),
  };
}

function m2(largoCm: number, anchoCm: number): number {
  return (largoCm * anchoCm) / 10_000;
}

/**
 * Arma la propuesta de una piedra: junta las piezas de todas las OTs medidas y
 * busca la menor cantidad de planchas (sobrantes primero), sin importar el cliente.
 */
export function conciliarPiedra(
  ots: OtConciliacion[],
  stock: PlanchaStock[],
): GrupoPiedra {
  const primera = ots[0];
  const medidas = ots.filter((o) => o.medidasConfirmadas && o.piezas.length > 0);
  const esperando = ots.filter((o) => !o.medidasConfirmadas);
  const otIds = new Set(medidas.map((o) => o.otId));
  const usables = stock.filter((p) => !p.otReservaId || otIds.has(p.otReservaId));

  const porKey = new Map<string, PiezaDeCorte>();
  const piezas: PiezaPlanCorte[] = [];
  for (const ot of medidas) {
    for (const p of ot.piezas) {
      const key = `${ot.otId}${SEP}${p.key}`;
      porKey.set(key, {
        otId: ot.otId,
        cliente: ot.cliente,
        tituloOt: ot.titulo,
        label: p.label,
        largoCm: p.largoCm,
        anchoCm: p.anchoCm,
      });
      piezas.push({ ...p, key, itemKey: `${ot.otId}${SEP}${p.itemKey}` });
    }
  }

  const plan = planificarCorte({ piezas, planchas: usables, materialLabel: primera?.piedraLabel });
  const cortes: CorteConciliado[] = plan.planchas.map((plancha) => {
    const ps = plancha.piezas.map((p) => ({ key: p.key, ...porKey.get(p.key)! }));
    return { plancha, piezas: ps, otIds: [...new Set(ps.map((p) => p.otId))] };
  });

  let cortesPorSeparado = 0;
  for (const ot of medidas) {
    const solo = planificarCorte({
      piezas: ot.piezas,
      planchas: stock.filter((p) => !p.otReservaId || p.otReservaId === ot.otId),
    });
    cortesPorSeparado += solo.planchas.length;
  }

  return {
    piedraKey: primera?.piedraKey ?? "",
    piedraLabel: primera?.piedraLabel ?? "",
    ots: medidas,
    otsEsperandoMedidas: esperando,
    cortes,
    piezasSinCabida: plan.piezasSinCabida.map((p) => porKey.get(p.key)!).filter(Boolean),
    cortesPorSeparado,
    m2Piezas: piezas.reduce((s, p) => s + m2(p.largoCm, p.anchoCm), 0),
  };
}

/** Agrupa las OTs por piedra y concilia cada grupo. Ordena por piedra. */
export function conciliarSemana(
  ots: OtConciliacion[],
  stock: PlanchaStock[],
): GrupoPiedra[] {
  const grupos = new Map<string, OtConciliacion[]>();
  for (const ot of ots) {
    const arr = grupos.get(ot.piedraKey) ?? [];
    arr.push(ot);
    grupos.set(ot.piedraKey, arr);
  }
  return [...grupos.entries()]
    .map(([key, lista]) => conciliarPiedra(lista, stock.filter((p) => p.piedraKey === key)))
    .sort((a, b) => a.piedraLabel.localeCompare(b.piedraLabel, "es"));
}
