import type { Database, LiquidacionConceptoTipo } from "@/types/database";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { listEmpleados, type EmpleadoRow } from "@/lib/empleados-api";
import {
  metodoPorTipoCuenta,
  registrarMovimientoManual,
  type CuentaFinancieraRow,
} from "@/lib/finanzas-api";
import {
  adelantoVaEnMes,
  calcularTotalesLiquidacion,
  formatFechaIso,
  hoyIso,
  parseMonto,
  periodoActual,
  round2,
  saldoLiquidacion,
} from "@/lib/sueldos-calculos";

export type AdelantoRow = Database["public"]["Tables"]["adelantos_empleado"]["Row"];
export type LiquidacionRow = Database["public"]["Tables"]["liquidaciones"]["Row"];
export type LiquidacionConceptoRow = Database["public"]["Tables"]["liquidacion_conceptos"]["Row"];
export type LiquidacionPagoRow = Database["public"]["Tables"]["liquidacion_pagos"]["Row"];

type EmpleadoMini = Pick<EmpleadoRow, "id" | "nombre" | "apellido" | "puesto" | "activo" | "sueldo_base">;

export type AdelantoConEmpleado = AdelantoRow & {
  empleados: Pick<EmpleadoRow, "nombre" | "apellido" | "puesto" | "activo"> | null;
};

export type LiquidacionConDetalle = LiquidacionRow & {
  empleados: Pick<EmpleadoRow, "nombre" | "apellido" | "puesto" | "activo"> | null;
  liquidacion_conceptos: LiquidacionConceptoRow[];
  liquidacion_pagos: LiquidacionPagoRow[];
};

export type AdelantoInput = {
  empleado_id: string;
  monto: number;
  fecha: string;
  metodo: AdelantoRow["metodo"];
  notas?: string;
  created_by?: string | null;
  /** Caja/cuenta de la que sale la plata (se carga en Finanzas). */
  cuenta_id: string;
  /** Mes del sueldo del que se descuenta (opcional; vacío = automático). */
  descontar_mes?: number | null;
  descontar_anio?: number | null;
};

export type ConceptoInput = {
  tipo: LiquidacionConceptoTipo;
  descripcion: string;
  monto: number;
  referencia_id?: string | null;
};

export type PagoInput = {
  fecha: string;
  monto: number;
};

export type LiquidacionInput = {
  empleado_id: string;
  periodo_mes: number;
  periodo_anio: number;
  conceptos: ConceptoInput[];
  pagos: PagoInput[];
  notas?: string;
  created_by?: string | null;
};

function blankToNull(v: string | undefined): string | null {
  const t = v?.trim() ?? "";
  return t ? t : null;
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function coerceAdelanto(row: AdelantoRow): AdelantoRow {
  return { ...row, monto: num(row.monto) };
}

function coerceConcepto(row: LiquidacionConceptoRow): LiquidacionConceptoRow {
  return { ...row, monto: num(row.monto) };
}

function coercePago(row: LiquidacionPagoRow): LiquidacionPagoRow {
  return { ...row, monto: num(row.monto) };
}

function coerceLiquidacion(row: LiquidacionRow): LiquidacionRow {
  return {
    ...row,
    total_bruto: num(row.total_bruto),
    total_descuentos: num(row.total_descuentos),
    total_neto: num(row.total_neto),
    pago_efectivo_15: num(row.pago_efectivo_15),
    pago_banco_30: num(row.pago_banco_30),
    pago_efectivo_30: num(row.pago_efectivo_30),
  };
}

function coerceLiquidacionDetalle(row: LiquidacionConDetalle): LiquidacionConDetalle {
  return {
    ...coerceLiquidacion(row),
    empleados: row.empleados,
    liquidacion_conceptos: (row.liquidacion_conceptos ?? []).map(coerceConcepto),
    liquidacion_pagos: (row.liquidacion_pagos ?? [])
      .map(coercePago)
      .sort((a, b) => a.fecha.localeCompare(b.fecha)),
  };
}

async function resolveUsuariosCreatedBy(userId: string | null | undefined): Promise<string | null> {
  if (!userId) return null;
  const { data, error } = await supabase.from("usuarios").select("id").eq("id", userId).maybeSingle();
  if (error || !data?.id) return null;
  return data.id;
}

function uniqueViolation(err: { code?: string; message?: string } | null): boolean {
  return err?.code === "23505" || (err?.message ?? "").toLowerCase().includes("duplicate");
}

export async function listAdelantos(opts?: {
  empleadoId?: string;
  pendientes?: boolean;
}): Promise<{ data: AdelantoConEmpleado[]; error: Error | null }> {
  if (!isSupabaseConfigured) {
    return { data: [], error: new Error("Supabase no está configurado") };
  }

  let q = supabase
    .from("adelantos_empleado")
    .select("*, empleados(nombre, apellido, puesto, activo)")
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false });
  if (opts?.empleadoId) q = q.eq("empleado_id", opts.empleadoId);
  if (opts?.pendientes) q = q.is("liquidacion_id", null);

  const { data, error } = await q;
  if (error) return { data: [], error: new Error(error.message) };

  const rows = ((data ?? []) as AdelantoConEmpleado[]).map((r) => ({
    ...coerceAdelanto(r),
    empleados: r.empleados,
  }));
  return { data: rows, error: null };
}

