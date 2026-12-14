"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { OtDetalleDialog } from "@/components/produccion/OtDetalleDialog";
import { EtapaOt } from "@/components/produccion/EtapaOt";
import { tabProduccionDesdeOt } from "@/lib/clients-api";
import { leerRetornoOt } from "@/lib/retorno-ot-dialog";
import type { OtProduccionItem, VentaGrupoOt } from "@/lib/produccion-api";
import type { JobStatus } from "@/types/database";
import { PRODUCCION_OT_LABELS } from "@/types/workspace";
import { cn } from "@/lib/utils";
import { ChevronRight } from "lucide-react";
import { OtTablaCabecera } from "@/components/produccion/OtListRow";

/** Etapas de la venta con su cantidad de OTs (p. ej. "Producción 3", "Instalaciones 1"). */
function etapasDeVenta(ots: OtProduccionItem[]) {
  const map = new Map<string, { key: string; etapa: string; estado: JobStatus; n: number }>();
  for (const { orden } of ots) {
    const estado = orden.estado as JobStatus;
    const etapa = String(orden.etapa);
    const key = estado === "done" || estado === "cancelled" ? estado : etapa;
    const prev = map.get(key);
    if (prev) prev.n += 1;
    else map.set(key, { key, etapa, estado, n: 1 });
  }
  return [...map.values()];
}

/** Lo que frena la venta: retenida o con una bacha sin asignar. */
function avisosDeVenta(ots: OtProduccionItem[]): string[] {
  const vigentes = ots.filter((o) => o.orden.estado !== "done");
  const retenida = vigentes.some(
    ({ orden }) =>
      tabProduccionDesdeOt({
        estado: orden.estado as JobStatus,
        etapa: String(orden.etapa),
        bloqueada: Boolean(orden.bloqueada),
        pausada: Boolean(orden.pausada),
      }) === "venta_retenida",
  );
  const faltaBacha = vigentes.some(({ orden }) => orden.bacha_requerida && !orden.bacha_id);
  return [
    ...(retenida ? [PRODUCCION_OT_LABELS.venta_retenida] : []),
    ...(faltaBacha ? ["Falta bacha"] : []),
  ];
}

const datoReal = (s: string | null | undefined) => {
  const t = (s ?? "").trim();
  return t && t !== "—" && t !== "-" ? t : "";
};

type Props = {
  grupos: VentaGrupoOt[];
  loading: boolean;
  emptyText: string;
  renderRow: (item: OtProduccionItem, ctx: { onVer: () => void; numero: number }) => ReactNode;
  onChanged: () => void;
  permitirEntregar?: boolean;
  /** Deja lugar para botones o avisos al final de cada OT. */
  conAcciones?: boolean;
};

