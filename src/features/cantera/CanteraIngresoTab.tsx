"use client";

import { useEffect, useState } from "react";
import { formatFechaCorta } from "@/components/produccion/ot-ui";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import type { InventoryLoteListItem } from "@/lib/cantera-stock-api";
import type { MaterialOption } from "@/lib/stock-api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FechaInput } from "@/components/ui/fecha-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCanteraProcesamientos } from "@/features/cantera/useCanteraProcesamientos";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

type CanteraLotesYProcesarProps = {
  lotes: InventoryLoteListItem[];
  loading: boolean;
};

function pctConsumed(initial: number, remaining: number) {
  if (initial <= 0) return 0;
  return Math.round(((initial - remaining) / initial) * 100);
}

export function CanteraLotesYProcesar({
  lotes,
  loading,
}: CanteraLotesYProcesarProps) {

  return (
    <div className="space-y-6">
      {/* Tabla de lotes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Lotes</CardTitle>
          <p className="text-sm text-muted-foreground">
            {loading ? "Cargando…" : `${lotes.length} lote(s) registrado(s)`}
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Material</TableHead>
                  <TableHead className="text-right">kg inicial</TableHead>
                  <TableHead className="text-right">kg restante</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Proveedor</TableHead>
                  <TableHead>Ref.</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!lotes.length ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-12">
                      {loading ? "Cargando lotes…" : "Aún no hay ingresos. Usá el botón \"Nuevo ingreso\" para empezar."}
                    </TableCell>
                  </TableRow>
                ) : (
                  lotes.map((l) => {
                    const pct = pctConsumed(l.qty_kg_initial, l.qty_kg_remaining);
                    const agotado = l.qty_kg_remaining <= 0;
                    return (
                      <TableRow key={l.id}>
                        <TableCell className="whitespace-nowrap tabular-nums">{formatFechaCorta(l.issue_date)}</TableCell>
                        <TableCell className="max-w-[14rem] truncate font-medium">
                          {l.material_name ?? l.material_id.slice(0, 8)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {l.qty_kg_initial.toLocaleString("es-AR", { maximumFractionDigits: 1 })}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-medium">
                          {l.qty_kg_remaining.toLocaleString("es-AR", { maximumFractionDigits: 1 })}
                        </TableCell>
                        <TableCell>
                          {agotado ? (
                            <Badge variant="soft">Agotado</Badge>
                          ) : pct > 50 ? (
                            <Badge variant="warning">{pct}% usado</Badge>
                          ) : (
                            <Badge variant="success">Disponible</Badge>
                          )}
                        </TableCell>
                        <TableCell className="truncate max-w-[10rem]">
                          {l.supplier_name ?? "—"}
                        </TableCell>
                        <TableCell className="truncate max-w-[10rem]">
                          {l.receipt_ref ?? "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/** Hora (hh:mm) en que se cargó el procesamiento. */
function horaDe(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/** Procesamientos recientes en un panel lateral; se cargan cada vez que se abre. */
export function CanteraProcesamientosSheet({
  open,
  onOpenChange,
  materiales,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Piedras para el filtro de material. */
  materiales: MaterialOption[];
}) {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [materialId, setMaterialId] = useState("");
  const hayFiltros = Boolean(desde || hasta || materialId);
  const { procesamientos, loading } = useCanteraProcesamientos(open, { desde, hasta, materialId });

  // Cada vez que se abre, arranca sin filtros.
  useEffect(() => {
    if (open) {
      setDesde("");
      setHasta("");
      setMaterialId("");
    }
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        <SheetHeader className="border-b border-border p-5 text-left">
          <SheetTitle className="text-lg">Procesamientos recientes</SheetTitle>
          <SheetDescription>
            {loading ? "Cargando…" : `${procesamientos.length} registro(s)`}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
          <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[9.5rem_9.5rem_1fr_auto]">
            <div className="space-y-1">
              <Label className="text-xs">Desde</Label>
              <FechaInput className="h-9 w-full text-sm" value={desde} onChange={setDesde} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Hasta</Label>
              <FechaInput className="h-9 w-full text-sm" value={hasta} onChange={setHasta} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Material</Label>
              <Select
                value={materialId || "__todos__"}
                onValueChange={(v) => setMaterialId(v === "__todos__" ? "" : v)}
              >
                <SelectTrigger className="h-9 w-full text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__todos__">Todos</SelectItem>
                  {materiales.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              variant="ghost"
              className="h-9 text-sm"
              disabled={!hayFiltros}
              onClick={() => {
                setDesde("");
                setHasta("");
                setMaterialId("");
              }}
            >
              Limpiar
            </Button>
          </div>
          <div className="overflow-x-auto rounded-md border border-border bg-card shadow-xs">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Material bruto</TableHead>
                  <TableHead className="text-right">kg consumidos</TableHead>
                  <TableHead>Productos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!procesamientos.length ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground py-12">
                      {loading
                        ? "Cargando…"
                        : hayFiltros
                          ? "No hay procesamientos con estos filtros."
                          : 'Aún no hay procesamientos. Usá el botón "Procesar" para registrar uno.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  procesamientos.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {formatFechaCorta(p.issue_date)}
                        <span className="ml-1.5 text-muted-foreground">{horaDe(p.created_at)}</span>
                      </TableCell>
                      <TableCell className="max-w-[10rem] truncate">
                        {p.material_bruto_name ?? p.material_bruto_id.slice(0, 8)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {p.qty_kg_consumidos.toLocaleString("es-AR", { maximumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="min-w-[10rem] whitespace-normal">
                        {p.lineas.length === 0
                          ? "—"
                          : p.lineas
                              .map(
                                (ln) =>
                                  `${ln.material_producto_name ?? ln.material_producto_id.slice(0, 6)}: ${ln.cantidad.toLocaleString("es-AR", { maximumFractionDigits: 2 })} ${ln.unit}`,
                              )
                              .join(" · ")}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
