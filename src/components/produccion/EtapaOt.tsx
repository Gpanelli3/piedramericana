import { etiquetaEtapaOt } from "@/lib/etiquetas-ot";
import type { JobStatus } from "@/types/database";
import { cn } from "@/lib/utils";

function colorPunto(etapa: string | null, estado: JobStatus | null): string {
  if (estado === "done") return "bg-emerald-500";
  if (estado === "cancelled") return "bg-rose-500";
  if (etapa === "corte") return "bg-sky-500";
  if (etapa === "produccion") return "bg-orange-500";
  if (etapa === "despacho") return "bg-violet-500";
  return "bg-muted-foreground/40";
}

/** Etapa de una OT: un punto de color y el nombre. `cantidad` para ventas con varias OTs. */
export function EtapaOt({
  etapa,
  estado,
  cantidad,
}: {
  etapa: string | null;
  estado: JobStatus | null;
  cantidad?: number;
}) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium">
      <span className={cn("h-2 w-2 shrink-0 rounded-full", colorPunto(etapa, estado))} aria-hidden />
      {etiquetaEtapaOt(etapa, estado)}
      {cantidad ? <span className="tabular-nums text-muted-foreground">{cantidad}</span> : null}
    </span>
  );
}
