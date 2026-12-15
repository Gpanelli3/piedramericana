import {
  planDesdePlanchas,
  planificarCorte,
  type PiezaPlanCorte,
  type PlanchaCandidata,
  type PlanCorte,
  type PlanCortePlancha,
} from "@/lib/plan-corte";

/** Días que el trabajo tiene que estar listo en el taller antes de la entrega. */
export const DIAS_TALLER_ANTES = 3;

/** Una OT pendiente de corte, con lo necesario para conciliar. */
export type OtConciliacion = {
  otId: string;
  titulo: string;
  cliente: string;
  /** yyyy-mm-dd; null si la OT no tiene fecha. */
  fechaEntrega: string | null;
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
  /** OT que ya tenía reservada esta plancha. */
  reservadaPara?: string | null;
};

export type GrupoPiedra = {
  piedraKey: string;
  piedraLabel: string;
  /** OTs medidas que entran en la propuesta. */
  ots: OtConciliacion[];
  /** OTs de esta piedra que todavía no tienen medidas confirmadas. */
  otsEsperandoMedidas: OtConciliacion[];
  /** OTs medidas sin piezas con largo y ancho: no se pueden ubicar en una plancha. */
  otsSinPiezas: OtConciliacion[];
  cortes: CorteConciliado[];
  /** Piezas que no entran en ninguna plancha disponible. */
  piezasSinCabida: PiezaDeCorte[];
  /** Cuántas planchas harían falta si cada OT se cortara por separado. */
  cortesPorSeparado: number;
  /** Juntar o cambiar planchas ahorra respecto de cortar cada OT con la suya. */
  ahorra: boolean;
  /** Juntarlas ahorraba, pero se decidió cortar cada OT con su plancha. */
  porSeparado: boolean;
  /** Planchas reservadas a estas OTs que la propuesta deja de usar. */
  seLiberan: PlanchaStock[];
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

/** Si el trabajo quedó pendiente de antes de la semana de `lunes`. */
export function otAtrasada(fechaEntrega: string | null, lunes: Date): boolean {
  return fechaEntrega != null && fechaTaller(fechaEntrega) < isoDia(lunes);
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

/** Si dos listas de piezas tienen las mismas medidas, sin importar el orden ni el giro. */
export function mismasMedidas(
  a: Array<{ largoCm: number; anchoCm: number }>,
  b: Array<{ largoCm: number; anchoCm: number }>,
): boolean {
  const firma = (l: typeof a) =>
    l
      .map((p) => `${Math.max(p.largoCm, p.anchoCm)}x${Math.min(p.largoCm, p.anchoCm)}`)
      .sort()
      .join("|");
  return firma(a) === firma(b);
}

type Reparto = { planchas: PlanCortePlancha[]; sinCabida: PiezaPlanCorte[] };

/**
 * Cada OT por su lado: se queda con la plancha que ya tiene reservada si le alcanza;
 * si no, toma de lo disponible. Una plancha no se reparte dos veces.
 */
function repartoPorSeparado(
  porOt: Array<{ otId: string; piezas: PiezaPlanCorte[] }>,
  stock: PlanchaStock[],
): Reparto {
  const usadas = new Set<string>();
  const out: Reparto = { planchas: [], sinCabida: [] };
  for (const { otId, piezas } of porOt) {
    const propias = stock.filter((p) => p.otReservaId === otId);
    let plan = planificarCorte({ piezas, planchas: propias });
    if (plan.piezasSinCabida.length > 0 || plan.planchas.length === 0) {
      const libres = stock.filter((p) => !p.otReservaId && !usadas.has(p.id));
      plan = planificarCorte({ piezas, planchas: [...propias, ...libres] });
    }
    for (const p of plan.planchas) usadas.add(p.chapaId);
    out.planchas.push(...plan.planchas);
    out.sinCabida.push(...plan.piezasSinCabida);
  }
  return out;
}

/** Si a un corte le tocó una plancha ajena y la de su OT es igual y quedó libre, usa la suya. */
function conPlanchasPropias(
  reparto: Reparto,
  stock: PlanchaStock[],
  otDePieza: (key: string) => string | undefined,
): Reparto {
  const usadas = new Set(reparto.planchas.map((p) => p.chapaId));
  const planchas = reparto.planchas.map((plancha) => {
    const ots = new Set(plancha.piezas.map((p) => otDePieza(p.key)));
    const esPropia = (p: PlanchaStock) => p.otReservaId != null && ots.has(p.otReservaId);
    const actual = stock.find((p) => p.id === plancha.chapaId);
    if (!actual || esPropia(actual)) return plancha;
    const propia = stock.find(
      (p) =>
        esPropia(p) &&
        !usadas.has(p.id) &&
        p.largoCm === plancha.largoCm &&
        p.anchoCm === plancha.anchoCm &&
        p.esRetazo === plancha.esRetazo,
    );
    if (!propia) return plancha;
    usadas.delete(plancha.chapaId);
    usadas.add(propia.id);
    return {
      ...plancha,
      chapaId: propia.id,
      bulto: propia.bulto,
      loteCodigo: propia.loteCodigo,
      piezas: plancha.piezas.map((p) => ({ ...p, chapaId: propia.id })),
      sobrantes: plancha.sobrantes.map((x) => ({ ...x, chapaId: propia.id })),
    };
  });
  return { ...reparto, planchas };
}

/** Si `a` conviene más que `b`: entra más, usa menos planchas o usa menos planchas enteras. */
function conviene(a: Reparto, b: Reparto): boolean {
  const enteras = (r: Reparto) => r.planchas.filter((p) => !p.esRetazo).length;
  if (a.sinCabida.length !== b.sinCabida.length) return a.sinCabida.length < b.sinCabida.length;
  if (a.planchas.length !== b.planchas.length) return a.planchas.length < b.planchas.length;
  return enteras(a) < enteras(b);
}

/**
 * Arma la propuesta de una piedra: junta las piezas de todas las OTs medidas, sin importar
 * el cliente. Si juntarlas no ahorra nada, deja a cada OT con su plancha reservada.
 * `separadas`: grupos de OTs que se decidió no juntar. Vale mientras no entre una OT nueva
 * ni quede una sola.
 */
export function conciliarPiedra(
  ots: OtConciliacion[],
  stock: PlanchaStock[],
  separadas: string[][] = [],
): GrupoPiedra {
  const primera = ots[0];
  const medidas = ots.filter((o) => o.medidasConfirmadas && o.piezas.length > 0);
  const otIds = new Set(medidas.map((o) => o.otId));
  const usables = stock.filter((p) => !p.otReservaId || otIds.has(p.otReservaId));

  const porKey = new Map<string, PiezaDeCorte>();
  const porOt = medidas.map((ot) => ({
    otId: ot.otId,
    piezas: ot.piezas.map((p) => {
      const key = `${ot.otId}${SEP}${p.key}`;
      porKey.set(key, {
        otId: ot.otId,
        cliente: ot.cliente,
        tituloOt: ot.titulo,
        label: p.label,
        largoCm: p.largoCm,
        anchoCm: p.anchoCm,
      });
      return { ...p, key, itemKey: `${ot.otId}${SEP}${p.itemKey}` };
    }),
  }));
  const piezas = porOt.flatMap((o) => o.piezas);

  const separado = repartoPorSeparado(porOt, usables);
  // De lo que menos cambia a lo que más: solo se pasa a la siguiente opción si ahorra.
  const reservadas = usables.filter((p) => p.otReservaId);
  const reservadasYSobrantes = usables.filter((p) => p.otReservaId || p.esRetazo);
  let elegido = separado;
  for (const planchas of [reservadas, reservadasYSobrantes, usables]) {
    const plan = planificarCorte({ piezas, planchas });
    const junto: Reparto = { planchas: plan.planchas, sinCabida: plan.piezasSinCabida };
    if (conviene(junto, elegido)) {
      elegido = conPlanchasPropias(junto, usables, (key) => porKey.get(key)?.otId);
    }
  }

  // Si de las separadas queda una sola por cortar, se le vuelve a buscar un sobrante.
  const porSeparado =
    elegido !== separado &&
    separadas.some(
      (ids) =>
        medidas.every((o) => ids.includes(o.otId)) && (medidas.length > 1 || ids.length === 1),
    );
  if (porSeparado) elegido = separado;

  return {
    piedraKey: primera?.piedraKey ?? "",
    piedraLabel: primera?.piedraLabel ?? "",
    ots: medidas,
    otsEsperandoMedidas: ots.filter((o) => !o.medidasConfirmadas),
    otsSinPiezas: ots.filter((o) => o.medidasConfirmadas && o.piezas.length === 0),
    cortes: elegido.planchas.map((plancha) => {
      const ps = plancha.piezas.map((p) => ({ key: p.key, ...porKey.get(p.key)! }));
      return {
        plancha,
        piezas: ps,
        otIds: [...new Set(ps.map((p) => p.otId))],
        reservadaPara: usables.find((p) => p.id === plancha.chapaId)?.otReservaId ?? null,
      };
    }),
    piezasSinCabida: elegido.sinCabida.map((p) => porKey.get(p.key)!),
    cortesPorSeparado: separado.planchas.length,
    ahorra: elegido !== separado,
    porSeparado,
    seLiberan:
      elegido === separado
        ? []
        : usables.filter((p) => p.otReservaId && !elegido.planchas.some((x) => x.chapaId === p.id)),
    m2Piezas: piezas.reduce((s, p) => s + m2(p.largoCm, p.anchoCm), 0),
  };
}

/**
 * Lo que hay que guardar al aprobar: los cortes que cambian, las planchas que se liberan y el
 * plan de cada OT. Una OT que sigue sola con su propia plancha queda afuera.
 */
export function armarAprobacion(grupo: GrupoPiedra): {
  cortes: CorteConciliado[];
  liberar: PlanchaStock[];
  planes: Record<string, PlanCorte>;
} {
  const cortesDe = (otId: string) => grupo.cortes.filter((c) => c.otIds.includes(otId));
  const cambia = (otId: string) =>
    cortesDe(otId).some((c) => c.otIds.length > 1 || c.reservadaPara !== otId) ||
    grupo.cortes.some((c) => c.reservadaPara === otId && !c.otIds.includes(otId)) ||
    grupo.seLiberan.some((p) => p.otReservaId === otId);
  const cortes = grupo.cortes.filter((c) => c.otIds.some(cambia));
  const otIds = [...new Set(cortes.flatMap((c) => c.otIds))];
  return {
    cortes,
    liberar: grupo.seLiberan.filter((p) => otIds.includes(p.otReservaId!)),
    planes: Object.fromEntries(
      otIds.map((id) => [
        id,
        planDesdePlanchas(
          cortesDe(id).map((c) => c.plancha),
          grupo.piedraLabel,
        ),
      ]),
    ),
  };
}

/**
 * Agrupa las OTs por piedra y concilia cada grupo. Ordena por piedra.
 * Las planchas de `usadas` no se ofrecen, y se agregan ahí las que va usando.
 */
export function conciliarSemana(
  ots: OtConciliacion[],
  stock: PlanchaStock[],
  usadas: Set<string> = new Set(),
  separadas: string[][] = [],
): GrupoPiedra[] {
  const grupos = new Map<string, OtConciliacion[]>();
  for (const ot of ots) {
    const arr = grupos.get(ot.piedraKey) ?? [];
    arr.push(ot);
    grupos.set(ot.piedraKey, arr);
  }
  return [...grupos.entries()]
    .sort((a, b) => a[1][0]!.piedraLabel.localeCompare(b[1][0]!.piedraLabel, "es"))
    .map(([key, lista]) => {
      const grupo = conciliarPiedra(
        lista,
        stock.filter((p) => p.piedraKey === key && !usadas.has(p.id)),
        separadas,
      );
      for (const c of grupo.cortes) usadas.add(c.plancha.chapaId);
      return grupo;
    });
}