/**
 * Columnas del mes de descuento. En automático no se mandan (así la carga sigue andando
 * aunque la base todavía no tenga esas columnas), salvo que haya que borrar un mes que ya tenía.
 */
function periodoDescuento(
  input: Pick<AdelantoInput, "descontar_mes" | "descontar_anio">,
  teniaMes = false,
): { descontar_mes?: number | null; descontar_anio?: number | null } {
  if (input.descontar_mes && input.descontar_anio) {
    return { descontar_mes: input.descontar_mes, descontar_anio: input.descontar_anio };
  }
  return teniaMes ? { descontar_mes: null, descontar_anio: null } : {};
}

export async function createAdelanto(
  input: AdelantoInput,
): Promise<{ data: AdelantoConEmpleado | null; error: Error | null }> {
  if (!isSupabaseConfigured) {
    return { data: null, error: new Error("Supabase no está configurado") };
  }
  if (!input.empleado_id) return { data: null, error: new Error("Elegí un empleado") };
  const monto = Number(input.monto);
  if (!Number.isFinite(monto) || monto <= 0) {
    return { data: null, error: new Error("El monto tiene que ser mayor a 0") };
  }
  if (!input.fecha) return { data: null, error: new Error("La fecha es obligatoria") };
  if (input.metodo !== "efectivo" && input.metodo !== "transferencia") {
    return { data: null, error: new Error("El método no es válido") };
  }

  const createdBy = await resolveUsuariosCreatedBy(input.created_by);
  const { data, error } = await supabase
    .from("adelantos_empleado")
    .insert({
      empleado_id: input.empleado_id,
      monto,
      fecha: input.fecha,
      metodo: input.metodo,
      notas: blankToNull(input.notas),
      created_by: createdBy,
      ...periodoDescuento(input),
    })
    .select("*, empleados(nombre, apellido, puesto, activo)")
    .single();

  if (error) return { data: null, error: new Error(error.message) };
  const row = data as AdelantoConEmpleado;

  if (!input.cuenta_id) {
    await supabase.from("adelantos_empleado").delete().eq("id", row.id);
    return { data: null, error: new Error("Elegí de qué caja sale el adelanto") };
  }
  const mov = await registrarMovimientoManual({
    tipo: "egreso",
    monto,
    moneda: "ars",
    fecha: input.fecha,
    metodo: input.metodo,
    concepto: "sueldos",
    descripcion: descripcionAdelanto(row.empleados),
    cuenta_id: input.cuenta_id,
    referencia_tipo: "adelanto",
    referencia_id: row.id,
    created_by: createdBy,
  });
  if (mov.error) {
    // Sin movimiento en Finanzas no queda el adelanto: se deshace para no descuadrar la caja.
    await supabase.from("adelantos_empleado").delete().eq("id", row.id);
    return { data: null, error: new Error(`No se pudo cargar en Finanzas: ${mov.error.message}`) };
  }
  return { data: { ...coerceAdelanto(row), empleados: row.empleados }, error: null };
}

function descripcionAdelanto(emp: AdelantoConEmpleado["empleados"]): string {
  return emp ? `Adelanto · ${emp.apellido}, ${emp.nombre}` : "Adelanto de sueldo";
}

/** Caja de la que salió un adelanto (null si se cargó antes de que fuera a Finanzas). */
export async function getCuentaDeAdelanto(adelantoId: string): Promise<string | null> {
  const { data } = await supabase
    .from("movimientos_caja")
    .select("cuenta_id")
    .eq("referencia_tipo", "adelanto")
    .eq("referencia_id", adelantoId)
    .maybeSingle();
  return data?.cuenta_id ?? null;
}

