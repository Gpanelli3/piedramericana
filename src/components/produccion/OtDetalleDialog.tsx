"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FechaInput } from "@/components/ui/fecha-input";
import { HoraInput } from "@/components/ui/hora-input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmarEntregaDialog } from "@/components/produccion/ConfirmarEntregaDialog";
import { OtMedidasPanel } from "@/components/produccion/OtMedidasPanel";
import { OtRoturaEstado } from "@/components/produccion/OtRoturaEstado";
import { OtBachaControl } from "@/components/produccion/OtBachaControl";
import { OtStockPanel } from "@/components/produccion/OtStockPanel";
import { UrgenciaBadge, formatEntregadaEn, formatFechaCorta } from "@/components/produccion/ot-ui";
import {
  avanzarEtapaOt,
  coalesceEtapaOt,
  ETAPAS_OT_ORDEN,
  fechaProgramadaInputValue,
  fetchEntregaAgendadaOt,
  getOtSaldoVenta,
  marcarOtEntregada,
  setEtapaOt,
  setOtBloqueada,
  setOtDesbloqueada,
  setFechaEntregaVenta,
  setOtNotas,
  setOtPausada,
  siguienteEtapaOt,
  type EtapaOtId,
  type OtProduccionItem,
  type OtSaldoVenta,
} from "@/lib/produccion-api";
import { etiquetaEtapaKanban, etiquetaTabDestino } from "@/lib/etiquetas-ot";
import { avisoBachaPendiente } from "@/lib/bacha-reglas";
import { useAccionesRotuloOt } from "@/components/produccion/useAccionesRotuloOt";
import { fetchMedidasOt, type MedidaItemEditable } from "@/lib/ot-medidas-api";
import { formatMetraje, parseDecimalInput } from "@/lib/presupuesto-calculos";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  FileImage,
  MapPin,
  Pencil,
  Printer,
  X,
} from "lucide-react";
import type { ReactNode } from "react";

type Props = {
  item: OtProduccionItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
  permitirEntregar?: boolean;
  /** Lista completa para navegar entre OTs con ← → */
  navItems?: OtProduccionItem[];
  /** Índice del item actual dentro de navItems */
  navIndex?: number;
  onNavChange?: (index: number) => void;
  /** Reservado: el saldo se muestra siempre en Datos. */
  mostrarSaldo?: boolean;
  /** Botones de rótulo de taller y plano (Órdenes de Trabajo). */
  mostrarRotulo?: boolean;
};

type VistaOt = "resumen" | "medidas" | "stock" | "estado";

function DatoFila({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-foreground">{children}</dd>
    </div>
  );
}

function fmtMoneda(n: number, moneda: "ars" | "usd") {
  return moneda === "usd"
    ? `USD ${n.toLocaleString("es-AR", { minimumFractionDigits: 0 })}`
    : `$ ${n.toLocaleString("es-AR", { minimumFractionDigits: 0 })}`;
}

function groupItemsByOrden(items: MedidaItemEditable[]) {
  const map = new Map<string, { ordenTitulo: string; items: MedidaItemEditable[] }>();
  for (const it of items) {
    if (!map.has(it.ordenKey)) {
      map.set(it.ordenKey, { ordenTitulo: it.ordenTitulo, items: [] });
    }
    map.get(it.ordenKey)!.items.push(it);
  }
  return [...map.values()];
}

function claveVentaOt(it: OtProduccionItem) {
  return it.ventaId || it.presupuestoNumero;
}

