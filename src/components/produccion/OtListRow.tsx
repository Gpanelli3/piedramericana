"use client";

import { Button } from "@/components/ui/button";
import { formatEntregadaEn, formatFechaCorta, otTituloDisplay } from "@/components/produccion/ot-ui";
import { diasHastaEntrega, type OtProduccionItem } from "@/lib/produccion-api";
import { avisoBachaPendiente } from "@/lib/bacha-reglas";
import type { JobStatus } from "@/types/database";
import { cn } from "@/lib/utils";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";

/** Columnas compartidas por la cabecera y las filas de la tabla de OTs. */
const OT_GRID_CON_ACCIONES =
  "grid-cols-[minmax(15rem,2.4fr)_minmax(8rem,1.3fr)_4rem_4rem_5.5rem_5.5rem_3.5rem_minmax(5.5rem,auto)]";
const OT_GRID_SIN_ACCIONES =
  "grid-cols-[minmax(14rem,2.4fr)_minmax(6rem,1.3fr)_3.5rem_3.5rem_5.25rem_5.25rem_3rem]";

function gridCols(conAcciones: boolean) {
  return cn("grid items-center gap-x-3", conAcciones ? OT_GRID_CON_ACCIONES : OT_GRID_SIN_ACCIONES);
}

export function OtTablaCabecera({ conAcciones = true }: { conAcciones?: boolean }) {
  return (
    <div
      className={cn(
        gridCols(conAcciones),
        "pb-1 pl-12 pr-5 pt-1 text-xs font-medium text-muted-foreground",
      )}
    >
      <span>OT / Trabajo</span>
      <span>Material</span>
      <span className="text-right">m² vta</span>
      <span className="text-right">m² obra</span>
      <span>Ingreso</span>
      <span>Entrega</span>
      <span className="text-right">Días</span>
      {conAcciones ? <span /> : null}
    </div>
  );
}

type Props = {
  item: OtProduccionItem;
  /** Posición de la OT dentro de su venta (1, 2, 3…). */
  numero?: number;
  onVer: () => void;
  primaryAction?: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
  };
  extra?: ReactNode;
  /** Sin columna de acciones: la fila se abre tocándola. */
  conAcciones?: boolean;
};

function esControl(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest("button, a, input, textarea, select"));
}

function fmtM2(n: number): string {
  if (!(n > 0)) return "—";
  return n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function Aviso({ children, tono }: { children: ReactNode; tono: "rojo" | "ambar" | "azul" }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium",
        tono === "rojo" && "bg-destructive/10 text-destructive",
        tono === "ambar" && "bg-warning-soft text-warning-strong",
        tono === "azul" && "bg-info-soft text-info-strong",
      )}
    >
      {children}
    </span>
  );
}

export function OtListRow({ item, numero, onVer, primaryAction, extra, conAcciones = true }: Props) {
  const o = item.orden;
  const estado = o.estado as JobStatus;
  const entregada = estado === "done";
  const bachaPendiente = entregada
    ? null
    : avisoBachaPendiente({
        bachaRequerida: Boolean(o.bacha_requerida),
        bachaAsignada: Boolean(o.bacha_id),
      });
  const dias = entregada ? null : diasHastaEntrega(o.fecha_programada);
  const m2Distinto = item.m2Obra > 0 && Math.abs(item.m2Dif) >= 0.005;

  const onRowClick = (e: MouseEvent<HTMLDivElement>) => {
    if (esControl(e.target)) return;
    onVer();
  };

  const onRowKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (esControl(e.target)) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onVer();
    }
  };

  return (
    <div
      tabIndex={0}
      onClick={onRowClick}
      onKeyDown={onRowKeyDown}
      className={cn(
        gridCols(conAcciones),
        "group cursor-pointer py-2.5 pl-12 pr-5 text-sm transition-colors hover:bg-accent/10 focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      {/* OT / Trabajo */}
      <div className="min-w-0">
        <div className="flex min-w-0 items-baseline gap-2">
          {numero ? (
            <span className="shrink-0 text-xs font-bold tabular-nums text-muted-foreground">OT {numero}</span>
          ) : null}
          <span className="min-w-0 break-words font-semibold text-foreground underline-offset-2 group-hover:underline">
            {otTituloDisplay(item)}
          </span>
        </div>
        {o.bloqueada || bachaPendiente || item.esReposicion || o.pausada ? (
          <div className="mt-1 flex flex-wrap gap-1">
            {o.bloqueada ? (
              <Aviso tono="rojo">{o.motivo_bloqueo ? `Bloqueada · ${o.motivo_bloqueo}` : "Bloqueada"}</Aviso>
            ) : null}
            {bachaPendiente && !o.bloqueada ? <Aviso tono="rojo">Falta bacha</Aviso> : null}
            {item.esReposicion ? <Aviso tono="azul">Reposición</Aviso> : null}
            {o.pausada ? <Aviso tono="ambar">Pausada</Aviso> : null}
          </div>
        ) : null}
      </div>

      {/* Material */}
      <span className="truncate text-muted-foreground" title={item.materialLabel}>
        {item.materialLabel || "—"}
      </span>

      {/* m² */}
      <span className="text-right tabular-nums text-muted-foreground">{fmtM2(item.m2Venta)}</span>
      <span
        className={cn(
          "text-right tabular-nums",
          m2Distinto ? "font-semibold text-foreground" : "text-muted-foreground",
        )}
      >
        {fmtM2(item.m2Obra)}
      </span>

      {/* Fechas */}
      <span className="tabular-nums text-muted-foreground">{formatFechaCorta(o.creado_en)}</span>
      <span
        className={cn("tabular-nums", entregada ? "font-semibold text-emerald-700 dark:text-emerald-300" : "text-foreground")}
        title={entregada ? `Entregada ${formatEntregadaEn(o.entregada_en, true)}` : undefined}
      >
        {entregada ? formatEntregadaEn(o.entregada_en) : formatFechaCorta(o.fecha_programada)}
      </span>

      {/* Días hasta la entrega */}
      <span
        className={cn(
          "text-right text-xs font-semibold tabular-nums",
          dias === null && "text-muted-foreground",
          dias !== null && dias < 0 && "text-rose-700",
          dias !== null && dias >= 0 && dias <= 5 && "text-amber-700",
          dias !== null && dias > 5 && "text-foreground",
        )}
        title={dias === null ? undefined : dias < 0 ? `Vencida hace ${-dias} días` : `Faltan ${dias} días`}
      >
        {dias === null ? "—" : dias < 0 ? `${dias}d` : `${dias}d`}
      </span>

      {/* Acción */}
      {conAcciones ? (
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          {extra}
          {primaryAction ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8"
              disabled={primaryAction.disabled}
              onClick={primaryAction.onClick}
            >
              {primaryAction.label}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