export async function updateAdelanto(
  id: string,
  input: AdelantoInput,
): Promise<{ data: AdelantoConEmpleado | null; error: Error | null }> {
  if (!isSupabaseConfigured) {
    return { data: null, error: new Error("Supabase no está configurado") };
  }

  const { data: actual, error: loadErr } = await supabase
    .from("adelantos_empleado")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (loadErr) return { data: null, error: new Error(loadErr.message) };
  if (!actual) return { data: null, error: new Error("Adelanto no encontrado") };
  if (actual.liquidacion_id) {
    return { data: null, error: new Error("Este adelanto ya está en una liquidación; no se puede editar") };
  }

  const monto = Number(input.monto);
  if (!Number.isFinite(monto) || monto <= 0) {
    return { data: null, error: new Error("El monto tiene que ser mayor a 0") };
  }
  if (!input.empleado_id) return { data: null, error: new Error("Elegí un empleado") };
  if (!input.fecha) return { data: null, error: new Error("La fecha es obligatoria") };

  const { data, error } = await supabase
    .from("adelantos_empleado")
    .update({
      empleado_id: input.empleado_id,
      monto,
      fecha: input.fecha,
      metodo: input.metodo,
      notas: blankToNull(input.notas),
      ...periodoDescuento(input, Boolean((actual as AdelantoRow).descontar_mes)),
    })
    .eq("id", id)
    .select("*, empleados(nombre, apellido, puesto, activo)")
    .single();

  if (error) return { data: null, error: new Error(error.message) };
  const row = data as AdelantoConEmpleado;

  // Si el adelanto ya estaba en Finanzas, se actualiza su movimiento. Los viejos (cargados
  // antes de esto) no se agregan solos, para no duplicar lo que se haya cargado a mano.
  const movUpd: Database["public"]["Tables"]["movimientos_caja"]["Update"] = {
    monto,
    fecha: input.fecha,
    metodo: input.metodo,
    descripcion: descripcionAdelanto(row.empleados),
  };
  if (input.cuenta_id) movUpd.cuenta_id = input.cuenta_id;
  const { error: movErr } = await supabase
    .from("movimientos_caja")
    .update(movUpd)
    .eq("referencia_tipo", "adelanto")
    .eq("referencia_id", id);
  if (movErr) return { data: null, error: new Error(`Se guardó el adelanto, pero no Finanzas: ${movErr.message}`) };

  return { data: { ...coerceAdelanto(row), empleados: row.empleados }, error: null };
}

export async function deleteAdelanto(id: string): Promise<{ error: Error | null }> {
  if (!isSupabaseConfigured) {
    return { error: new Error("Supabase no está configurado") };
  }
  const { data: actual, error: loadErr } = await supabase
    .from("adelantos_empleado")
    .select("id, liquidacion_id")
    .eq("id", id)
    .maybeSingle();
  if (loadErr) return { error: new Error(loadErr.message) };
  if (!actual) return { error: new Error("Adelanto no encontrado") };
  if (actual.liquidacion_id) {
    return { error: new Error("Este adelanto ya está en una liquidación; no se puede borrar") };
  }
  const movErr = await borrarMovimientoDe("adelanto", [id]);
  if (movErr) return { error: movErr };
  const { error } = await supabase.from("adelantos_empleado").delete().eq("id", id);
  return { error: error ? new Error(error.message) : null };
}

export async function listLiquidaciones(opts: {
  mes: number;
  anio: number;
}): Promise<{ data: LiquidacionConDetalle[]; error: Error | null }> {
  if (!isSupabaseConfigured) {
    return { data: [], error: new Error("Supabase no está configurado") };
  }
  const { data, error } = await supabase
    .from("liquidaciones")
    .select("*, empleados(nombre, apellido, puesto, activo), liquidacion_conceptos(*), liquidacion_pagos(*)")
    .eq("periodo_mes", opts.mes)
    .eq("periodo_anio", opts.anio)
    .order("created_at", { ascending: false });
  if (error) return { data: [], error: new Error(error.message) };
  return {
    data: ((data ?? []) as LiquidacionConDetalle[]).map(coerceLiquidacionDetalle),
    error: null,
  };
}

export async function getLiquidacion(
  id: string,
): Promise<{ data: LiquidacionConDetalle | null; error: Error | null }> {
  if (!isSupabaseConfigured) {
    return { data: null, error: new Error("Supabase no está configurado") };
  }
  const { data, error } = await supabase
    .from("liquidaciones")
    .select("*, empleados(nombre, apellido, puesto, activo), liquidacion_conceptos(*), liquidacion_pagos(*)")
    .eq("id", id)
    .maybeSingle();
  if (error) return { data: null, error: new Error(error.message) };
  if (!data) return { data: null, error: null };
  return { data: coerceLiquidacionDetalle(data as LiquidacionConDetalle), error: null };
}

function validarConceptos(conceptos: ConceptoInput[]): { ok: ConceptoInput[] } | { error: string } {
  const ok: ConceptoInput[] = [];
  for (const c of conceptos) {
    const descripcion = c.descripcion.trim();
    const monto = parseMonto(c.monto);
    if (!descripcion) return { error: "Cada concepto necesita una descripción" };
    if (!Number.isFinite(monto) || monto <= 0) {
      return { error: "Cada concepto necesita un monto mayor a 0" };
    }
    ok.push({
      tipo: c.tipo,
      descripcion,
      monto,
      referencia_id: c.referencia_id ?? null,
    });
  }
  if (ok.length === 0) return { error: "Agregá al menos un concepto" };
  return { ok };
}

