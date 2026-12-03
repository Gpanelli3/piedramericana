"use client";

import { useMemo, useState } from "react";
import { useOtsGrupos } from "@/hooks/useOtsGrupos";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OtListRow } from "@/components/produccion/OtListRow";
import { OtsGruposAccordion } from "@/components/produccion/OtsGruposAccordion";
import { tabProduccionDesdeOt } from "@/lib/clients-api";
import {
  type OtProduccionItem,
} from "@/lib/produccion-api";
import {
  PRODUCCION_OT_LABELS,
  type ProduccionOtFiltro,
} from "@/types/workspace";
import { Clock } from "lucide-react";
import type { JobStatus } from "@/types/database";

type FiltroGeneral = Exclude<ProduccionOtFiltro, "general">;

const FILTROS_GENERAL: FiltroGeneral[] = [
  "corte",
  "produccion",
  "logistica",
  "entregadas",
  "venta_retenida",
];

function bucketOt(item: OtProduccionItem): ProduccionOtFiltro {
  return tabProduccionDesdeOt({
    estado: item.orden.estado as JobStatus,
    etapa: String(item.orden.etapa),
    bloqueada: Boolean(item.orden.bloqueada),
    pausada: Boolean(item.orden.pausada),
  });
}

export function VistaProduccion() {
  const { grupos, loading, refresh } = useOtsGrupos("general");
  const [filtro, setFiltro] = useState<FiltroGeneral | null>(null);

  const totalOts = grupos.reduce((acc, g) => acc + g.ots.length, 0);

  const conteos = useMemo(() => {
    const acc: Record<FiltroGeneral, number> = {
      venta_retenida: 0,
      corte: 0,
      produccion: 0,
      logistica: 0,
      entregadas: 0,
    };
    for (const g of grupos) {
      for (const item of g.ots) {
        const bucket = bucketOt(item);
        if (bucket in acc) acc[bucket as FiltroGeneral] += 1;
      }
    }
    return acc;
  }, [grupos]);

  const gruposFiltrados = useMemo(() => {
    if (!filtro) return grupos;
    return grupos
      .map((g) => ({ ...g, ots: g.ots.filter((item) => bucketOt(item) === filtro) }))
      .filter((g) => g.ots.length > 0);
  }, [grupos, filtro]);

  const ventasVisibles = gruposFiltrados.length;
  const otsVisibles = gruposFiltrados.reduce((acc, g) => acc + g.ots.length, 0);

  const hoyFmt = new Date().toLocaleDateString("es-AR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-background">
      <header className="border-b border-border bg-white px-5 py-4 sm:px-6 dark:bg-background">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-xl font-bold text-foreground" data-guia="modulo-titulo">Órdenes de Trabajo</h1>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground">
              <Clock className="h-4 w-4 shrink-0" />
              <span className="capitalize">{hoyFmt}</span>
            </div>
            <Badge variant="outline" className="text-sm font-medium">
              {ventasVisibles} ventas · {otsVisibles} OTs
            </Badge>
          </div>
        </div>
      </header>

      <main className="p-4 sm:p-6">
        <Tabs
          value={filtro ?? "general"}
          onValueChange={(v) => setFiltro(v === "general" ? null : (v as FiltroGeneral))}
          className="gap-4"
        >
          <div className="max-w-full overflow-x-auto">
            <TabsList data-guia="produccion-etapas">
              {(["general", ...FILTROS_GENERAL] as const).map((k) => (
                <TabsTrigger key={k} value={k} className="px-2.5">
                  {PRODUCCION_OT_LABELS[k]}
                  <span className="text-[13px] tabular-nums text-muted-foreground">
                    {k === "general" ? totalOts : conteos[k]}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <TabsContent value={filtro ?? "general"}>
            <OtsGruposAccordion
              conAcciones={false}
              grupos={gruposFiltrados}
              loading={loading}
              emptyText={
                filtro
                  ? `No hay OTs en ${PRODUCCION_OT_LABELS[filtro].toLowerCase()}.`
                  : "No hay órdenes de trabajo confirmadas. Aparecen acá cuando se confirman las medidas en Medición."
              }
              onChanged={() => void refresh()}
              renderRow={(item, { onVer, numero }) => (
                <OtListRow
                  key={item.orden.id}
                  item={item}
                  onVer={onVer}
                  numero={numero}
                  conAcciones={false}
                />
              )}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
