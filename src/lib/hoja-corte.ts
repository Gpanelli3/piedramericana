import type { CorteConciliado } from "@/lib/conciliacion";
import type { PlanCorte, PlanCortePlancha } from "@/lib/plan-corte";

export type PiezaHojaCorte = {
  key: string;
  /** El mismo número va en el dibujo y en la lista. */
  numero: number;
  otId: string;
  cliente: string;
  trabajo: string;
  label: string;
  largoCm: number;
  anchoCm: number;
};

/** Una hoja por plancha: qué se corta y qué queda. */
export type HojaCorte = {
  plancha: PlanCortePlancha;
  material: string;
  /** De la plancha salen piezas de más de un trabajo. */
  compartida: boolean;
  piezas: PiezaHojaCorte[];
};

type Dueno = { otId: string; cliente: string; trabajo: string };

function armarHoja(
  plancha: PlanCortePlancha,
  material: string,
  duenoDe: (key: string) => Dueno,
): HojaCorte {
  const piezas = plancha.piezas.map(
    (p, i): PiezaHojaCorte => ({
      key: p.key,
      numero: i + 1,
      ...duenoDe(p.key),
      label: p.label,
      largoCm: p.largoCm,
      anchoCm: p.anchoCm,
    }),
  );
  return {
    plancha,
    material,
    compartida: new Set(piezas.map((p) => p.otId)).size > 1,
    piezas,
  };
}

/** Hoja de un corte aprobado en Conciliación. */
export function hojaDeCorteConciliado(
  corte: Pick<CorteConciliado, "plancha" | "piezas">,
  material: string,
): HojaCorte {
  const duenos = new Map(corte.piezas.map((p) => [p.key, p]));
  return armarHoja(corte.plancha, material, (key) => {
    const p = duenos.get(key);
    return { otId: p?.otId ?? "", cliente: p?.cliente ?? "—", trabajo: p?.tituloOt ?? "—" };
  });
}

export function armarHojasCorte(opts: {
  ot: { id: string; cliente: string; trabajo: string; material: string };
  plan: PlanCorte | null;
  /** Planchas que la OT tiene hoy, reservadas o ya cortadas. */
  chapaIds: string[];
  compartidos: { chapaId: string; piezas: CorteConciliado["piezas"] }[];
}): HojaCorte[] {
  const { ot, plan } = opts;
  if (!plan) return [];
  // Si a la OT le cambiaron una plancha a mano, el dibujo ya no corresponde.
  const asignadas = new Set(opts.chapaIds);
  if (plan.planchas.some((p) => !asignadas.has(p.chapaId))) return [];

  const duena: Dueno = { otId: ot.id, cliente: ot.cliente, trabajo: ot.trabajo };
  return plan.planchas.map((plancha) => {
    const compartido = opts.compartidos.find((c) => c.chapaId === plancha.chapaId);
    return compartido
      ? hojaDeCorteConciliado({ plancha, piezas: compartido.piezas }, ot.material)
      : armarHoja(plancha, ot.material, () => duena);
  });
}
