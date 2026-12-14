import { PIEZA_COLORS, PlanCorteCroquis } from "@/components/presupuesto/PlanCorteCroquis";
import type { HojaCorte } from "@/lib/hoja-corte";

type Props = {
  hoja: HojaCorte;
  className?: string;
  /** En una plancha compartida, resalta las piezas de esta OT y apaga el resto. */
  soloOtId?: string;
};

/** Dibujo de la hoja de corte, con las piezas numeradas. */
export function HojaCorteCroquis({ hoja, className, soloOtId }: Props) {
  const otIds = [...new Set(hoja.piezas.map((p) => p.otId))];
  const pieza = new Map(hoja.piezas.map((p) => [p.key, p]));
  // Compartida: un color por trabajo, como en Conciliación. Si no, uno por pieza.
  const color = (key: string, i: number) => {
    const n = hoja.compartida ? otIds.indexOf(pieza.get(key)?.otId ?? "") : i;
    return PIEZA_COLORS[Math.max(0, n) % PIEZA_COLORS.length]!;
  };
  return (
    <PlanCorteCroquis
      plancha={hoja.plancha}
      className={className}
      colorDePieza={color}
      numeroDePieza={(key) => pieza.get(key)?.numero}
      esResaltada={
        soloOtId && hoja.compartida ? (key) => pieza.get(key)?.otId === soloOtId : undefined
      }
    />
  );
}
