"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CircleCheck, Ruler } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  approxM2Linea,
  calcularConMedidas,
  fetchMedidasOt,
  fetchMedidasPresupuesto,
  guardarMedidasOt,
  m2CambioSignificativo,
  type MedidaItemEditable,
  type MedidasOtData,
} from "@/lib/ot-medidas-api";
import { confirmarMedicion } from "@/lib/medicion-api";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import {
  etiquetaVersionPresupuesto,
  formatMetraje,
  parseDecimalInput,
} from "@/lib/presupuesto-calculos";

function formatMonto(n: number, moneda: "ars" | "usd"): string {
  const pref = moneda === "usd" ? "u$s" : "$";
  return `${pref} ${n.toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDim(v: string): string {
  const n = parseDecimalInput(v);
  if (!(n > 0)) return v.trim() || "—";
  return n.toLocaleString("es-AR", { maximumFractionDigits: 3 });
}

function medidasItemTexto(it: MedidaItemEditable): string {
  if (it.muestraAlto || it.muestraAncho) {
    return `${formatDim(it.altoM)} × ${formatDim(it.anchoM)} m`;
  }
  return `cant. ${it.cantidad.trim() || "—"}`;
}

function m2Distinto(cotizado: number, obra: number): boolean {
  return Math.abs(obra - cotizado) >= 0.005;
}

/** Pieza cotizada por medidas a la que le borraron el alto o el ancho. */
function faltaMedida(it: MedidaItemEditable): boolean {
  if (!(it.m2Cotizado > 0)) return false;
  return (
    (it.muestraAlto && !(parseDecimalInput(it.altoM) > 0)) ||
    (it.muestraAncho && !(parseDecimalInput(it.anchoM) > 0))
  );
}

function gruposPorOt(items: MedidaItemEditable[]) {
  const map = new Map<string, { ordenKey: string; ordenTitulo: string; items: MedidaItemEditable[] }>();
  for (const it of items) {
    const prev = map.get(it.ordenKey);
    if (prev) prev.items.push(it);
    else map.set(it.ordenKey, { ordenKey: it.ordenKey, ordenTitulo: it.ordenTitulo, items: [it] });
  }
  return [...map.values()];
}

type Props = {
  otId?: string;
  presupuestoId?: string;
  /** Mostrar panel expandido (etapa medición o aún sin confirmar). */
  destacado?: boolean;
  /** Si true, confirmar también marca el presupuesto como medido. */
  confirmarPipeline?: boolean;
  onSaved?: () => void;
};

export function OtMedidasPanel({
  otId,
  presupuestoId,
  destacado = false,
  confirmarPipeline = false,
  onSaved,
}: Props) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmadas, setConfirmadas] = useState(false);
  const [editando, setEditando] = useState(false);
  const [items, setItems] = useState<MedidaItemEditable[]>([]);
  const [notas, setNotas] = useState("");
  const [totalVigente, setTotalVigente] = useState(0);
  const [totalVenta, setTotalVenta] = useState(0);
  const [moneda, setMoneda] = useState<"ars" | "usd">("ars");
  const [nroVersion, setNroVersion] = useState(1);
  const [base, setBase] = useState<MedidasOtData | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    const res = otId
      ? await fetchMedidasOt(otId)
      : presupuestoId
        ? await fetchMedidasPresupuesto(presupuestoId)
        : { data: null, error: new Error("Falta OT o presupuesto.") };
    setLoading(false);
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    if (!res.data) return;
    setBase(res.data);
    setItems(res.data.items);
    setConfirmadas(res.data.medidasConfirmadas);
    setNotas(res.data.notasMedicion);
    setTotalVigente(res.data.total);
    setTotalVenta(res.data.totalVenta);
    setMoneda(res.data.moneda);
    setNroVersion(res.data.nroVersion);
    setEditando(!res.data.medidasConfirmadas && destacado);
  }, [otId, presupuestoId, destacado]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const onChangeItem = (itemKey: string, ordenKey: string, patch: Partial<MedidaItemEditable>) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.itemKey !== itemKey || it.ordenKey !== ordenKey) return it;
        const next = { ...it, ...patch };
        return { ...next, m2Approx: approxM2Linea(next) };
      }),
    );
  };

  /** Importe con las medidas que se están escribiendo: es el que queda si se confirma. */
  const totalEnVivo = useMemo(
    () =>
      base
        ? calcularConMedidas({
            payload: base.payload,
            articulos: base.articulos,
            items,
            ordenKey: base.ordenKey,
            totalActual: base.total,
          }).total
        : totalVigente,
    [base, items, totalVigente],
  );

  const onConfirmar = async () => {
    setSaving(true);
    const patches = items.map((it) => ({
      itemKey: it.itemKey,
      ordenKey: it.ordenKey,
      altoM: it.altoM,
      anchoM: it.anchoM,
      cantidad: it.cantidad,
    }));
    const res =
      confirmarPipeline && presupuestoId
        ? await confirmarMedicion({
            presupuestoId,
            items: patches,
            notas,
            usuarioId: user?.id ?? null,
          })
        : otId
          ? await guardarMedidasOt({ otId, items: patches, notas })
          : {
              error: new Error("Falta OT o presupuesto."),
              totalNuevo: 0,
              totalAnterior: 0,
              nroVersion: 1,
              m2Anterior: 0,
              m2Nuevo: 0,
            };
    setSaving(false);
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    setConfirmadas(true);
    setEditando(false);
    setTotalVigente(res.totalNuevo);
    setTotalVenta(res.totalAnterior);
    setNroVersion(res.nroVersion);
    if (m2CambioSignificativo(res.m2Anterior, res.m2Nuevo)) {
      toast.success("Medidas confirmadas. El presupuesto pasó a " + etiquetaVersionPresupuesto(res.nroVersion) + ".");
    } else {
      toast.success("Medidas confirmadas.");
    }
    // El panel puede quedar abierto: se recarga para que la próxima cuenta parta de lo guardado.
    if (otId) void cargar();
    onSaved?.();
  };

  if (loading) {
    return (
      <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        Cargando medidas…
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
        Sin ítems con medidas en el presupuesto.
      </div>
    );
  }

  const mostrarForm = editando || (destacado && !confirmadas);
  const grupos = gruposPorOt(items);
  const resaltado = destacado && mostrarForm;
  const claseCampo = resaltado
    ? "h-11 border-foreground/60 text-base font-semibold tabular-nums md:text-base"
    : "h-8 text-xs";
  const incompleta = items.some(faltaMedida);

  return (
    <div
      className={
        resaltado
          ? "space-y-4 rounded-xl border-2 border-accent bg-card p-4"
          : "space-y-3 rounded-md border border-border bg-muted/20 px-3 py-3"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {resaltado ? (
          <h3 className="flex items-center gap-2.5 text-lg font-bold text-foreground">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <Ruler className="h-5 w-5" aria-hidden />
            </span>
            Confirmar medidas
          </h3>
        ) : (
          <p className="text-sm font-medium text-foreground">
            {mostrarForm ? "Medidas del presupuesto" : "Medidas definitivas"}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          {nroVersion > 1 ? (
            <span className="rounded-sm border border-border bg-background px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-foreground">
              {etiquetaVersionPresupuesto(nroVersion)}
            </span>
          ) : null}
          {!confirmadas && !confirmarPipeline ? (
            <Badge variant="outline" className="text-[10px]">
              Opcional
            </Badge>
          ) : null}
        </div>
      </div>

      {destacado && !confirmadas ? (
        <p className="text-sm leading-snug text-muted-foreground">
          {confirmarPipeline
            ? "Revisá las medidas de obra y confirmá. Eso deja el presupuesto listo para que el vendedor lo mande a producción."
            : "Revisá las medidas anotadas. Podés ajustarlas y confirmarlas."}
        </p>
      ) : null}

      {mostrarForm ? (
        <div className="space-y-4">
          {grupos.map((grupo) => (
            <section key={grupo.ordenKey} className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {grupo.ordenTitulo}
              </p>
              {grupo.items.map((it) => (
                <div
                  key={`${it.ordenKey}-${it.itemKey}`}
                  className="space-y-2 rounded-md border border-border/80 bg-background/80 px-3 py-2"
                >
                  <p className={cn("font-medium text-foreground", resaltado ? "text-sm" : "text-xs")}>{it.articuloLabel}</p>
                  <p className={cn("tabular-nums text-muted-foreground", resaltado ? "text-xs" : "text-[10px]")}>
                    Cotizado {formatMetraje(it.m2Cotizado)} m²
                    <span className="mx-1">·</span>
                    <span
                      className={
                        m2Distinto(it.m2Cotizado, it.m2Approx)
                          ? "font-medium text-foreground"
                          : undefined
                      }
                    >
                      En obra {formatMetraje(it.m2Approx)} m²
                    </span>
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {it.muestraAlto ? (
                      <div className="space-y-1">
                        <Label className={resaltado ? "text-xs" : "text-[10px]"}>Alto (m)</Label>
                        <Input
                          className={claseCampo}
                          inputMode="decimal"
                          value={it.altoM}
                          onChange={(e) =>
                            onChangeItem(it.itemKey, it.ordenKey, { altoM: e.target.value })
                          }
                        />
                      </div>
                    ) : null}
                    {it.muestraAncho ? (
                      <div className="space-y-1">
                        <Label className={resaltado ? "text-xs" : "text-[10px]"}>Ancho (m)</Label>
                        <Input
                          className={claseCampo}
                          inputMode="decimal"
                          value={it.anchoM}
                          onChange={(e) =>
                            onChangeItem(it.itemKey, it.ordenKey, { anchoM: e.target.value })
                          }
                        />
                      </div>
                    ) : null}
                    <div className="space-y-1">
                      <Label className={resaltado ? "text-xs" : "text-[10px]"}>
                        {it.unidad === "M2" && it.modoIngreso === "manual" ? "m²" : "Cantidad"}
                      </Label>
                      <Input
                        className={claseCampo}
                        inputMode="decimal"
                        value={it.cantidad}
                        onChange={(e) =>
                          onChangeItem(it.itemKey, it.ordenKey, { cantidad: e.target.value })
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}
            </section>
          ))}

          <div className="space-y-1">
            <Label className={resaltado ? "text-xs" : "text-[10px]"}>Notas técnicas (opcional)</Label>
            <Textarea
              rows={2}
              className={cn("resize-none text-xs", resaltado && "border-foreground/60")}
              placeholder="Diferencias en obra, columnas, cortes en L…"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
            />
          </div>

          <div
            className={cn(
              "space-y-3",
              resaltado && "sticky bottom-0 -mx-4 -mb-4 rounded-b-xl border-t border-border bg-card p-4",
            )}
          >
            <div className="grid grid-cols-2 items-end gap-3 tabular-nums">
              <div>
                <p className="text-[11px] text-muted-foreground">Importe cotizado</p>
                <p className={cn("text-muted-foreground", resaltado ? "text-base" : "text-xs")}>
                  {formatMonto(totalVenta, moneda)}
                </p>
              </div>
              <div className="text-right" aria-live="polite">
                <p className="text-[11px] text-muted-foreground">Importe vigente</p>
                <p className={cn("font-bold text-foreground", resaltado ? "text-xl" : "text-sm")}>
                  {incompleta ? "—" : formatMonto(totalEnVivo, moneda)}
                </p>
              </div>
            </div>
            {incompleta ? (
              <p className="text-xs font-medium text-rose-700 dark:text-rose-300">Falta completar una medida.</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={resaltado ? "accent" : "default"}
                size={resaltado ? "default" : "sm"}
                className={resaltado ? "h-12 flex-1 gap-2 text-base font-semibold" : undefined}
                disabled={saving || incompleta}
                onClick={() => void onConfirmar()}
              >
                {resaltado ? <CircleCheck className="h-5 w-5" aria-hidden /> : null}
                Confirmar medidas
              </Button>
              {confirmadas ? (
                <Button
                  type="button"
                  size={resaltado ? "default" : "sm"}
                  variant="ghost"
                  className={resaltado ? "h-12" : undefined}
                  disabled={saving}
                  // Se descartan los cambios: vuelve a lo guardado.
                  onClick={() => void cargar()}
                >
                  Cancelar
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {grupos.map((grupo) => (
            <div
              key={grupo.ordenKey}
              className="overflow-hidden rounded-md border border-border/70 bg-background"
            >
              <p className="border-b border-border/60 bg-muted/40 px-3 py-1.5 text-[11px] font-semibold text-foreground">
                {grupo.ordenTitulo}
              </p>
              <div className="grid grid-cols-[1fr_auto_4rem] gap-x-4 px-3 py-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                <span>Pieza</span>
                <span>Medidas</span>
                <span className="text-right">m²</span>
              </div>
              <ul>
                {grupo.items.map((it) => (
                  <li
                    key={`${it.ordenKey}-${it.itemKey}`}
                    className="grid grid-cols-[1fr_auto_4rem] items-baseline gap-x-4 border-t border-border/40 px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 truncate font-medium text-foreground">
                      {it.articuloLabel}
                    </span>
                    <span className="tabular-nums text-foreground">{medidasItemTexto(it)}</span>
                    <span className="text-right tabular-nums font-medium text-foreground">
                      {it.m2Approx > 0 ? formatMetraje(it.m2Approx) : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {notas ? (
            <p className="text-xs text-muted-foreground">
              Notas: <span className="text-foreground">{notas}</span>
            </p>
          ) : null}
          <Button type="button" size="sm" variant="outline" onClick={() => setEditando(true)}>
            Editar medidas
          </Button>
        </div>
      )}
    </div>
  );
}
