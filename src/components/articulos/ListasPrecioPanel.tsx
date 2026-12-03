"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  dialogFormClassName,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { MaterialPiedraSheet } from "@/components/articulos/MaterialPiedraSheet";
import {
  createListaPrecio,
  fetchListasPrecioTodas,
  fetchMaterialesPreciosDeLista,
  updateListaPrecio,
  type ListaPrecioUpsertInput,
  type PrecioListaMaterialRow,
} from "@/lib/articulos-api";
import { queryKeys } from "@/lib/query-client";
import { datosOError, useListaEnCache } from "@/hooks/useListaEnCache";

const SIN_LISTAS: ListaPrecioRow[] = [];
const SIN_FILAS: PrecioListaMaterialRow[] = [];
import type { ListaPrecioRow } from "@/types/articulos";

function emptyLista(): ListaPrecioUpsertInput {
  return {
    codigo: "",
    label: "",
    moneda: "ars",
    descripcion: "",
    activa: true,
    sort_order: 0,
  };
}

export function ListasPrecioPanel() {
  const {
    datos: listas,
    cargando: cargandoListas,
    recargar: recargarListas,
  } = useListaEnCache({
    queryKey: queryKeys.listasPrecio,
    queryFn: async () => datosOError(await fetchListasPrecioTodas()) ?? SIN_LISTAS,
    vacio: SIN_LISTAS,
  });
  const [listaId, setListaId] = useState<string | null>(null);
  const {
    datos: filas,
    cargando: cargandoFilas,
    recargar: recargarFilas,
  } = useListaEnCache({
    queryKey: queryKeys.listaPrecioFilas(listaId ?? ""),
    queryFn: async () =>
      datosOError(await fetchMaterialesPreciosDeLista(listaId as string)) ?? SIN_FILAS,
    vacio: SIN_FILAS,
    enabled: listaId != null,
  });
  const [piedraId, setPiedraId] = useState<string | null>(null);
  const [piedraAbierta, setPiedraAbierta] = useState(false);

  const [dialogAbierto, setDialogAbierto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [draftLista, setDraftLista] = useState<ListaPrecioUpsertInput>(emptyLista);
  const [guardandoLista, setGuardandoLista] = useState(false);

  const listaActiva = useMemo(
    () => listas.find((l) => l.id === listaId) ?? null,
    [listas, listaId],
  );

  // Si no hay lista elegida (o la elegida ya no existe), se toma la primera.
  useEffect(() => {
    setListaId((prev) => {
      if (prev && listas.some((r) => r.id === prev)) return prev;
      return listas[0]?.id ?? null;
    });
  }, [listas]);


  const abrirNuevaLista = () => {
    setEditandoId(null);
    setDraftLista({
      ...emptyLista(),
      sort_order: listas.length,
    });
    setDialogAbierto(true);
  };

  const abrirEditarLista = (l: ListaPrecioRow) => {
    setEditandoId(l.id);
    setDraftLista({
      codigo: l.codigo,
      label: l.label,
      moneda: l.moneda,
      descripcion: l.descripcion ?? "",
      activa: l.activa !== false,
      sort_order: l.sort_order,
    });
    setDialogAbierto(true);
  };

  const guardarLista = async () => {
    if (!draftLista.codigo.trim() || !draftLista.label.trim()) {
      toast.error("Completá código y nombre de la lista.");
      return;
    }
    setGuardandoLista(true);
    try {
      if (editandoId) {
        const { error } = await updateListaPrecio(editandoId, draftLista);
        if (error) {
          toast.error(error.message);
          return;
        }
        toast.success("Lista actualizada.");
      } else {
        const { data, error } = await createListaPrecio(draftLista);
        if (error) {
          toast.error(error.message);
          return;
        }
        toast.success("Lista creada.");
        if (data) setListaId(data.id);
      }
      setDialogAbierto(false);
      await recargarListas();
    } finally {
      setGuardandoLista(false);
    }
  };

  const abrirPiedra = (materialId: string) => {
    setPiedraId(materialId);
    setPiedraAbierta(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1 min-w-0 flex-1 sm:max-w-sm">
          <Label className="text-xs">Lista</Label>
          <div className="flex gap-2">
            <Select
              value={listaId ?? undefined}
              onValueChange={setListaId}
              disabled={cargandoListas || listas.length === 0}
            >
              <SelectTrigger className="h-9 text-sm">
                <SelectValue placeholder={cargandoListas ? "Cargando…" : "Elegí una lista"} />
              </SelectTrigger>
              <SelectContent>
                {listas.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.label}
                    {l.activa === false ? " (inactiva)" : ""}
                    {" · "}
                    {l.moneda.toUpperCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {listaActiva ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                aria-label="Editar lista"
                onClick={() => abrirEditarLista(listaActiva)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
        </div>
        <Button type="button" className="h-9 gap-1.5" onClick={abrirNuevaLista}>
          <Plus className="h-4 w-4" />
          Nueva lista
        </Button>
      </div>

      {listaActiva ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{listaActiva.label}</span>
          <Badge variant="outline" className="text-[11px] tabular-nums">
            {listaActiva.moneda.toUpperCase()}
          </Badge>
          {listaActiva.activa === false ? (
            <Badge variant="outline" className="text-[11px] border-amber-300 text-amber-900">
              Inactiva
            </Badge>
          ) : null}
          {listaActiva.descripcion ? (
            <span className="text-xs">{listaActiva.descripcion}</span>
          ) : null}
        </div>
      ) : null}

      {cargandoListas ? (
        <div className="rounded-lg border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
          Cargando listas…
        </div>
      ) : !listaId ? (
        <div className="rounded-lg border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
          Creá una lista de precios para mármoles, planchas y bachas.
        </div>
      ) : cargandoFilas ? (
        <div className="rounded-lg border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
          Cargando precios…
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Material</TableHead>
                <TableHead className="w-44 text-right">
                  Precio por m² ({listaActiva?.moneda.toUpperCase()})
                </TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filas.map((f) => (
                <TableRow
                  key={f.material_id}
                  className="cursor-pointer"
                  onClick={() => abrirPiedra(f.material_id)}
                >
                  <TableCell className="tabular-nums">{f.codigo ?? "—"}</TableCell>
                  <TableCell className="font-medium">{f.name}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {f.precio != null ? (
                      f.precio.toLocaleString("es-AR", { maximumFractionDigits: 2 })
                    ) : f.uso === "producto" ? (
                      <span className="text-xs text-muted-foreground">Producto · se vende como artículo</span>
                    ) : (
                      <Badge variant="outline" className="border-amber-300 text-[11px] text-amber-900">
                        Sin precio
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <ChevronRight className="h-4 w-4" aria-hidden />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <MaterialPiedraSheet
        materialId={piedraId}
        open={piedraAbierta}
        onOpenChange={setPiedraAbierta}
        onPreciosChanged={() => {
          if (listaId) void recargarFilas();
        }}
      />

      <Dialog open={dialogAbierto} onOpenChange={(o) => !o && setDialogAbierto(false)}>
        <DialogContent className={dialogFormClassName} showCloseButton>
          <DialogHeader>
            <DialogTitle>{editandoId ? "Editar lista" : "Nueva lista de precios"}</DialogTitle>
            <DialogDescription>
              Las listas (General, Contado, etc.) definen el precio de mármoles, planchas y bachas.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Código</Label>
                <Input
                  className="h-9 text-sm"
                  value={draftLista.codigo}
                  onChange={(e) =>
                    setDraftLista((d) => ({ ...d, codigo: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Moneda</Label>
                <Select
                  value={draftLista.moneda}
                  onValueChange={(v) =>
                    setDraftLista((d) => ({ ...d, moneda: v as "ars" | "usd" }))
                  }
                >
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="usd">USD</SelectItem>
                    <SelectItem value="ars">ARS</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Nombre</Label>
              <Input
                className="h-9 text-sm"
                value={draftLista.label}
                onChange={(e) =>
                  setDraftLista((d) => ({ ...d, label: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Descripción</Label>
              <Input
                className="h-9 text-sm"
                value={draftLista.descripcion ?? ""}
                onChange={(e) =>
                  setDraftLista((d) => ({ ...d, descripcion: e.target.value }))
                }
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
              <div>
                <Label className="text-xs">Activa</Label>
                <p className="text-[11px] text-muted-foreground">
                  Si está off, no se ofrece al armar presupuestos.
                </p>
              </div>
              <Switch
                checked={draftLista.activa !== false}
                onCheckedChange={(v) => setDraftLista((d) => ({ ...d, activa: v }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogAbierto(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={guardandoLista}
              onClick={() => void guardarLista()}
            >
              {guardandoLista ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
