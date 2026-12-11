"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { MaterialWizardRow } from "@/types/material-catalog";
import type { PlanchaBuscadorRow } from "@/lib/stock-api";
import type { SobranteSugerido } from "@/lib/plan-corte";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { OtUbicacionYPlano } from "./OtUbicacionYPlano";
import { BuscadorMaterial } from "./fields";
import { PlanCorteOtBanner } from "@/components/presupuesto/PlanCorteOtBanner";
import {
  TIPOS_COLOCACION,
  type LineaItemOT,
  type OrdenTrabajoWizard,
} from "./types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type StepOrdenesProps = {
  catalogoCargando: boolean;
  ordenes: OrdenTrabajoWizard[];
  materials: MaterialWizardRow[];
  planchas?: PlanchaBuscadorRow[];
  materialesCargando?: boolean;
  monedaMaterial?: "ars" | "usd";
  patchOrden: (key: string, patch: Partial<OrdenTrabajoWizard>) => void;
  addOrdenTrabajo: () => void;
  removeOrdenTrabajo: (key: string) => void;
  addItem: (otKey: string) => void;
  renderLineaCells: (
    ot: OrdenTrabajoWizard,
    line: LineaItemOT,
    index: number,
  ) => ReactNode;
  /** Si true, la ubicación se carga en la cabecera y no se repite por OT. */
  ocultarUbicacion?: boolean;
  planCorteLoading?: boolean;
  /** Por OT: sobrante de otro trabajo que sirve para sus piezas. */
  sobrantes?: Record<string, SobranteSugerido>;
  onUsarSobrante?: (otKey: string) => void;
  /** Sin tarjeta ni encabezado propio (cuando va dentro de un paso). */
  sinMarco?: boolean;
  /** keys de OTs a marcar en rojo por falta de nombre o de material. */
  titulosFaltantes?: Set<string>;
  materialesFaltantes?: Set<string>;
};

export function resumenArticulos(ordenes: OrdenTrabajoWizard[]): string {
  const totalSubItems = ordenes.reduce((acc, ot) => acc + ot.items.length, 0);
  const nArt = ordenes.length;
  return `${nArt} artículo${nArt === 1 ? "" : "s"} · ${totalSubItems} sub-ítem${totalSubItems === 1 ? "" : "s"}`;
}

