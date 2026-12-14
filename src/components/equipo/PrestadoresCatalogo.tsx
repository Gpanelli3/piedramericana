"use client";

import { useEffect, useMemo, useState } from "react";
import { Banknote, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FechaInput } from "@/components/ui/fecha-input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Dato, Seccion, Tarjeta, Vacio } from "@/components/equipo/ficha-ui";
import {
  Dialog,
  DialogClose,
  DialogContent,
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import {
  createPagoPrestador,
  createPrestador,
  deletePagoPrestador,
  etiquetaRubroPrestador,
  listPagosPrestadores,
  listPrestadores,
  PRESTADOR_RUBROS,
  updatePrestador,
  type PagoPrestadorConNombre,
  type PrestadorRow,
} from "@/lib/prestadores-api";
import { formatFechaIso, formatPesos, hoyIso, parseMonto } from "@/lib/sueldos-calculos";
import type { PrestadorRubro } from "@/types/database";
import { queryKeys } from "@/lib/query-client";
import { datosOError, useListaEnCache } from "@/hooks/useListaEnCache";

const SIN_PRESTADORES: PrestadorRow[] = [];
const SIN_PAGOS: PagoPrestadorConNombre[] = [];

export function PrestadoresCatalogo() {
  const { user } = useAuth();
  const prestadoresQ = useListaEnCache({
    queryKey: queryKeys.prestadoresLista,
    queryFn: async () => datosOError(await listPrestadores()),
    vacio: SIN_PRESTADORES,
  });
  const pagosQ = useListaEnCache({
    queryKey: queryKeys.prestadoresPagos,
    queryFn: async () => datosOError(await listPagosPrestadores()),
    vacio: SIN_PAGOS,
  });
  const prestadores = prestadoresQ.datos;
  const setPrestadores = prestadoresQ.setDatos;
  const pagos = pagosQ.datos;
  const setPagos = pagosQ.setDatos;
  const cargando = prestadoresQ.cargando || pagosQ.cargando;
  const [formAbierto, setFormAbierto] = useState(false);
  const [editando, setEditando] = useState<PrestadorRow | null>(null);
  const [pagoAbierto, setPagoAbierto] = useState(false);
  const [pagoPara, setPagoPara] = useState<string | null>(null);
  const [fichaId, setFichaId] = useState<string | null>(null);
  const [aBorrar, setABorrar] = useState<PagoPrestadorConNombre | null>(null);
  const [borrando, setBorrando] = useState(false);

  const ficha = prestadores.find((p) => p.id === fichaId) ?? null;

  // Último pago de cada uno (los pagos vienen ordenados del más nuevo al más viejo).
  const ultimoPago = useMemo(() => {
    const m = new Map<string, PagoPrestadorConNombre>();
    for (const r of pagos) if (!m.has(r.prestador_id)) m.set(r.prestador_id, r);
    return m;
  }, [pagos]);

  const ordenados = useMemo(
    () =>
      [...prestadores].sort((a, b) => {
        if (a.activo !== b.activo) return a.activo ? -1 : 1;
        return a.nombre.localeCompare(b.nombre, "es");
      }),
    [prestadores],
  );

  const abrirPago = (prestadorId: string | null) => {
    setPagoPara(prestadorId);
    setPagoAbierto(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Contador, redes y otros que no están en nómina. El pago sale en Finanzas.
        </p>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-9 gap-1.5"
            data-guia="registrar-pago"
            disabled={prestadores.every((p) => !p.activo)}
            onClick={() => abrirPago(null)}
          >
            <Banknote className="h-4 w-4" />
            Registrar pago
          </Button>
          <Button
            type="button"
            className="h-9 gap-1.5"
            data-guia="accion-principal"
            onClick={() => {
              setEditando(null);
              setFormAbierto(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Alta
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Rubro</TableHead>
              <TableHead className="hidden md:table-cell">Contacto</TableHead>
              <TableHead className="text-right">Último pago</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cargando ? (
              <TableRow>
                <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                  Cargando…
                </TableCell>
              </TableRow>
            ) : ordenados.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                  Cargá al contador, a quien lleva las redes, etc.
                </TableCell>
              </TableRow>
            ) : (
              ordenados.map((p) => {
                const ultimo = ultimoPago.get(p.id);
                return (
                  <TableRow
                    key={p.id}
                    className={`cursor-pointer ${p.activo ? "" : "opacity-50"}`}
                    onClick={() => setFichaId(p.id)}
                  >
                    <TableCell className="font-medium">{p.nombre}</TableCell>
                    <TableCell>{etiquetaRubroPrestador(p.rubro)}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {p.telefono || p.email || "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {ultimo ? (
                        <>
                          {montoPago(ultimo)}
                          <span className="block text-[11px] text-muted-foreground">
                            {formatFechaIso(ultimo.fecha)}
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <PrestadorFichaSheet
        prestador={ficha}
        pagos={ficha ? pagos.filter((r) => r.prestador_id === ficha.id) : []}
        open={Boolean(ficha)}
        onOpenChange={(o) => {
          if (!o) setFichaId(null);
        }}
        onRegistrarPago={() => ficha && abrirPago(ficha.id)}
        onBorrarPago={setABorrar}
        onEditar={() => {
          setEditando(ficha);
          setFormAbierto(true);
        }}
      />
      <PrestadorFormDialog
        open={formAbierto}
        onOpenChange={setFormAbierto}
        prestador={editando}
        onSaved={(row) => {
          setPrestadores((prev) => {
            const sin = prev.filter((p) => p.id !== row.id);
            return [row, ...sin];
          });
        }}
      />
      <PagoPrestadorDialog
        open={pagoAbierto}
        onOpenChange={setPagoAbierto}
        prestadores={prestadores.filter((p) => p.activo)}
        prestadorIdInicial={pagoPara}
        createdBy={user?.id ?? null}
        onSaved={(row) => setPagos((prev) => [row, ...prev])}
      />
      <AlertDialog open={Boolean(aBorrar)} onOpenChange={(o) => !o && setABorrar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Borrar este pago?</AlertDialogTitle>
            <AlertDialogDescription>También se saca el movimiento de finanzas.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={borrando}
              onClick={() => {
                if (!aBorrar) return;
                setBorrando(true);
                void deletePagoPrestador(aBorrar.id).then((res) => {
                  setBorrando(false);
                  if (res.error) {
                    toast.error(res.error.message);
                    return;
                  }
                  setPagos((prev) => prev.filter((p) => p.id !== aBorrar.id));
                  setABorrar(null);
                  toast.success("Pago eliminado.");
                });
              }}
            >
              Borrar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function montoPago(r: Pick<PagoPrestadorConNombre, "moneda" | "monto">): string {
  return r.moneda === "usd" ? `USD ${r.monto.toLocaleString("es-AR")}` : formatPesos(r.monto);
}

function PrestadorFichaSheet({
  prestador,
  pagos,
  open,
  onOpenChange,
  onRegistrarPago,
  onBorrarPago,
  onEditar,
}: {
  prestador: PrestadorRow | null;
  pagos: PagoPrestadorConNombre[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRegistrarPago: () => void;
  onBorrarPago: (r: PagoPrestadorConNombre) => void;
  onEditar: () => void;
}) {
  const totalArs = pagos.filter((r) => r.moneda !== "usd").reduce((s, r) => s + r.monto, 0);
  const totalUsd = pagos.filter((r) => r.moneda === "usd").reduce((s, r) => s + r.monto, 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        {prestador && (
          <>
            <SheetHeader className="border-b border-border p-5 text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <SheetTitle className="truncate text-lg">{prestador.nombre}</SheetTitle>
                  <SheetDescription>
                    {etiquetaRubroPrestador(prestador.rubro)} · {prestador.activo ? "Activo" : "Inactivo"}
                  </SheetDescription>
                </div>
                <Badge variant={prestador.activo ? "success" : "outline"} className="shrink-0">
                  {prestador.activo ? "Activo" : "Inactivo"}
                </Badge>
              </div>
            </SheetHeader>

            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              <Seccion titulo="Datos">
                <Tarjeta>
                  <Dato label="Rubro" value={etiquetaRubroPrestador(prestador.rubro)} />
                  <Dato label="CUIT" value={prestador.cuit || "—"} />
                  <Dato label="Teléfono" value={prestador.telefono || "—"} />
                  <Dato label="Email" value={prestador.email || "—"} />
                </Tarjeta>
              </Seccion>

              <Separator />

              <Seccion
                titulo={`Pagos (${pagos.length})`}
                accion={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 text-xs"
                    disabled={!prestador.activo}
                    onClick={onRegistrarPago}
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    Registrar pago
                  </Button>
                }
              >
                {pagos.length === 0 ? (
                  <Vacio>Todavía no hay pagos.</Vacio>
                ) : (
                  <>
                    <Tarjeta>
                      <Dato
                        label="Total pagado"
                        value={
                          totalUsd > 0
                            ? `${formatPesos(totalArs)} · USD ${totalUsd.toLocaleString("es-AR")}`
                            : formatPesos(totalArs)
                        }
                      />
                    </Tarjeta>
                    <ul className="space-y-2">
                      {pagos.map((r) => (
                        <li
                          key={r.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm shadow-xs"
                        >
                          <span className="min-w-0">
                            <span className="tabular-nums">{formatFechaIso(r.fecha)}</span>
                            {r.descripcion ? (
                              <span className="block truncate text-xs text-muted-foreground">{r.descripcion}</span>
                            ) : null}
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            <span className="font-medium tabular-nums">{montoPago(r)}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              title="Borrar pago"
                              onClick={() => onBorrarPago(r)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Seccion>
            </div>

            <div className="flex justify-end gap-2 border-t border-border p-4">
              <Button type="button" variant="outline" className="gap-1.5" onClick={onEditar}>
                <Pencil className="h-4 w-4" />
                Editar datos
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function PrestadorFormDialog({
  open,
  onOpenChange,
  prestador,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  prestador: PrestadorRow | null;
  onSaved: (row: PrestadorRow) => void;
}) {
  const [nombre, setNombre] = useState("");
  const [rubro, setRubro] = useState<PrestadorRubro>("otro");
  const [cuit, setCuit] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [activo, setActivo] = useState(true);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNombre(prestador?.nombre ?? "");
    setRubro(prestador?.rubro ?? "otro");
    setCuit(prestador?.cuit ?? "");
    setTelefono(prestador?.telefono ?? "");
    setEmail(prestador?.email ?? "");
    setActivo(prestador?.activo ?? true);
  }, [open, prestador]);

  const guardar = async () => {
    setGuardando(true);
    const fn = prestador
      ? updatePrestador(prestador.id, { nombre, rubro, cuit, telefono, email, activo })
      : createPrestador({ nombre, rubro, cuit, telefono, email, activo });
    const res = await fn;
    setGuardando(false);
    if (res.error || !res.data) {
      toast.error(res.error?.message ?? "No se pudo guardar.");
      return;
    }
    onSaved(res.data);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={dialogFormClassName} showCloseButton aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{prestador ? "Editar" : "Alta"} de prestador</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 py-2">
          <div className="space-y-1">
            <Label className="text-xs">Nombre</Label>
            <Input className="h-9 text-sm" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Rubro</Label>
            <Select value={rubro} onValueChange={(v) => setRubro(v as PrestadorRubro)}>
              <SelectTrigger className="h-9 w-full text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRESTADOR_RUBROS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">CUIT</Label>
              <Input className="h-9 text-sm" value={cuit} onChange={(e) => setCuit(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Teléfono</Label>
              <Input className="h-9 text-sm" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Email</Label>
            <Input className="h-9 text-sm" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={activo} onCheckedChange={setActivo} />
            <Label className="text-xs">Activo</Label>
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancelar
            </Button>
          </DialogClose>
          <Button type="button" disabled={guardando} onClick={() => void guardar()}>
            {guardando ? "Guardando…" : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PagoPrestadorDialog({
  open,
  onOpenChange,
  prestadores,
  prestadorIdInicial = null,
  createdBy,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  prestadores: PrestadorRow[];
  /** Si viene (desde la ficha), arranca con esa persona elegida. */
  prestadorIdInicial?: string | null;
  createdBy: string | null;
  onSaved: (row: PagoPrestadorConNombre) => void;
}) {
  const [prestadorId, setPrestadorId] = useState("");
  const [fecha, setFecha] = useState(hoyIso());
  const [monto, setMonto] = useState("");
  const [moneda, setMoneda] = useState<"ars" | "usd">("ars");
  const [metodo, setMetodo] = useState<"efectivo" | "transferencia" | "cheque">("transferencia");
  const [descripcion, setDescripcion] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPrestadorId(prestadorIdInicial ?? prestadores[0]?.id ?? "");
    setFecha(hoyIso());
    setMonto("");
    setDescripcion("");
  }, [open, prestadores, prestadorIdInicial]);

  const guardar = async () => {
    const n = parseMonto(monto);
    setGuardando(true);
    const res = await createPagoPrestador({
      prestador_id: prestadorId,
      fecha,
      monto: n,
      moneda,
      metodo,
      descripcion,
      created_by: createdBy,
    });
    setGuardando(false);
    if (res.error || !res.data) {
      toast.error(res.error?.message ?? "No se pudo registrar.");
      return;
    }
    toast.success("Pago registrado.");
    onSaved(res.data);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={dialogFormClassName} showCloseButton aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Pago a no empleado</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 py-2">
          <div className="space-y-1">
            <Label className="text-xs">A quién</Label>
            <Select value={prestadorId} onValueChange={setPrestadorId}>
              <SelectTrigger className="h-9 w-full text-sm">
                <SelectValue placeholder="Elegí" />
              </SelectTrigger>
              <SelectContent>
                {prestadores.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Fecha</Label>
              <FechaInput value={fecha} onChange={setFecha} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Monto</Label>
              <Input className="h-9 text-sm tabular-nums" inputMode="decimal" placeholder="0" value={monto} onChange={(e) => setMonto(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Moneda</Label>
              <Select value={moneda} onValueChange={(v) => setMoneda(v as "ars" | "usd")}>
                <SelectTrigger className="h-9 w-full text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ars">Pesos</SelectItem>
                  <SelectItem value="usd">Dólares</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Cómo se pagó</Label>
              <Select
                value={metodo}
                onValueChange={(v) => setMetodo(v as "efectivo" | "transferencia" | "cheque")}
              >
                <SelectTrigger className="h-9 w-full text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="efectivo">Efectivo</SelectItem>
                  <SelectItem value="transferencia">Transferencia</SelectItem>
                  <SelectItem value="cheque">Cheque</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Nota</Label>
            <Input className="h-9 text-sm" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancelar
            </Button>
          </DialogClose>
          <Button type="button" disabled={guardando} onClick={() => void guardar()}>
            {guardando ? "Guardando…" : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