export function OtsGruposAccordion({
  grupos,
  loading,
  emptyText,
  renderRow,
  onChanged,
  permitirEntregar = true,
  conAcciones = true,
}: Props) {
  const location = useLocation();
  const navigate = useNavigate();
  /** Ventas desplegadas (por defecto todas plegadas: se abre la que se toca). */
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
  const [detalleOpen, setDetalleOpen] = useState(false);
  const [navIndex, setNavIndex] = useState(0);
  const allOts = grupos.flatMap((g) => g.ots);
  const reabrirOtId = leerRetornoOt(location.state)?.reabrirOtId ?? null;

  useEffect(() => {
    if (!reabrirOtId || allOts.length === 0) return;
    const idx = allOts.findIndex((o) => o.orden.id === reabrirOtId);
    if (idx < 0) return;
    setNavIndex(idx);
    setDetalleOpen(true);
    const grupo = grupos.find((g) => g.ots.some((o) => o.orden.id === reabrirOtId));
    if (grupo) {
      setAbiertas((prev) => {
        if (prev.has(grupo.ventaId)) return prev;
        const next = new Set(prev);
        next.add(grupo.ventaId);
        return next;
      });
    }
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [reabrirOtId, grupos, navigate, location.pathname, location.search]);

  const alternar = (ventaId: string) =>
    setAbiertas((prev) => {
      const next = new Set(prev);
      if (!next.delete(ventaId)) next.add(ventaId);
      return next;
    });

  if (loading) {
    return <p className="py-16 text-center text-sm text-muted-foreground">Cargando…</p>;
  }
  if (grupos.length === 0) {
    return (
      <div className="mx-auto max-w-lg rounded-lg border border-dashed border-border bg-muted/40 px-6 py-10 text-center text-sm text-muted-foreground">
        {emptyText}
      </div>
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]" data-guia="lista">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Presupuesto</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Teléfono</TableHead>
              <TableHead>Etapa</TableHead>
              <TableHead className="text-right">OT</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {grupos.map((g) => {
              const open = abiertas.has(g.ventaId);
              const direccion = g.ots.map((o) => datoReal(o.direccionObra)).find(Boolean) ?? "";
              const telefono = g.ots.map((o) => datoReal(o.telefono)).find(Boolean) ?? "";
              const avisos = avisosDeVenta(g.ots);
              return (
                <Fragment key={g.ventaId}>
                  <TableRow
                    className={cn(
                      "cursor-pointer",
                      open &&
                        "border-b-0 bg-accent/10 shadow-[inset_0_1px_0_0_var(--accent)] hover:bg-accent/10",
                    )}
                    onClick={() => alternar(g.ventaId)}
                  >
                    <TableCell className={cn("tabular-nums", open ? "font-bold" : "font-medium")}>
                      {/* El clic sube a la fila; el botón está para el teclado y los lectores de pantalla. */}
                      <button
                        type="button"
                        aria-expanded={open}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        <ChevronRight
                          className={cn(
                            "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                            open && "rotate-90",
                          )}
                          aria-hidden
                        />
                        {g.presupuestoNumero}
                      </button>
                    </TableCell>
                    <TableCell className="max-w-[14rem]">
                      <p className={cn("truncate", open && "font-semibold")}>{g.cliente}</p>
                      {direccion ? (
                        <p className="truncate text-xs text-muted-foreground" title={direccion}>
                          {direccion}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">{telefono || "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-0.5">
                        {etapasDeVenta(g.ots).map((e) => (
                          <EtapaOt
                            key={e.key}
                            etapa={e.etapa}
                            estado={e.estado}
                            cantidad={g.ots.length > 1 ? e.n : undefined}
                          />
                        ))}
                        {avisos.length > 0 ? (
                          <span className="pl-4 text-xs font-medium text-destructive">
                            {avisos.join(" · ")}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{g.ots.length}</TableCell>
                  </TableRow>
                  {open ? (
                    <TableRow className="border-accent bg-accent/10 hover:bg-accent/10">
                      <TableCell colSpan={5} className="whitespace-normal" style={{ padding: 0 }}>
                        {/* contain: el detalle es más ancho que la lista y no tiene que estirarla. */}
                        <div className="overflow-x-auto [contain:inline-size]">
                          <div className={conAcciones ? "min-w-[61rem]" : "min-w-[50rem]"}>
                            <div className="relative">
                              <OtTablaCabecera conAcciones={conAcciones} />
                              <span className="pointer-events-none absolute inset-y-0 left-[27px] border-l-2 border-accent" aria-hidden />
                            </div>
                            {g.ots.map((item, i) => (
                              <div key={item.orden.id} className="relative">
                                {renderRow(item, {
                                  numero: i + 1,
                                  onVer: () => {
                                    const idx = allOts.findIndex((o) => o.orden.id === item.orden.id);
                                    setNavIndex(idx >= 0 ? idx : 0);
                                    setDetalleOpen(true);
                                  },
                                })}
                                {/* Rama que une cada OT con su venta. */}
                                <span
                                  className="pointer-events-none absolute left-[27px] top-0 h-1/2 w-3.5 rounded-bl-lg border-b-2 border-l-2 border-accent"
                                  aria-hidden
                                />
                                {i < g.ots.length - 1 ? (
                                  <span className="pointer-events-none absolute inset-y-0 left-[27px] border-l-2 border-accent" aria-hidden />
                                ) : null}
                              </div>
                            ))}
                            <div className="h-2" />
                          </div>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <OtDetalleDialog
        item={allOts[navIndex] ?? null}
        open={detalleOpen}
        onOpenChange={setDetalleOpen}
        onChanged={onChanged}
        permitirEntregar={permitirEntregar}
        mostrarRotulo
        navItems={allOts}
        navIndex={navIndex}
        onNavChange={setNavIndex}
      />
    </>
  );
}