export function StepOrdenes({
  catalogoCargando,
  ordenes,
  materials,
  planchas = [],
  materialesCargando = false,
  monedaMaterial = "ars",
  patchOrden,
  addOrdenTrabajo,
  removeOrdenTrabajo,
  addItem,
  renderLineaCells,
  ocultarUbicacion = false,
  planCorteLoading = false,
  sobrantes,
  onUsarSobrante,
  sinMarco = false,
  titulosFaltantes,
  materialesFaltantes,
}: StepOrdenesProps) {
  const articulosLabel = resumenArticulos(ordenes);

  return (
    <div className="space-y-6">
      {ocultarUbicacion
        ? null
        : ordenes.map((ot, idx) => (
            <div key={`${ot.key}-ubicacion`} className="space-y-2">
              {ordenes.length > 1 ? (
                <p className="text-xs font-medium text-muted-foreground">
                  OT {idx + 1}
                  {ot.titulo.trim() ? ` · ${ot.titulo.trim()}` : ""}
                </p>
              ) : null}
              <OtUbicacionYPlano ot={ot} patchOrden={patchOrden} />
            </div>
          ))}

      {catalogoCargando ? (
        <p className="text-sm text-muted-foreground border-b border-dashed border-border/80 pb-3">
          Cargando materiales…
        </p>
      ) : null}

      <section
        className={cn(
          !sinMarco && "overflow-hidden rounded-2xl border border-border bg-card shadow-sm",
        )}
      >
        {sinMarco ? null : (
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b border-border/70 px-4 py-3 sm:px-5">
            <h3 className="text-sm font-semibold text-foreground">Artículos</h3>
            <span className="text-xs text-muted-foreground">{articulosLabel}</span>
          </div>
        )}
        <div className={cn("space-y-4", !sinMarco && "px-4 py-4 sm:px-5")}>
          <div className="space-y-3">
            {ordenes.map((ot, idx) => {
              return (
                <section
                  key={ot.key}
                  className="min-w-0 scroll-mt-2 overflow-hidden rounded-xl border border-border bg-card shadow-sm"
                >
                  <Collapsible
                    open={ot.panelExpandido}
                    onOpenChange={(open) => patchOrden(ot.key, { panelExpandido: open })}
                  >
                    <div className="flex min-w-0 items-center gap-2 border-b border-border/70 bg-card px-3 py-2 text-foreground">
                      <CollapsibleTrigger asChild>
                        <button
                          type="button"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                          aria-label={ot.panelExpandido ? "Contraer artículo" : "Desplegar artículo"}
                        >
                          <ChevronDown
                            className={cn(
                              "h-4 w-4 transition-transform duration-200",
                              ot.panelExpandido && "rotate-180",
                            )}
                            aria-hidden
                          />
                        </button>
                      </CollapsibleTrigger>
                      <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        OT {idx + 1}
                      </span>
                      <Input
                        id={`${ot.key}-titulo`}
                        aria-invalid={titulosFaltantes?.has(ot.key) || undefined}
                        className={cn(
                          "h-8 min-w-0 flex-1 border-border bg-background px-2.5 text-sm font-medium text-foreground shadow-sm placeholder:font-normal placeholder:text-muted-foreground/60 focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/15",
                          titulosFaltantes?.has(ot.key) &&
                            "ring-2 ring-red-400 placeholder:text-red-400 focus-visible:ring-red-400 aria-invalid:ring-red-400",
                        )}
                        placeholder="Nombre *"
                        value={ot.titulo}
                        onChange={(e) => patchOrden(ot.key, { titulo: e.target.value })}
                      />
                      <div
                        className={cn(
                          "rounded-md",
                          materialesFaltantes?.has(ot.key) && "ring-2 ring-red-400",
                        )}
                      >
                      <BuscadorMaterial
                        materials={materials.filter(
                          (m) => m.uso !== "producto" || m.id === ot.materialId,
                        )}
                        planchas={planchas}
                        value={ot.materialId}
                        chapaSugeridaId={ot.chapaSugeridaId}
                        textoLibre={ot.materialLibre ?? ""}
                        loading={materialesCargando}
                        moneda={monedaMaterial}
                        soloTextoLibre={ot.piedraDelCliente === true}
                        onChange={(next) =>
                          patchOrden(ot.key, {
                            materialId: next.materialId,
                            materialLibre: next.materialLibre,
                            chapaSugeridaId: next.chapaSugeridaId,
                            chapaSugeridaBulto: next.chapaSugeridaBulto,
                            chapaSugeridaLabel: next.chapaSugeridaLabel,
                            planCorte: null,
                          })
                        }
                      />
                      </div>
                      {ordenes.length > 1 ? (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:bg-muted hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeOrdenTrabajo(ot.key);
                          }}
                          aria-label="Quitar artículo"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : null}
                    </div>

                    <CollapsibleContent>
                      <div className="bg-card">
                        <div className="overflow-x-auto">
                          <Table compacta className="text-xs min-w-[58rem]">
                            <TableHeader>
                              <TableRow className="border-b border-border/60 bg-muted/45 hover:bg-muted/45 [&_th]:h-8 [&_th]:py-1.5 [&_th]:text-[10px] [&_th]:font-medium [&_th]:text-muted-foreground [&_th]:uppercase [&_th]:tracking-wide first:[&_th]:pl-3 last:[&_th]:pr-3">
                                <TableHead className="w-8 whitespace-nowrap">#</TableHead>
                                <TableHead className="w-72 min-w-72">Sub-item</TableHead>
                                <TableHead className="whitespace-nowrap">Largo</TableHead>
                                <TableHead className="whitespace-nowrap">Ancho</TableHead>
                                <TableHead className="whitespace-nowrap">m² / Cant</TableHead>
                                <TableHead className="whitespace-nowrap">Unid.</TableHead>
                                <TableHead>Desp</TableHead>
                                <TableHead className="whitespace-nowrap">Precio</TableHead>
                                <TableHead className="text-right">Subtotal</TableHead>
                                <TableHead className="w-12 p-1.5 text-center">
                                  <span className="sr-only">Quitar</span>
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {ot.items.length === 0 ? (
                                <TableRow className="hover:bg-transparent bg-muted/10">
                                  <TableCell colSpan={10} className="py-6 px-4 text-center">
                                    <p className="text-sm text-muted-foreground">Todavía no hay sub-ítems</p>
                                  </TableCell>
                                </TableRow>
                              ) : (
                                ot.items.map((line, lineIdx) =>
                                  renderLineaCells(ot, line, lineIdx),
                                )
                              )}
                            </TableBody>
                          </Table>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/40 bg-muted/10 px-3 py-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 gap-1.5 px-1.5 text-foreground hover:bg-muted hover:text-foreground"
                            onClick={() => addItem(ot.key)}
                          >
                            <Plus className="h-3.5 w-3.5 text-accent" />
                            Agregar sub-ítem
                          </Button>
                          {ot.items.length > 0 || ot.llevaBacha ? (
                            <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                              <Checkbox
                                id={`${ot.key}-lleva-bacha`}
                                checked={ot.llevaBacha}
                                onCheckedChange={(c) =>
                                  patchOrden(ot.key, { llevaBacha: Boolean(c) })
                                }
                              />
                              Lleva bacha
                            </label>
                          ) : null}
                        </div>

                        <PlanCorteOtBanner
                          plan={ot.planCorte ?? null}
                          loading={planCorteLoading}
                          materialNombre={
                            materials.find((m) => m.id === ot.materialId)?.name ??
                            ot.materialLibre ??
                            ""
                          }
                          piedraDelCliente={ot.piedraDelCliente === true}
                          sobrante={sobrantes?.[ot.key] ?? null}
                          onUsarSobrante={() => onUsarSobrante?.(ot.key)}
                        />

                        {ot.llevaBacha ? (
                          <div className="grid grid-cols-1 gap-3 border-t border-border/40 px-3 py-3 sm:grid-cols-2">
                            <p className="text-sm font-medium text-foreground sm:col-span-2">Bacha</p>
                            <div className="min-w-0 space-y-1.5">
                              <Label className="text-xs font-medium">Cómo se coloca</Label>
                              <Select
                                value={ot.tipoColocacion}
                                onValueChange={(v) =>
                                  patchOrden(ot.key, {
                                    tipoColocacion: v as OrdenTrabajoWizard["tipoColocacion"],
                                  })
                                }
                              >
                                <SelectTrigger className="h-9 w-full">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {TIPOS_COLOCACION.map((t) => (
                                    <SelectItem key={t.value} value={t.value}>
                                      {t.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="min-w-0 space-y-1.5">
                              <Label className="text-xs font-medium">Quién la pone</Label>
                              <Select
                                value={ot.bachaOrigen}
                                onValueChange={(v) =>
                                  patchOrden(ot.key, {
                                    bachaOrigen: v === "cliente" ? "cliente" : "propia",
                                  })
                                }
                              >
                                <SelectTrigger className="h-9 w-full">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="propia">Bacha nuestra</SelectItem>
                                  <SelectItem value="cliente">Bacha del cliente</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                </section>
              );
            })}
            <div className="flex justify-end pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="gap-1.5 text-foreground hover:bg-muted hover:text-foreground"
                onClick={addOrdenTrabajo}
              >
                <Plus className="h-4 w-4 shrink-0 text-accent" aria-hidden />
                Agregar artículo
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