async function syncConceptos(liquidacionId: string, conceptos: ConceptoInput[]): Promise<Error | null> {
  const { error: delErr } = await supabase
    .from("liquidacion_conceptos")
    .delete()
    .eq("liquidacion_id", liquidacionId);
  if (delErr) return new Error(delErr.message);

  if (conceptos.length === 0) return null;
  const { error } = await supabase.from("liquidacion_conceptos").insert(
    conceptos.map((c) => ({
      liquidacion_id: liquidacionId,
      tipo: c.tipo,
      descripcion: c.descripcion,
      monto: c.monto,
      referencia_id: c.referencia_id ?? null,
    })),
  );
  return error ? new Error(error.message) : null;
}

async function syncPagos(liquidacionId: string, pagos: PagoInput[]): Promise<Error | null> {
  const { error: delErr } = await supabase
    .from("liquidacion_pagos")
    .delete()
    .eq("liquidacion_id", liquidacionId);
  if (delErr) return new Error(delErr.message);
  if (pagos.length === 0) return null;
  const { error } = await supabase.from("liquidacion_pagos").insert(
    pagos.map((p) => ({ liquidacion_id: liquidacionId, fecha: p.fecha, monto: p.monto })),
  );
  return error ? new Error(error.message) : null;
}

async function syncAdelantosVinculados(
  liquidacionId: string,
  conceptos: ConceptoInput[],
): Promise<Error | null> {
  const ids = [
    ...new Set(
      conceptos
        .filter((c) => c.tipo === "adelanto" && c.referencia_id)
        .map((c) => c.referencia_id as string),
    ),
  ];

  const { error: clearErr } = await supabase
    .from("adelantos_empleado")
    .update({ liquidacion_id: null })
    .eq("liquidacion_id", liquidacionId);
  if (clearErr) return new Error(clearErr.message);

  if (ids.length === 0) return null;
  const { error } = await supabase
    .from("adelantos_empleado")
    .update({ liquidacion_id: liquidacionId })
    .in("id", ids)
    .is("liquidacion_id", null);
  if (error) return new Error(error.message);
  return null;
}

async function fetchDetalle(id: string): Promise<{ data: LiquidacionConDetalle | null; error: Error | null }> {
  return getLiquidacion(id);
}

/** Crea el sueldo de un mes. Los ya creados no se reescriben: los adelantos se suman con agregarAdelantosALiquidacion. */
export async function saveLiquidacion(
  input: LiquidacionInput,
): Promise<{ data: LiquidacionConDetalle | null; error: Error | null }> {
  if (!isSupabaseConfigured) {
    return { data: null, error: new Error("Supabase no está configurado") };
  }
  if (!input.empleado_id) return { data: null, error: new Error("Elegí un empleado") };
  if (input.periodo_mes < 1 || input.periodo_mes > 12) {
    return { data: null, error: new Error("El mes no es válido") };
  }
  if (input.periodo_anio < 2000 || input.periodo_anio > 2100) {
    return { data: null, error: new Error("El año no es válido") };
  }
  const parsed = validarConceptos(input.conceptos);
  if ("error" in parsed) return { data: null, error: new Error(parsed.error) };

  const totales = calcularTotalesLiquidacion(parsed.ok);
  const pagosOk: PagoInput[] = [];
  for (const p of input.pagos) {
    const monto = parseMonto(p.monto);
    if (!p.fecha) return { data: null, error: new Error("Cada pago necesita una fecha") };
    if (!Number.isFinite(monto) || monto <= 0) {
      return { data: null, error: new Error("Cada pago necesita un monto mayor a 0") };
    }
    pagosOk.push({ fecha: p.fecha, monto });
  }

  const createdBy = await resolveUsuariosCreatedBy(input.created_by);
  const { data: inserted, error: insErr } = await supabase
    .from("liquidaciones")
    .insert({
      empleado_id: input.empleado_id,
      periodo_mes: input.periodo_mes,
      periodo_anio: input.periodo_anio,
      estado: "borrador",
      ...totales,
      notas: blankToNull(input.notas),
      created_by: createdBy,
    })
    .select("id")
    .single();

  if (insErr || !inserted) {
    if (uniqueViolation(insErr)) {
      return { data: null, error: new Error("Ya hay una liquidación de ese empleado para ese mes") };
    }
    return { data: null, error: new Error(insErr?.message ?? "No se pudo crear la liquidación") };
  }

  const cErr = await syncConceptos(inserted.id, parsed.ok);
  if (cErr) {
    await supabase.from("liquidacion_conceptos").delete().eq("liquidacion_id", inserted.id);
    await supabase.from("liquidaciones").delete().eq("id", inserted.id);
    return { data: null, error: cErr };
  }
  const aErr = await syncAdelantosVinculados(inserted.id, parsed.ok);
  if (aErr) return { data: null, error: aErr };
  const pErr = await syncPagos(inserted.id, pagosOk);
  if (pErr) return { data: null, error: pErr };
  return fetchDetalle(inserted.id);
}

