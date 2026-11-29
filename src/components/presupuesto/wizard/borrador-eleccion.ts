/** Regla para elegir qué borrador ofrecer (sin acceso a red: se puede testear). */

import { borradorTieneContenido, type BorradorPresupuesto } from "./borrador-local";

export type Remoto = { ok: true; borrador: BorradorPresupuesto | null } | { ok: false };

export function esBorradorValido(b: unknown): b is BorradorPresupuesto {
  const x = b as BorradorPresupuesto | null;
  return Boolean(x && x.version === 1 && x.datos && Array.isArray(x.datos.ordenes));
}

/**
 * Qué borrador ofrecer para retomar.
 * - Gana el más reciente entre la copia local y la del servidor.
 * - Si el servidor respondió que no hay y la copia local ya se había subido, es que se
 *   guardó o descartó desde otra compu: no se ofrece.
 * - Si el servidor no respondió (sin internet), vale la copia local.
 */
export function elegirBorrador(
  local: BorradorPresupuesto | null,
  remoto: Remoto,
): BorradorPresupuesto | null {
  const candidatoLocal =
    local && borradorTieneContenido(local.datos) && !(remoto.ok && !remoto.borrador && local.subido)
      ? local
      : null;
  const candidatoRemoto =
    remoto.ok && remoto.borrador && borradorTieneContenido(remoto.borrador.datos)
      ? remoto.borrador
      : null;
  if (!candidatoLocal) return candidatoRemoto;
  if (!candidatoRemoto) return candidatoLocal;
  return candidatoRemoto.guardadoEn > candidatoLocal.guardadoEn ? candidatoRemoto : candidatoLocal;
}