function OtEtapaStepper({
  etapa,
  done,
  disabled,
  busy,
  motivoDisabled,
  onSelect,
}: {
  etapa: EtapaOtId;
  done: boolean;
  disabled: boolean;
  busy: boolean;
  motivoDisabled?: string;
  onSelect: (e: EtapaOtId) => void;
}) {
  const currentIdx = ETAPAS_OT_ORDEN.indexOf(etapa);
  return (
    <ol className="grid w-full gap-1.5" style={{ gridTemplateColumns: `repeat(${ETAPAS_OT_ORDEN.length + 1}, minmax(0, 1fr))` }}>
      {ETAPAS_OT_ORDEN.map((e, i) => {
        const isCurrent = !done && i === currentIdx;
        const isPast = done || i < currentIdx;
        const canClick = !disabled && !busy && !isCurrent;
        const label = etiquetaEtapaKanban(e);
        const title = disabled
          ? motivoDisabled || "No se puede cambiar la etapa"
          : isCurrent
            ? "Etapa actual"
            : `Ir a ${label}`;
        return (
          <li key={e} className="min-w-0">
            <button
              type="button"
              disabled={!canClick}
              onClick={() => onSelect(e)}
              aria-current={isCurrent ? "step" : undefined}
              title={title}
              className={cn(
                "group flex w-full flex-col gap-1.5 text-left",
                canClick ? "cursor-pointer" : "cursor-default",
              )}
            >
              <span
                className={cn(
                  "flex items-center gap-1 truncate text-xs font-medium transition-colors",
                  isCurrent ? "font-semibold text-white" : isPast ? "text-white/70" : "text-white/40",
                  canClick && "group-hover:text-white",
                )}
              >
                {isPast && !isCurrent ? <Check className="h-3 w-3 shrink-0" aria-hidden /> : null}
                {label}
              </span>
              <span
                className={cn(
                  "h-1 w-full rounded-full transition-colors",
                  isCurrent ? "bg-amber-500" : isPast ? "bg-white/60" : "bg-white/15",
                  canClick && !isCurrent && "group-hover:bg-white/80",
                )}
                aria-hidden
              />
            </button>
          </li>
        );
      })}
      {/* Cierre del recorrido: no se elige acá, se llega marcando la entrega. */}
      <li className="flex min-w-0 flex-col gap-1.5" aria-current={done ? "step" : undefined}>
        <span
          className={cn(
            "flex items-center gap-1 truncate text-xs font-medium",
            done ? "font-semibold text-emerald-300" : "text-white/40",
          )}
        >
          {done ? <Check className="h-3 w-3 shrink-0" aria-hidden /> : null}
          Entregada
        </span>
        <span className={cn("h-1 w-full rounded-full", done ? "bg-emerald-400" : "bg-white/15")} aria-hidden />
      </li>
    </ol>
  );
}