export async function cerrarLiquidacion(
  id: string,
): Promise<{ data: LiquidacionConDetalle | null; error: Error | null }> {
  const actual = await getLiquidacion(id);
  if (actual.error) return actual;
  if (!actual.data) return { data: null, error: new Error("Liquidación no encontrada") };
  if (actual.data.estado === "cerrada") return actual;

  const totales = calcularTotalesLiquidacion(actual.data.liquidacion_conceptos);
  const { error } = await supabase
    .from("liquidaciones")
    .update({
      estado: "cerrada",
      fecha_cierre: hoyIso(),
      ...totales,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return { data: null, error: new Error(error.message) };
  return fetchDetalle(id);
}

/** Caja/cuenta de la que sale la plata, para cargar el gasto en Finanzas. */
export type CajaSalida = {
  cuenta_id: string;
  tipo_cuenta: CuentaFinancieraRow["tipo"];
};

/** Saca de Finanzas el movimiento que generó un pago de sueldo o un adelanto. */
async function borrarMovimientoDe(referenciaTipo: string, referenciaIds: string[]): Promise<Error | null> {
  if (referenciaIds.length === 0) return null;
  const { error } = await supabase
    .from("movimientos_caja")
    .delete()
    .eq("referencia_tipo", referenciaTipo)
    .in("referencia_id", referenciaIds);
  return error ? new Error(error.message) : null;
}

/** Registra un pago (se guarda en el acto) y lo carga en Finanzas como gasto de sueldos. */
export async function registrarPagoLiquidacion(
  liquidacionId: string,
  pago: PagoInput,
  caja: CajaSalida & { descripcion: string; created_by?: string | null },
): Promise<{ data: LiquidacionConDetalle | null; error: Error | null }> {
  if (!isSupabaseConfigured) {
    return { data: null, error: new Error("Supabase no está configurado") };
  }
  const monto = parseMonto(pago.monto);
  if (!pago.fecha) return { data: null, error: new Error("Indicá la fecha del pago") };
  if (!Number.isFinite(monto) || monto <= 0) {
    return { data: null, error: new Error("El monto del pago tiene que ser mayor a 0") };
  }
  if (!caja.cuenta_id) return { data: null, error: new Error("Elegí de qué caja sale el pago") };

  const { data: nuevo, error } = await supabase
    .from("liquidacion_pagos")
    .insert({ liquidacion_id: liquidacionId, fecha: pago.fecha, monto })
    .select("id")
    .single();
  if (error || !nuevo) return { data: null, error: new Error(error?.message ?? "No se pudo registrar el pago") };

  const mov = await registrarMovimientoManual({
    tipo: "egreso",
    monto,
    moneda: "ars",
    fecha: pago.fecha,
    metodo: metodoPorTipoCuenta(caja.tipo_cuenta),
    concepto: "sueldos",
    descripcion: caja.descripcion,
    cuenta_id: caja.cuenta_id,
    referencia_tipo: "sueldo_pago",
    referencia_id: nuevo.id,
    created_by: await resolveUsuariosCreatedBy(caja.created_by),
  });
  if (mov.error) {
    // Sin movimiento en Finanzas no queda el pago: se deshace para no descuadrar la caja.
    await supabase.from("liquidacion_pagos").delete().eq("id", nuevo.id);
    return { data: null, error: new Error(`No se pudo cargar en Finanzas: ${mov.error.message}`) };
  }
  return fetchDetalle(liquidacionId);
}

export async function quitarPagoLiquidacion(
  liquidacionId: string,
  pagoId: string,
): Promise<{ data: LiquidacionConDetalle | null; error: Error | null }> {
  if (!isSupabaseConfigured) {
    return { data: null, error: new Error("Supabase no está configurado") };
  }
  const movErr = await borrarMovimientoDe("sueldo_pago", [pagoId]);
  if (movErr) return { data: null, error: movErr };
  const { error } = await supabase
    .from("liquidacion_pagos")
    .delete()
    .eq("id", pagoId)
    .eq("liquidacion_id", liquidacionId);
  if (error) return { data: null, error: new Error(error.message) };
  return fetchDetalle(liquidacionId);
}

export async function reabrirLiquidacion(
  id: string,
): Promise<{ data: LiquidacionConDetalle | null; error: Error | null }> {
  const { error } = await supabase
    .from("liquidaciones")
    .update({
      estado: "borrador",
      fecha_cierre: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return { data: null, error: new Error(error.message) };
  return fetchDetalle(id);
}

export async function deleteLiquidacion(id: string): Promise<{ error: Error | null }> {
  if (!isSupabaseConfigured) {
    return { error: new Error("Supabase no está configurado") };
  }
  const { error: unlinkErr } = await supabase
    .from("adelantos_empleado")
    .update({ liquidacion_id: null })
    .eq("liquidacion_id", id);
  if (unlinkErr) return { error: new Error(unlinkErr.message) };

  const { data: pagos, error: pagosLoadErr } = await supabase
    .from("liquidacion_pagos")
    .select("id")
    .eq("liquidacion_id", id);
  if (pagosLoadErr) return { error: new Error(pagosLoadErr.message) };
  const movErr = await borrarMovimientoDe("sueldo_pago", (pagos ?? []).map((p) => p.id));
  if (movErr) return { error: movErr };

  const { error: pagosErr } = await supabase
    .from("liquidacion_pagos")
    .delete()
    .eq("liquidacion_id", id);
  if (pagosErr) return { error: new Error(pagosErr.message) };

  const { error: concErr } = await supabase
    .from("liquidacion_conceptos")
    .delete()
    .eq("liquidacion_id", id);
  if (concErr) return { error: new Error(concErr.message) };

  const { error } = await supabase.from("liquidaciones").delete().eq("id", id);
  return { error: error ? new Error(error.message) : null };
}

export function conceptosDesdeEmpleadoYAdelantos(
  empleado: Pick<EmpleadoMini, "sueldo_base">,
  adelantos: AdelantoRow[],
): ConceptoInput[] {
  const conceptos: ConceptoInput[] = [];
  const base = num(empleado.sueldo_base);
  if (base > 0) {
    conceptos.push({
      tipo: "sueldo_base",
      descripcion: "Sueldo base",
      monto: base,
    });
  }
  for (const a of adelantos) {
    conceptos.push({
      tipo: "adelanto",
      descripcion: `Adelanto ${formatFechaIso(a.fecha)}`,
      monto: num(a.monto),
      referencia_id: a.id,
    });
  }
  return conceptos;
}

/**
 * Parte un adelanto pendiente en dos: `parte` queda en el original (para descontar este mes)
 * y el resto pasa a un adelanto nuevo, pendiente para el mes siguiente.
 * Devuelve el original ya achicado, o null si otra compu lo tomó antes.
 */
async function partirAdelanto(
  a: AdelantoRow,
  parte: number,
): Promise<{ data: AdelantoRow | null; error: Error | null }> {
  const total = num(a.monto);
  const resto = round2(total - parte);
  const notaResto = `Resto del adelanto del ${formatFechaIso(a.fecha)}`;

  // 1) Crear primero el resto, así nunca se pierde plata si algo falla después.
  const { data: nuevo, error: insErr } = await supabase
    .from("adelantos_empleado")
    .insert({
      empleado_id: a.empleado_id,
      monto: resto,
      fecha: a.fecha,
      metodo: a.metodo,
      notas: a.notas ? `${notaResto} · ${a.notas}` : notaResto,
      created_by: a.created_by,
      // Sin mes elegido: el resto va al próximo sueldo que se arme.
    })
    .select("id")
    .single();
  if (insErr || !nuevo) {
    return { data: null, error: new Error(insErr?.message ?? "No se pudo partir el adelanto") };
  }

  // 2) Achicar el original, solo si sigue igual y pendiente.
  const { data: achicado, error: updErr } = await supabase
    .from("adelantos_empleado")
    .update({ monto: round2(parte) })
    .eq("id", a.id)
    .eq("monto", total)
    .is("liquidacion_id", null)
    .select("*")
    .maybeSingle();
  if (updErr || !achicado) {
    await supabase.from("adelantos_empleado").delete().eq("id", nuevo.id);
    return { data: null, error: updErr ? new Error(updErr.message) : null };
  }
  return { data: coerceAdelanto(achicado as AdelantoRow), error: null };
}

/**
 * Suma adelantos pendientes a un sueldo ya creado. Solo agrega filas: nunca borra
 * conceptos ni pagos existentes, así un corte a mitad de camino no pierde nada.
 */
async function agregarAdelantosALiquidacion(
  liq: LiquidacionConDetalle,
  adelantos: AdelantoRow[],
): Promise<{ agregados: number; error: Error | null }> {
  const ids = adelantos.map((a) => a.id);
  // 1) Reservar los adelantos que sigan pendientes (si otra compu ya los tomó, quedan afuera).
  const { data: tomados, error: linkErr } = await supabase
    .from("adelantos_empleado")
    .update({ liquidacion_id: liq.id })
    .in("id", ids)
    .is("liquidacion_id", null)
    .select("id");
  if (linkErr) return { agregados: 0, error: new Error(linkErr.message) };
  const tomadosIds = new Set((tomados ?? []).map((t) => t.id));
  const aSumar = adelantos.filter((a) => tomadosIds.has(a.id));
  if (aSumar.length === 0) return { agregados: 0, error: null };

  // 2) Agregar un concepto por adelanto.
  const nuevos: ConceptoInput[] = aSumar.map((a) => ({
    tipo: "adelanto",
    descripcion: `Adelanto ${formatFechaIso(a.fecha)}`,
    monto: num(a.monto),
    referencia_id: a.id,
  }));
  const { error: insErr } = await supabase.from("liquidacion_conceptos").insert(
    nuevos.map((c) => ({
      liquidacion_id: liq.id,
      tipo: c.tipo,
      descripcion: c.descripcion,
      monto: c.monto,
      referencia_id: c.referencia_id ?? null,
    })),
  );
  if (insErr) {
    // Devolver los adelantos a pendientes para que se sumen la próxima vez.
    await supabase
      .from("adelantos_empleado")
      .update({ liquidacion_id: null })
      .in("id", [...tomadosIds])
      .eq("liquidacion_id", liq.id);
    return { agregados: 0, error: new Error(insErr.message) };
  }

  // 3) Recalcular totales con todos los conceptos que quedaron en la base.
  const { data: todos, error: selErr } = await supabase
    .from("liquidacion_conceptos")
    .select("tipo, monto")
    .eq("liquidacion_id", liq.id);
  if (selErr) return { agregados: aSumar.length, error: new Error(selErr.message) };
  const totales = calcularTotalesLiquidacion(
    (todos ?? []).map((c) => ({ tipo: c.tipo, monto: num(c.monto) })),
  );
  const { error: updErr } = await supabase
    .from("liquidaciones")
    .update({ ...totales, updated_at: new Date().toISOString() })
    .eq("id", liq.id);
  if (updErr) return { agregados: aSumar.length, error: new Error(updErr.message) };
  return { agregados: aSumar.length, error: null };
}

/**
 * Deja al día los sueldos de un mes, sin intervención del usuario:
 * - crea el sueldo de cada empleado activo que todavía no tiene (sueldo base + adelantos pendientes);
 * - suma a los sueldos ya creados los adelantos que quedaron pendientes después.
 */
type ResultadoSync = {
  creadas: number;
  actualizadas: number;
  error: Error | null;
  /** Sueldos del mes tal como quedaron, solo si no hubo cambios (evita volver a pedirlos). */
  liquidaciones?: LiquidacionConDetalle[];
};
const syncEnCurso = new Map<string, Promise<ResultadoSync>>();

export function sincronizarSueldosDelMes(opts: {
  mes: number;
  anio: number;
  created_by?: string | null;
}): Promise<ResultadoSync> {
  // Evita corridas simultáneas del mismo mes (duplicarían conceptos).
  const key = `${opts.anio}-${opts.mes}`;
  const previa = syncEnCurso.get(key);
  if (previa) return previa;
  const p = sincronizar(opts).finally(() => syncEnCurso.delete(key));
  syncEnCurso.set(key, p);
  return p;
}

async function sincronizar(opts: {
  mes: number;
  anio: number;
  created_by?: string | null;
}): Promise<ResultadoSync> {
  const fail = (error: Error) => ({ creadas: 0, actualizadas: 0, error });
  // Las tres lecturas no dependen entre sí: van juntas.
  const [empleadosRes, existentes, adelantosRes] = await Promise.all([
    listEmpleados(),
    listLiquidaciones({ mes: opts.mes, anio: opts.anio }),
    listAdelantos({ pendientes: true }),
  ]);
  if (empleadosRes.error) return fail(empleadosRes.error);
  if (existentes.error) return fail(existentes.error);
  if (adelantosRes.error) return fail(adelantosRes.error);
  const activos = empleadosRes.data.filter((e) => e.activo);
  const porEmpleado = new Map(existentes.data.map((l) => [l.empleado_id, l]));

  let creadas = 0;
  let actualizadas = 0;

  // Adelantos nuevos para sueldos ya creados (sin tocar pagos ni conceptos existentes)
  for (const liq of existentes.data) {
    // Se descuenta del mes hasta cubrir lo que falta pagar. Si un adelanto es mayor,
    // se parte: una parte va a este mes y el resto queda pendiente para el siguiente.
    let resta = saldoLiquidacion(liq.total_neto, liq.liquidacion_pagos);
    const nuevos: AdelantoRow[] = [];
    const candidatos = adelantosRes.data
      .filter((a) => a.empleado_id === liq.empleado_id && adelantoVaEnMes(a, opts.mes, opts.anio))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    for (const a of candidatos) {
      if (resta <= 0) break;
      const monto = num(a.monto);
      if (monto <= resta) {
        nuevos.push(a);
        resta = round2(resta - monto);
        continue;
      }
      const partido = await partirAdelanto(a, resta);
      if (partido.error) return fail(partido.error);
      if (partido.data) nuevos.push(partido.data);
      resta = 0;
    }
    if (nuevos.length === 0) continue;
    const res = await agregarAdelantosALiquidacion(liq, nuevos);
    if (res.error) return fail(res.error);
    if (res.agregados > 0) actualizadas += 1;
  }

  // Sueldos que faltan
  for (const emp of activos) {
    if (porEmpleado.has(emp.id)) continue;
    const adelantos = adelantosRes.data.filter(
      (a) => a.empleado_id === emp.id && adelantoVaEnMes(a, opts.mes, opts.anio),
    );
    const conceptos = conceptosDesdeEmpleadoYAdelantos(emp, adelantos).filter((c) => c.monto > 0);
    if (conceptos.length === 0) continue;
    const saved = await saveLiquidacion({
      empleado_id: emp.id,
      periodo_mes: opts.mes,
      periodo_anio: opts.anio,
      conceptos,
      pagos: [],
      created_by: opts.created_by,
    });
    // Si otra carga simultánea ya lo creó, no es un error.
    if (saved.error && !saved.error.message.includes("Ya hay una liquidación")) {
      return { creadas, actualizadas, error: saved.error };
    }
    if (!saved.error) creadas += 1;
  }
  // Si no se tocó nada, lo que se leyó sigue vigente: así quien llama no lo vuelve a pedir.
  if (creadas === 0 && actualizadas === 0) {
    return { creadas, actualizadas, error: null, liquidaciones: existentes.data };
  }
  return { creadas, actualizadas, error: null };
}

export type ResultadoSueldoBase = "actualizado" | "tiene_pagos" | "sin_sueldo" | "sin_cambio";

/**
 * Al cambiar el sueldo base de un empleado: si el sueldo del mes en curso todavía no tiene
 * pagos, se actualiza con el nuevo monto; si ya tiene, el cambio rige desde el mes siguiente.
 */
export async function aplicarSueldoBaseAlMes(
  empleadoId: string,
  nuevoBase: number,
): Promise<{ resultado: ResultadoSueldoBase; error: Error | null }> {
  if (!isSupabaseConfigured) return { resultado: "sin_sueldo", error: null };
  const { mes, anio } = periodoActual();
  const { data: liq, error } = await supabase
    .from("liquidaciones")
    .select("id, liquidacion_conceptos(id, tipo, monto), liquidacion_pagos(id)")
    .eq("empleado_id", empleadoId)
    .eq("periodo_mes", mes)
    .eq("periodo_anio", anio)
    .maybeSingle();
  if (error) return { resultado: "sin_sueldo", error: new Error(error.message) };
  if (!liq) return { resultado: "sin_sueldo", error: null };
  if ((liq.liquidacion_pagos ?? []).length > 0) return { resultado: "tiene_pagos", error: null };

  const base = round2(Math.max(0, num(nuevoBase)));
  const bases = (liq.liquidacion_conceptos ?? []).filter((c) => c.tipo === "sueldo_base");
  const actual = round2(bases.reduce((s, c) => s + num(c.monto), 0));
  if (actual === base) return { resultado: "sin_cambio", error: null };

  const fallo = (e: { message: string }) => ({ resultado: "sin_sueldo" as const, error: new Error(e.message) });
  const [primero, ...sobrantes] = bases;
  if (primero && base > 0) {
    const r = await supabase.from("liquidacion_conceptos").update({ monto: base }).eq("id", primero.id);
    if (r.error) return fallo(r.error);
  }
  const aBorrar = (base > 0 ? sobrantes : bases).map((c) => c.id);
  if (aBorrar.length > 0) {
    const r = await supabase.from("liquidacion_conceptos").delete().in("id", aBorrar);
    if (r.error) return fallo(r.error);
  }
  if (!primero && base > 0) {
    const r = await supabase.from("liquidacion_conceptos").insert({
      liquidacion_id: liq.id,
      tipo: "sueldo_base",
      descripcion: "Sueldo base",
      monto: base,
      referencia_id: null,
    });
    if (r.error) return fallo(r.error);
  }

  const { data: todos, error: selErr } = await supabase
    .from("liquidacion_conceptos")
    .select("tipo, monto")
    .eq("liquidacion_id", liq.id);
  if (selErr) return fallo(selErr);
  const totales = calcularTotalesLiquidacion(
    (todos ?? []).map((c) => ({ tipo: c.tipo, monto: num(c.monto) })),
  );
  const { error: updErr } = await supabase
    .from("liquidaciones")
    .update({ ...totales, updated_at: new Date().toISOString() })
    .eq("id", liq.id);
  if (updErr) return fallo(updErr);
  return { resultado: "actualizado", error: null };
}

export type LiquidacionConPagos =LiquidacionRow & { liquidacion_pagos: LiquidacionPagoRow[] };

export async function listLiquidacionesEmpleado(
  empleadoId: string,
): Promise<{ data: LiquidacionConPagos[]; error: Error | null }> {
  if (!isSupabaseConfigured) {
    return { data: [], error: new Error("Supabase no está configurado") };
  }
  const { data, error } = await supabase
    .from("liquidaciones")
    .select("*, liquidacion_pagos(*)")
    .eq("empleado_id", empleadoId)
    .order("periodo_anio", { ascending: false })
    .order("periodo_mes", { ascending: false });
  if (error) return { data: [], error: new Error(error.message) };
  return {
    data: ((data ?? []) as LiquidacionConPagos[]).map((r) => ({
      ...coerceLiquidacion(r),
      liquidacion_pagos: (r.liquidacion_pagos ?? []).map(coercePago),
    })),
    error: null,
  };
}
