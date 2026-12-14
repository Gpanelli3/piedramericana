import { medida } from "@/components/presupuesto/PlanCorteCroquis";
import { HojaCorteCroquis } from "@/components/produccion/HojaCorteCroquis";
import type { HojaCorte } from "@/lib/hoja-corte";
import { cn } from "@/lib/utils";

type Props = {
  hoja: HojaCorte;
  className?: string;
};

/** Cómo se corta la plancha. Va con el rótulo y se baja desde Conciliación. */
export function HojaCorteDocumento({ hoja, className }: Props) {
  const { plancha } = hoja;

  return (
    <article
      className={cn(
        "flex min-h-[277mm] w-full flex-col border-2 border-neutral-900 bg-white text-neutral-900",
        className,
      )}
    >
      <header className="shrink-0 px-3 pt-2 pb-2">
        <div className="border border-neutral-900 px-2 py-1 text-center">
          <p className="text-[11px] font-semibold tracking-[0.18em]">HOJA DE CORTE</p>
          <h1 className="text-xl font-semibold leading-tight">{plancha.bulto}</h1>
          <p className="text-[15px] leading-snug">
            {hoja.material} · {medida(plancha.largoCm, plancha.anchoCm)} cm
            {plancha.loteCodigo ? ` · lote ${plancha.loteCodigo}` : ""}
            {plancha.esRetazo ? " · Sobrante" : ""}
          </p>
        </div>
      </header>

      <div className="border-y border-neutral-900 p-3">
        <div
          className="mx-auto"
          style={{
            aspectRatio: `${plancha.largoCm} / ${plancha.anchoCm}`,
            maxHeight: "120mm",
            maxWidth: "100%",
            WebkitPrintColorAdjust: "exact",
            printColorAdjust: "exact",
          }}
        >
          <HojaCorteCroquis hoja={hoja} className="h-full w-full" />
        </div>
      </div>

      <div className="px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-600">Piezas</p>
        <table className="mt-0.5 w-full border-collapse text-[14px]">
          <thead>
            <tr className="border-b border-neutral-900 text-left text-[11px] font-medium text-neutral-600">
              <th className="w-8 py-1 pr-2 font-medium">N.º</th>
              <th className="py-1 pr-2 font-medium">Cliente</th>
              <th className="py-1 pr-2 font-medium">Trabajo</th>
              <th className="py-1 pr-2 font-medium">Pieza</th>
              <th className="py-1 text-right font-medium">Medidas (cm)</th>
            </tr>
          </thead>
          <tbody>
            {hoja.piezas.map((p) => (
              <tr key={p.key} className="border-b border-neutral-300">
                <td className="py-1 pr-2 font-semibold tabular-nums">{p.numero}</td>
                <td className="py-1 pr-2 font-medium">{p.cliente}</td>
                <td className="py-1 pr-2">{p.trabajo}</td>
                <td className="py-1 pr-2">{p.label}</td>
                <td className="py-1 text-right tabular-nums">{medida(p.largoCm, p.anchoCm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
