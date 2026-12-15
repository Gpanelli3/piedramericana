"use client";

import { useOtsGrupos } from "@/hooks/useOtsGrupos";
import { OtListRow } from "@/components/produccion/OtListRow";
import { OtSeccionHeader } from "@/components/produccion/OtFiltroActivoPill";
import { OtsGruposAccordion } from "@/components/produccion/OtsGruposAccordion";

/** La entrega se marca adentro de la orden o desde Planificación, no en la lista. */
export function VistaLogistica() {
  const { grupos, loading, refresh } = useOtsGrupos("logistica");

  const totalOts = grupos.reduce((acc, g) => acc + g.ots.length, 0);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-background">
      <OtSeccionHeader filtro="logistica" count={`${totalOts} en logística`} />

      <main className="p-4 sm:p-6">
        <OtsGruposAccordion
          grupos={grupos}
          loading={loading}
          emptyText="No hay OTs en logística."
          conAcciones={false}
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
      </main>
    </div>
  );
}