export function OtDetalleDialog({
  item: itemProp,
  open,
  onOpenChange,
  onChanged,
  permitirEntregar = true,
  navItems,
  onNavChange,
  mostrarRotulo = false,
}: Props) {
  const { descargarRotulo, descargarPlano, rotuloBusy, planoBusy } = useAccionesRotuloOt();
  const [fechaLocal, setFechaLocal] = useState("");
  const [savingFecha, setSavingFecha] = useState(false);
  const [editandoFecha, setEditandoFecha] = useState(false);
  /** Fecha recién guardada, hasta que llegue la orden actualizada. */
  const [fechaRecienGuardada, setFechaRecienGuardada] = useState<string | null>(null);
  /** Hora de la entrega en Planificación ("HH:MM"); "" = sin hora. */
  const [horaLocal, setHoraLocal] = useState("");
  const [horaGuardada, setHoraGuardada] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmandoEntrega, setConfirmandoEntrega] = useState(false);

  const [medidaItems, setMedidaItems] = useState<MedidaItemEditable[]>([]);
  const [saldo, setSaldo] = useState<OtSaldoVenta | null>(null);
  const [loadingExtra, setLoadingExtra] = useState(false);

  type EstadoOtLocal = "activa" | "bloqueada" | "pausada";
  const [estadoLocal, setEstadoLocal] = useState<EstadoOtLocal>("activa");
  const [notaLocal, setNotaLocal] = useState("");
  const [motivoLocal, setMotivoLocal] = useState("");
  const [savingEstado, setSavingEstado] = useState(false);
  const [editandoEstado, setEditandoEstado] = useState(false);
  const [pinned, setPinned] = useState<OtProduccionItem | null>(null);
  const [etapaOverride, setEtapaOverride] = useState<EtapaOtId | null>(null);
  const [vista, setVista] = useState<VistaOt>("resumen");

  useEffect(() => {
    if (!open) {
      setPinned(null);
      setEtapaOverride(null);
      setVista("resumen");
      setEditandoEstado(false);
      return;
    }
    if (!itemProp) return;
    setPinned((prev) => {
      if (!prev || prev.orden.id === itemProp.orden.id) return itemProp;
      return prev;
    });
  }, [open, itemProp]);

  const focusedId = pinned?.orden.id ?? itemProp?.orden.id ?? null;
  const fromNav = focusedId ? navItems?.find((i) => i.orden.id === focusedId) : undefined;
  const item =
    fromNav ??
    (itemProp && itemProp.orden.id === focusedId ? itemProp : null) ??
    pinned ??
    itemProp;

  const hermanos = item
    ? (navItems ?? []).filter((i) => claveVentaOt(i) === claveVentaOt(item))
    : [];
  const hermanosUsables = hermanos.length > 1 ? hermanos : [];
  const navPos = item ? hermanosUsables.findIndex((i) => i.orden.id === item.orden.id) : -1;
  const puedeNavegar = hermanosUsables.length > 1 && onNavChange != null && navPos >= 0;
  const hayAnterior = puedeNavegar && navPos > 0;
  const haySiguiente = puedeNavegar && navPos < hermanosUsables.length - 1;

  const irAHermano = useCallback(
    (dir: -1 | 1) => {
      const next = hermanosUsables[navPos + dir];
      if (!next || !navItems || !onNavChange) return;
      setPinned(next);
      setEtapaOverride(null);
      setVista("resumen");
      const idx = navItems.findIndex((i) => i.orden.id === next.orden.id);
      if (idx >= 0) onNavChange(idx);
    },
    [hermanosUsables, navPos, navItems, onNavChange],
  );

  useEffect(() => {
    if (!item || !open) return;
    setFechaLocal(fechaProgramadaInputValue(item.orden.fecha_programada));
    setEditandoFecha(false);
    setFechaRecienGuardada(null);
    setHoraLocal("");
    setHoraGuardada("");
    setMedidaItems([]);
    setSaldo(null);
    setLoadingExtra(true);
    const esBloqueada = Boolean(item.orden.bloqueada);
    const esPausada = Boolean(item.orden.pausada);
    setEstadoLocal(esBloqueada ? "bloqueada" : esPausada ? "pausada" : "activa");
    setNotaLocal(item.orden.notas ?? "");
    setMotivoLocal(item.orden.motivo_bloqueo ?? "");
    setEditandoEstado(false);
    const ventaId = item.ventaId;
    const otId = item.orden.id;
    const fechaOt = fechaProgramadaInputValue(item.orden.fecha_programada);
    let cancelled = false;
    void (async () => {
      const [medidasRes, saldoRes, entregaRes] = await Promise.all([
        fetchMedidasOt(otId),
        getOtSaldoVenta(ventaId),
        fetchEntregaAgendadaOt(otId),
      ]);
      if (cancelled) return;
      // La hora solo vale si la entrega sigue en el día comprometido.
      const entrega = entregaRes.data;
      const hora = entrega && entrega.fecha === fechaOt ? (entrega.horaDesde ?? "") : "";
      setHoraLocal(hora);
      setHoraGuardada(hora);
      if (medidasRes.data) setMedidaItems(medidasRes.data.items);
      if (saldoRes.data) setSaldo(saldoRes.data);
      setLoadingExtra(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [item?.orden.id, open, item?.ventaId]);

  useEffect(() => {
    if (!open || !puedeNavegar) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const t = e.target;
      if (t instanceof HTMLElement) {
        const tag = t.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable) {
          return;
        }
        if (t.closest('[role="tablist"]')) return;
      }
      e.preventDefault();
      if (e.key === "ArrowLeft") irAHermano(-1);
      if (e.key === "ArrowRight") irAHermano(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, puedeNavegar, irAHermano]);

  const refresh = useCallback(() => {
    onChanged();
  }, [onChanged]);

  const onGuardarEstado = async () => {
    if (!item) return;
    setSavingEstado(true);
    const errores: string[] = [];

    const resNotas = await setOtNotas(item.orden.id, notaLocal.trim() || null);
    if (resNotas.error) errores.push(resNotas.error.message);

    if (estadoLocal === "bloqueada" && !item.orden.bloqueada) {
      const r = await setOtBloqueada(item.orden.id, motivoLocal.trim() || "Sin motivo especificado");
      if (r.error) errores.push(r.error.message);
    } else if (estadoLocal === "pausada" && !item.orden.pausada) {
      const r = await setOtPausada(item.orden.id, true);
      if (r.error) errores.push(r.error.message);
    } else if (estadoLocal === "activa") {
      if (item.orden.bloqueada) {
        const r = await setOtDesbloqueada(item.orden.id);
        if (r.error) errores.push(r.error.message);
      }
      if (item.orden.pausada) {
        const r = await setOtPausada(item.orden.id, false);
        if (r.error) errores.push(r.error.message);
      }
    }

    setSavingEstado(false);
    if (errores.length > 0) {
      toast.error(errores.join(" / "));
      return;
    }
    toast.success("Estado guardado.");
    setEditandoEstado(false);
    refresh();
  };

  const piezasOt = useMemo(
    () =>
      medidaItems
        .filter((it) => it.muestraAlto || it.muestraAncho)
        .map((it) => ({
          label: it.articuloLabel || "Pieza",
          largoCm: parseDecimalInput(it.altoM) * 100,
          anchoCm: parseDecimalInput(it.anchoM) * 100,
        }))
        .filter((p) => p.largoCm > 0 && p.anchoCm > 0),
    [medidaItems],
  );

  if (!item) return null;

  const etapa = etapaOverride ?? coalesceEtapaOt(item.orden.etapa);
  const bloqueada = Boolean(item.orden.bloqueada);
  const pausada = Boolean(item.orden.pausada);
  const done = item.orden.estado === "done";
  const puedeMover = !bloqueada && !pausada && !done;
  const nextEtapa = siguienteEtapaOt(etapa);
  const bachaPendiente = done
    ? null
    : avisoBachaPendiente({
        bachaRequerida: Boolean(item.orden.bacha_requerida),
        bachaAsignada: Boolean(item.orden.bacha_id),
      });

  const estadoGuardado: EstadoOtLocal = bloqueada ? "bloqueada" : pausada ? "pausada" : "activa";
  const opcionesEstado = [
    { id: "activa" as const, label: "Activa", on: "border-emerald-700 bg-emerald-700 text-white" },
    { id: "bloqueada" as const, label: "Bloqueada", on: "border-red-700 bg-red-700 text-white" },
    { id: "pausada" as const, label: "Pausada", on: "border-slate-600 bg-slate-600 text-white" },
  ];
  const opcionEstado = opcionesEstado.find((o) => o.id === estadoLocal) ?? opcionesEstado[0];
  const cancelarEdicionEstado = () => {
    setEstadoLocal(estadoGuardado);
    setNotaLocal(item.orden.notas ?? "");
    setMotivoLocal(item.orden.motivo_bloqueo ?? "");
    setEditandoEstado(false);
  };
  const estadoOtDirty =
    estadoLocal !== estadoGuardado ||
    (notaLocal.trim() || "") !== (item.orden.notas ?? "").trim() ||
    (estadoLocal === "bloqueada" &&
      (motivoLocal.trim() || "") !== (item.orden.motivo_bloqueo ?? "").trim());

  const fechaGuardada =
    fechaRecienGuardada ?? fechaProgramadaInputValue(item.orden.fecha_programada);
  const fechaDirty = fechaLocal !== fechaGuardada || (Boolean(fechaLocal) && horaLocal !== horaGuardada);

  const stockPendiente =
    Boolean(item.orden.requiere_reserva_stock) ||
    (Boolean(item.orden.bacha_requerida) && !item.orden.bacha_id);

  const onGuardarFecha = async () => {
    setSavingFecha(true);
    // Sin cambio de hora no se toca: si ya estaba acomodada en Planificación, conserva su horario.
    const hora = fechaLocal && horaLocal !== horaGuardada ? horaLocal || null : undefined;
    const res = await setFechaEntregaVenta(item.orden.id, fechaLocal || null, hora);
    setSavingFecha(false);
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    toast.success(res.data > 1 ? `Fecha actualizada en las ${res.data} OTs de la venta.` : "Fecha actualizada.");
    setFechaRecienGuardada(fechaLocal);
    const horaFinal = fechaLocal ? horaLocal : "";
    setHoraLocal(horaFinal);
    setHoraGuardada(horaFinal);
    setEditandoFecha(false);
    refresh();
  };

  const onAvanzar = async () => {
    setBusy(true);
    const res = await avanzarEtapaOt(item.orden.id);
    setBusy(false);
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    const next = siguienteEtapaOt(etapa);
    if (next) setEtapaOverride(next);
    toast.success(next ? `Pasó a ${etiquetaEtapaKanban(next)}.` : "Etapa avanzada.");
    refresh();
  };

  const onEtapaSelect = async (value: EtapaOtId) => {
    if (value === etapa) return;
    setBusy(true);
    const res = await setEtapaOt(item.orden.id, value);
    setBusy(false);
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    setEtapaOverride(value);
    toast.success(`Etapa: ${etiquetaEtapaKanban(value)}.`);
    refresh();
  };

  const onEntregar = async () => {
    setBusy(true);
    const res = await marcarOtEntregada(item.orden.id);
    setBusy(false);
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    toast.success("OT entregada.");
    onOpenChange(false);
    refresh();
  };

  const grupos = groupItemsByOrden(medidaItems);

  return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[min(46rem,90vh)] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl [&>[data-slot=dialog-close]]:!bg-transparent [&>[data-slot=dialog-close]]:!text-white" onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader className="shrink-0 gap-0 bg-zinc-900 px-6 pt-5 pb-4 pr-14 text-left text-white">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-white/60">
                  {item.orden.titulo}
                  {item.presupuestoNumero && !item.orden.titulo?.includes(item.presupuestoNumero)
                    ? ` · ${item.presupuestoNumero}`
                    : ""}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                    done
                      ? "bg-emerald-500/15 text-emerald-300"
                      : bloqueada
                        ? "bg-rose-500/20 text-rose-300"
                        : pausada
                          ? "bg-white/10 text-white/70"
                          : "bg-emerald-500/15 text-emerald-300",
                  )}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                  {done ? "Entregada" : bloqueada ? "Bloqueada" : pausada ? "Pausada" : "Activa"}
                </span>
                {item.esReposicion ? (
                  <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-200">
                    Reposición{item.otOrigenTitulo ? ` · ${item.otOrigenTitulo}` : ""}
                  </span>
                ) : null}
                {!done ? <UrgenciaBadge fechaProgramada={item.orden.fecha_programada} /> : null}
              </div>
              <DialogTitle className="mt-1.5 truncate text-2xl font-bold leading-tight text-white">
                {item.cliente}
              </DialogTitle>
              {item.direccionObra !== "—" ? (
                <p className="mt-1 flex items-center gap-1.5 text-sm text-white/60">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{item.direccionObra}</span>
                </p>
              ) : null}
              <DialogDescription className="sr-only">
                Detalle de la orden de trabajo {item.orden.titulo}
              </DialogDescription>
            </div>

            <div className="mt-5">
              <OtEtapaStepper
              etapa={etapa}
              done={done}
              disabled={!puedeMover}
              busy={busy}
              motivoDisabled={
                done
                  ? "OT entregada"
                  : bloqueada
                    ? "OT bloqueada"
                    : pausada
                      ? "OT pausada"
                      : undefined
              }
              onSelect={(e) => void onEtapaSelect(e)}
            />
            </div>
          </DialogHeader>

          {(bloqueada && item.orden.motivo_bloqueo) || bachaPendiente ? (
            <div className="flex shrink-0 items-center gap-2 border-b border-rose-200 bg-rose-50 px-6 py-2 text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {bloqueada && item.orden.motivo_bloqueo ? `Bloqueada: ${item.orden.motivo_bloqueo}` : "Falta bacha"}
              {!bloqueada && bachaPendiente ? (
                <button
                  type="button"
                  className="ml-auto text-xs font-semibold underline-offset-2 hover:underline"
                  onClick={() => setVista("stock")}
                >
                  Asignar
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="flex shrink-0 items-stretch gap-2 border-b border-border bg-card pl-3 pr-4">
            <div
              role="tablist"
              className="flex min-w-0 flex-1 items-end overflow-x-auto overflow-y-hidden"
            >
              {(
                [
                  { id: "resumen" as const, label: "Resumen" },
                  { id: "medidas" as const, label: "Medidas" },
                  { id: "stock" as const, label: "Materiales y stock" },
                  ...(!done ? [{ id: "estado" as const, label: "Estado y notas" }] : []),
                ]
              ).map((sec) => {
                const activo = vista === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    role="tab"
                    aria-selected={activo}
                    onClick={() => setVista(sec.id)}
                    className={cn(
                      "-mb-px shrink-0 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap transition-colors",
                      activo
                        ? "border-amber-600 text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {sec.label}
                      {sec.id === "stock" && stockPendiente ? (
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            bachaPendiente ? "bg-red-500" : "bg-amber-500",
                          )}
                          aria-hidden
                        />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
            {mostrarRotulo ? (
              <div className="flex shrink-0 items-center gap-1.5 py-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={rotuloBusy}
                  onClick={() => void descargarRotulo(item.orden.id)}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Rótulo
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={planoBusy}
                  onClick={() => void descargarPlano(item.orden.id)}
                >
                  <FileImage className="h-3.5 w-3.5" />
                  Plano
                </Button>
              </div>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {vista === "resumen" ? (
            <div className="grid min-h-full sm:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
                <section className="min-w-0 px-6 py-5">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                    Pieza
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h3 className="text-xl font-bold leading-tight text-foreground">
                      {item.materialLabel}
                    </h3>
                    {item.m2Obra > 0 ? (
                      <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-xs tabular-nums text-foreground">
                        {formatMetraje(item.m2Obra)} m²
                      </span>
                    ) : null}
                  </div>
                  {loadingExtra ? (
                    <p className="mt-3 text-xs text-muted-foreground">Cargando…</p>
                  ) : medidaItems.length > 0 ? (
                    <ul className="mt-4 divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-card">
                      {grupos.flatMap((g, gi) =>
                        g.items.map((it, ii) => {
                          const tieneMedidas = it.muestraAlto || it.muestraAncho;
                          let medidaTexto = "";
                          if (tieneMedidas) {
                            const alto = parseDecimalInput(it.altoM);
                            const ancho = parseDecimalInput(it.anchoM);
                            if (alto > 0 && ancho > 0) {
                              medidaTexto = `${alto.toFixed(2)} × ${ancho.toFixed(2)} m`;
                            } else if (alto > 0) {
                              medidaTexto = `${alto.toFixed(2)} m`;
                            }
                          }

                          return (
                            <li
                              key={`${gi}-${ii}`}
                              className="px-4 py-3 text-sm"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-medium text-foreground">
                                    {it.articuloLabel}
                                  </p>
                                  {medidaTexto ? (
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                      {medidaTexto}
                                    </p>
                                  ) : null}
                                </div>
                                <span className="shrink-0 font-mono text-[13px] tabular-nums text-foreground">
                                  {it.m2Approx > 0
                                    ? `${formatMetraje(it.m2Approx)} m²`
                                    : it.cantidad
                                      ? `${it.cantidad} u`
                                      : "—"}
                                </span>
                              </div>
                            </li>
                          );
                        }),
                      )}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-muted-foreground">Sin ítems cargados.</p>
                  )}
                  <div className="mt-4">
                    <OtBachaControl
                      otId={item.orden.id}
                      clienteNombre={item.cliente}
                      clienteId={item.orden.id_cliente}
                      bachaRequerida={Boolean(item.orden.bacha_requerida)}
                      bachaOrigen={item.orden.bacha_origen}
                      bachaTipo={item.orden.bacha_tipo}
                      bachaColocacion={item.orden.bacha_colocacion}
                      bachaId={item.orden.bacha_id}
                      soloAviso
                    />
                  </div>
                </section>

                <section className="min-w-0 border-t border-border bg-muted/40 px-6 py-5 sm:border-t-0 sm:border-l">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                    Datos
                  </p>
                  <dl className="mt-1 divide-y divide-border/70 text-sm">
                    <DatoFila label="Vendedor">
                      {item.vendedorLabel?.trim() || "—"}
                    </DatoFila>
                    <DatoFila label="Entrega comprometida">
                      {!done && editandoFecha ? (
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <FechaInput
                            className="h-8 max-w-[11rem] text-xs"
                            value={fechaLocal}
                            onChange={setFechaLocal}
                          />
                          <HoraInput
                            className="h-8 w-[6.5rem] text-xs"
                            aria-label="Hora de entrega"
                            value={horaLocal}
                            disabled={!fechaLocal || savingFecha}
                            onChange={setHoraLocal}
                          />
                          {fechaDirty ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs"
                              disabled={savingFecha}
                              onClick={() => void onGuardarFecha()}
                            >
                              Guardar
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground"
                            aria-label="Cancelar edición de fecha"
                            disabled={savingFecha}
                            onClick={() => {
                              setFechaLocal(fechaGuardada);
                              setHoraLocal(horaGuardada);
                              setEditandoFecha(false);
                            }}
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : !done ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <span className="tabular-nums">
                            {formatFechaCorta(fechaGuardada)}
                            {fechaGuardada && horaGuardada ? ` · ${horaGuardada} h` : ""}
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground"
                            aria-label="Editar fecha de entrega"
                            onClick={() => setEditandoFecha(true)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <span className="tabular-nums">
                          {formatFechaCorta(item.orden.fecha_programada)}
                        </span>
                      )}
                    </DatoFila>
                    {done ? (
                      <DatoFila label="Entregada">
                        <span className="tabular-nums text-emerald-700 dark:text-emerald-300">
                          {formatEntregadaEn(item.orden.entregada_en, true)}
                        </span>
                      </DatoFila>
                    ) : null}
                    <DatoFila label="Saldo">
                      {loadingExtra ? (
                        "…"
                      ) : saldo ? (
                        <span
                          className={cn(
                            "tabular-nums",
                            saldo.saldo > 0
                              ? "text-amber-800 dark:text-amber-200"
                              : "text-emerald-700 dark:text-emerald-300",
                          )}
                        >
                          {fmtMoneda(saldo.saldo, saldo.moneda)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </DatoFila>
                  </dl>
                </section>
            </div>
            ) : null}

            {vista === "medidas" ? (
              <div className="px-5 py-3">
                <OtMedidasPanel
                  otId={item.orden.id}
                  destacado={etapa === "medicion" && !item.orden.medidas_confirmadas}
                  onSaved={refresh}
                />
              </div>
            ) : null}

            {vista === "stock" ? (
              <div className="px-5 py-3">
                <OtStockPanel
                  otId={item.orden.id}
                  etapa={etapa}
                  materialHint={item.materialLabel}
                  piezas={piezasOt}
                  requiereReservaStock={Boolean(item.orden.requiere_reserva_stock)}
                  otTitulo={item.orden.titulo}
                  clienteNombre={item.cliente}
                  clienteId={item.orden.id_cliente}
                  bachaRequerida={Boolean(item.orden.bacha_requerida)}
                  bachaOrigen={item.orden.bacha_origen}
                  bachaTipo={item.orden.bacha_tipo}
                  bachaColocacion={item.orden.bacha_colocacion}
                  bachaId={item.orden.bacha_id}
                  onChanged={refresh}
                />
              </div>
            ) : null}

            {vista === "estado" && !done ? (
                  <div className="space-y-4 px-5 py-3">
                  <div className="space-y-4 rounded-lg border border-border bg-muted/20 px-4 py-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                        Estado
                      </p>
                      {editandoEstado ? null : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setEditandoEstado(true)}
                        >
                          Editar
                        </Button>
                      )}
                    </div>

                    {editandoEstado ? (
                      <div className="grid grid-cols-3 gap-2">
                        {opcionesEstado.map((opt) => {
                          const active = estadoLocal === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setEstadoLocal(opt.id)}
                              className={cn(
                                "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                                active
                                  ? opt.on
                                  : "border-border bg-background text-foreground hover:bg-muted",
                              )}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <span
                        className={cn(
                          "inline-flex rounded-full border px-3 py-1.5 text-sm font-medium",
                          opcionEstado.on,
                        )}
                      >
                        {opcionEstado.label}
                      </span>
                    )}

                    {estadoLocal === "bloqueada" ? (
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                          Motivo del bloqueo
                        </Label>
                        {editandoEstado ? (
                          <Textarea
                            rows={2}
                            className="resize-none text-sm"
                            placeholder="Ej. Falta seña, bacha del cliente, medidas incompletas…"
                            value={motivoLocal}
                            onChange={(e) => setMotivoLocal(e.target.value)}
                          />
                        ) : (
                          <p className="text-sm text-foreground">
                            {motivoLocal.trim() || "Sin motivo"}
                          </p>
                        )}
                      </div>
                    ) : null}

                    <OtRoturaEstado
                      otId={item.orden.id}
                      etapa={etapa}
                      materialHint={item.materialLabel}
                      clienteNombre={item.cliente}
                      soloLectura={!editandoEstado}
                      onChanged={refresh}
                      onPausada={() => setEstadoLocal("pausada")}
                      onReanudada={() => setEstadoLocal("activa")}
                    />

                    <div className="space-y-1.5 border-t border-border pt-4">
                      <Label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                        Nota interna
                      </Label>
                      {editandoEstado ? (
                        <Textarea
                          rows={2}
                          className="resize-none text-sm"
                          placeholder="Contexto para el historial — no lo ve el cliente"
                          value={notaLocal}
                          onChange={(e) => setNotaLocal(e.target.value)}
                        />
                      ) : (
                        <p className="whitespace-pre-wrap text-sm text-foreground">
                          {notaLocal.trim() || "Sin nota"}
                        </p>
                      )}
                    </div>

                    {editandoEstado ? (
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={savingEstado}
                          onClick={cancelarEdicionEstado}
                        >
                          Cancelar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={savingEstado || !estadoOtDirty}
                          onClick={() => void onGuardarEstado()}
                        >
                          Guardar estado
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  </div>
            ) : null}
          </div>

          <div className="shrink-0 border-t border-border bg-card px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              {puedeNavegar ? (
                <div className="flex items-center gap-0.5">
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="h-8 w-8"
                    disabled={!hayAnterior}
                    aria-label="OT anterior de esta venta"
                    onClick={() => irAHermano(-1)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span
                    className="min-w-[3.25rem] text-center text-[11px] tabular-nums text-muted-foreground"
                    title="Otras OTs de esta venta"
                  >
                    {navPos + 1} / {hermanosUsables.length}
                  </span>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="h-8 w-8"
                    disabled={!haySiguiente}
                    aria-label="OT siguiente de esta venta"
                    onClick={() => irAHermano(1)}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <span />
              )}

              <div className="ml-auto flex flex-wrap items-center gap-2">
                {!done && nextEtapa ? (
                  <Button
                    type="button"
                    variant="accent"
                    className="h-10 gap-1 px-5"
                    disabled={!puedeMover || busy}
                    onClick={() => void onAvanzar()}
                  >
                    Pasar a {etiquetaTabDestino(nextEtapa)}
                    <ChevronRight className="ml-1 h-3.5 w-3.5" />
                  </Button>
                ) : permitirEntregar && !done && etapa === "despacho" ? (
                  <Button
                    type="button"
                    variant="accent"
                    className="h-10 gap-1 px-5"
                    disabled={!puedeMover || busy}
                    onClick={() => setConfirmandoEntrega(true)}
                  >
                    Marcar entregada
                    <ChevronRight className="ml-1 h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
          <ConfirmarEntregaDialog
            open={confirmandoEntrega}
            onOpenChange={setConfirmandoEntrega}
            detalle={`${item.cliente} · ${item.orden.titulo}`}
            onConfirmar={() => void onEntregar()}
          />
        </DialogContent>
      </Dialog>
  );
}
