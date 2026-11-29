/**
 * Borrador automático del presupuesto nuevo: se guarda en esta computadora al instante y
 * se sube al servidor para retomarlo desde cualquier otra. Si no hay internet, queda la
 * copia local y se sube en el próximo guardado.
 */

import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type { Json } from "@/types/database";
import { elegirBorrador, esBorradorValido, type Remoto } from "./borrador-eleccion";
import {
  borrarBorrador as borrarLocal,
  guardarBorrador as guardarLocal,
  leerBorrador as leerLocal,
  marcarBorradorSubido,
  type BorradorPresupuesto,
} from "./borrador-local";

/** Espera desde el último cambio antes de subir (la copia local se guarda antes). */
const DEMORA_SUBIDA_MS = 2000;

async function leerRemoto(userId: string): Promise<Remoto> {
  if (!isSupabaseConfigured) return { ok: false };
  const { data, error } = await supabase
    .from("presupuesto_borradores")
    .select("borrador")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return { ok: false };
  const b = data?.borrador;
  return { ok: true, borrador: esBorradorValido(b) ? b : null };
}

/** Borrador para ofrecer al abrir "Nuevo presupuesto" (local + servidor). */
export async function buscarBorrador(
  userId: string | null | undefined,
): Promise<BorradorPresupuesto | null> {
  const local = leerLocal(userId);
  const remoto = userId ? await leerRemoto(userId) : ({ ok: false } as const);
  if (remoto.ok) puedeHaberRemoto = remoto.borrador !== null;
  const elegido = elegirBorrador(local, remoto);
  // La copia local quedó vieja (se cerró en otra compu): limpiarla.
  if (local && !elegido) borrarLocal(userId);
  return elegido;
}

/** Si es posible que haya un borrador en el servidor (evita borrados de más con el formulario vacío). */
let puedeHaberRemoto = true;
let subidaPendiente: number | null = null;
/** Cada borrado invalida las subidas en curso que arrancaron antes. */
let generacion = 0;

function cancelarSubida(): void {
  if (subidaPendiente !== null) window.clearTimeout(subidaPendiente);
  subidaPendiente = null;
}

/** Guarda en esta compu ya y programa la subida al servidor. */
export function guardarBorrador(
  userId: string | null | undefined,
  borrador: BorradorPresupuesto,
): void {
  const { subido: _omitir, ...limpio } = borrador;
  guardarLocal(userId, limpio);
  if (!userId || !isSupabaseConfigured) return;
  cancelarSubida();
  const gen = generacion;
  subidaPendiente = window.setTimeout(() => {
    subidaPendiente = null;
    void (async () => {
      puedeHaberRemoto = true;
      const { error } = await supabase.from("presupuesto_borradores").upsert({
        user_id: userId,
        borrador: limpio as unknown as Json,
        guardado_en: new Date(limpio.guardadoEn).toISOString(),
      });
      // Si mientras tanto se guardó o descartó el presupuesto, no dejar el borrador vivo.
      if (gen !== generacion) {
        await supabase.from("presupuesto_borradores").delete().eq("user_id", userId);
        return;
      }
      if (!error) marcarBorradorSubido(userId, limpio.guardadoEn);
    })();
  }, DEMORA_SUBIDA_MS);
}

/** Borra el borrador acá y en el servidor (al guardar el presupuesto o descartarlo). */
export function borrarBorrador(userId: string | null | undefined): void {
  generacion += 1;
  cancelarSubida();
  borrarLocal(userId);
  if (!userId || !isSupabaseConfigured || !puedeHaberRemoto) return;
  puedeHaberRemoto = false;
  // Las consultas de supabase-js salen recién al pedir el resultado (`then`).
  void supabase
    .from("presupuesto_borradores")
    .delete()
    .eq("user_id", userId)
    .then(({ error }) => {
      if (error) puedeHaberRemoto = true;
    });
}

export { borradorTieneContenido, cuandoSeGuardo, type BorradorPresupuesto } from "./borrador-local";
export { elegirBorrador } from "./borrador-eleccion";
