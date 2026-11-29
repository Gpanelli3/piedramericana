"use client";

import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FechaInput } from "@/components/ui/fecha-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GastosFijosPanel } from "@/components/finanzas/GastosFijosPanel";
import { FinanzasResumen } from "@/components/finanzas/FinanzasResumen";
import { FinanzasMovimientos } from "@/components/finanzas/FinanzasMovimientos";
import { FinanzasDisponibilidad } from "@/components/finanzas/FinanzasDisponibilidad";
import { FinanzasProveedoresCC } from "@/components/finanzas/FinanzasProveedoresCC";
import { MovimientoDetallePanel } from "@/components/finanzas/MovimientoDetallePanel";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-client";
import {
  FINANZAS_SECCION_LABELS,
  FINANZAS_TABS_HEADER,
  finanzasSeccionDesdeParam,
  type FinanzasSeccion,
} from "@/types/workspace";
import {
  crearCuentaFinanciera,
  listCuentasActivas,
  listSaldosCuentas,
  transferirEntreCuentas,
  type CuentaFinancieraRow,
  type MovimientoCajaRow,
  type SaldoCuentaRow,
} from "@/lib/finanzas-api";
import { fetchSuppliers, type SupplierRow } from "@/lib/suppliers-api";
import { etiquetaCajon } from "@/components/finanzas/finanzas-helpers";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

function emptyTransfForm(hoy: string) {
  return {
    origenId: "",
    destinoId: "",
    monto: "",
    moneda: "ars" as "ars" | "usd",
    fecha: hoy,
    descripcion: "",
  };
}

function emptyCuentaForm() {
  return {
    nombre: "",
    tipo: "caja" as CuentaFinancieraRow["tipo"],
    moneda: "ars" as "ars" | "usd",
    saldo_inicial: "",
  };
}

export function VistaFinanzas() {
  const [searchParams, setSearchParams] = useSearchParams();
  const seccion = useMemo(
    () => finanzasSeccionDesdeParam(searchParams.get("fn")),
    [searchParams],
  );

  const gotoSeccion = useCallback(
    (next: FinanzasSeccion) => {
      setSearchParams(
        (prev) => {
          const n = new URLSearchParams(prev);
          n.set("ws", "finanzas");
          n.set("fn", next);
          return n;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  if (!isSupabaseConfigured) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Finanzas requiere Supabase configurado y la migración M15 aplicada.
      </div>
    );
  }

  return <FinanzasShell seccion={seccion} onGoto={gotoSeccion} />;
}

const SIN_SALDOS: SaldoCuentaRow[] = [];
const SIN_CUENTAS: CuentaFinancieraRow[] = [];
const SIN_SUPPLIERS: SupplierRow[] = [];

function FinanzasShell({
  seccion,
  onGoto,
}: {
  seccion: FinanzasSeccion;
  onGoto: (s: FinanzasSeccion) => void;
}) {
  const queryClient = useQueryClient();
  // Saldos, cuentas y proveedores en caché: volver a Finanzas los muestra al instante.
  const saldosQuery = useQuery({
    queryKey: queryKeys.finanzasSaldos,
    queryFn: async () => {
      const r = await listSaldosCuentas();
      if (r.error) toast.error(r.error.message);
      return r.data;
    },
  });
  const cuentasQuery = useQuery({
    queryKey: queryKeys.finanzasCuentas,
    queryFn: async () => {
      const r = await listCuentasActivas();
      if (r.error) toast.error(r.error.message);
      return r.data;
    },
  });
  const suppliersQuery = useQuery({
    queryKey: queryKeys.proveedores,
    // Misma lista que el módulo Proveedores (compartida en caché).
    queryFn: fetchSuppliers,
  });
  const saldos = saldosQuery.data ?? SIN_SALDOS;
  const cuentas = cuentasQuery.data ?? SIN_CUENTAS;
  const suppliers = suppliersQuery.data ?? SIN_SUPPLIERS;
  const cargando = saldosQuery.isPending || cuentasQuery.isPending;
  const [recargaKey, setRecargaKey] = useState(0);

  const [dialogTransf, setDialogTransf] = useState(false);
  const [dialogCuenta, setDialogCuenta] = useState(false);
  const [busy, setBusy] = useState(false);
  const [movimientoDetalle, setMovimientoDetalle] = useState<MovimientoCajaRow | null>(null);

  const hoy = new Date().toISOString().slice(0, 10);
  const [transfForm, setTransfForm] = useState(() => emptyTransfForm(hoy));
  const [cuentaForm, setCuentaForm] = useState(emptyCuentaForm);

  const suppliersById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of suppliers) map.set(s.id, s.name);
    return map;
  }, [suppliers]);

  /** Tras transferir, cobrar o registrar un gasto: refresca todo Finanzas (y las pestañas sin caché). */
  const recargarYAvisar = useCallback(async () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.ventas });
    await queryClient.invalidateQueries({ queryKey: queryKeys.finanzas });
    setRecargaKey((k) => k + 1);
  }, [queryClient]);

  const origenTransf = useMemo(
    () => cuentas.find((c) => c.id === transfForm.origenId) ?? null,
    [cuentas, transfForm.origenId],
  );
  const destinoTransf = useMemo(
    () => cuentas.find((c) => c.id === transfForm.destinoId) ?? null,
    [cuentas, transfForm.destinoId],
  );
  const saldoOrigen = useMemo(
    () => saldos.find((s) => s.cuenta_id === transfForm.origenId)?.saldo_actual ?? null,
    [saldos, transfForm.origenId],
  );

  async function onTransferir() {
    const n = Number(String(transfForm.monto).replace(",", "."));
    if (!transfForm.origenId || !transfForm.destinoId || !Number.isFinite(n) || n <= 0) {
      toast.error("Completá cuentas y monto válido.");
      return;
    }
    setBusy(true);
    const res = await transferirEntreCuentas({
      cuentaOrigenId: transfForm.origenId,
      cuentaDestinoId: transfForm.destinoId,
      monto: n,
      moneda: transfForm.moneda,
      fecha: transfForm.fecha,
      descripcion: transfForm.descripcion,
    });
    setBusy(false);
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Plata movida entre cajas.");
    setDialogTransf(false);
    setTransfForm(emptyTransfForm(hoy));
    await recargarYAvisar();
  }

  async function onCrearCuenta() {
    const saldo = Number(String(cuentaForm.saldo_inicial).replace(",", ".")) || 0;
    setBusy(true);
    const res = await crearCuentaFinanciera({
      nombre: cuentaForm.nombre,
      tipo: cuentaForm.tipo,
      moneda: cuentaForm.moneda,
      saldo_inicial: saldo,
    });
    setBusy(false);
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Cuenta creada.");
    setDialogCuenta(false);
    setCuentaForm(emptyCuentaForm());
    await recargarYAvisar();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <header className="border-b border-border bg-white">
        <div className="px-5 pt-5 pb-5 sm:px-6">
          <h1 className="text-xl font-bold tracking-tight text-foreground" data-guia="modulo-titulo">
            Finanzas
          </h1>
        </div>
      </header>

      <div className="space-y-4 px-5 py-5 sm:px-6 sm:py-6">
        <Tabs value={seccion} onValueChange={(v) => onGoto(v as FinanzasSeccion)}>
          <TabsList data-guia="pestanas" className="max-w-full overflow-x-auto">
            {FINANZAS_TABS_HEADER.map((tab) => (
              <TabsTrigger key={tab} value={tab}>
                {FINANZAS_SECCION_LABELS[tab]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {seccion === "resumen" ? (
          <FinanzasResumen
            saldos={saldos}
            cuentas={cuentas}
            cargandoSaldos={cargando}
            suppliersById={suppliersById}
            onGoto={onGoto}
            onAbrirMovimiento={setMovimientoDetalle}
          />
        ) : null}
        {seccion === "movimientos" ? (
          <FinanzasMovimientos
            cuentas={cuentas}
            suppliersById={suppliersById}
            onAbrirMovimiento={setMovimientoDetalle}
            recargaKey={recargaKey}
            onAcreditado={() => void recargarYAvisar()}
          />
        ) : null}
        {seccion === "disponibilidad" ? (
          <FinanzasDisponibilidad
            saldos={saldos}
            cargando={cargando}
            onTransferir={() => {
              setTransfForm(emptyTransfForm(hoy));
              setDialogTransf(true);
            }}
            onNuevaCuenta={() => {
              setCuentaForm(emptyCuentaForm());
              setDialogCuenta(true);
            }}
          />
        ) : null}
        {seccion === "proveedores_cc" ? (
          <FinanzasProveedoresCC
            cuentas={cuentas}
            recargaKey={recargaKey}
            onAbrirMovimiento={setMovimientoDetalle}
          />
        ) : null}
        {seccion === "comisiones" ? (
          <FinanzasPlaceholder
            titulo="Comisiones"
            texto="Acá vas a ver las comisiones de vendedores ligadas a las ventas cobradas. Todavía no está conectado."
          />
        ) : null}
        {seccion === "flujo_caja" ? (
          <FinanzasPlaceholder
            titulo="Flujo de caja"
            texto="La proyección de entradas y salidas se arma con cobros pendientes, gastos fijos y pagos a proveedores."
          />
        ) : null}
        {seccion === "gastos_fijos" ? <GastosFijosPanel onRegistrado={() => void recargarYAvisar()} /> : null}
      </div>

      <MovimientoDetallePanel
        movimiento={movimientoDetalle}
        open={Boolean(movimientoDetalle)}
        onOpenChange={(o) => {
          if (!o) setMovimientoDetalle(null);
        }}
        cuentas={cuentas}
        suppliersById={suppliersById}
        onChanged={() => void recargarYAvisar()}
      />

      <Dialog open={dialogTransf} onOpenChange={setDialogTransf}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mover entre cajas</DialogTitle>
            <DialogDescription>
              No es plata nueva: sale de un cajón y entra en otro. Ejemplo: depositás efectivo en el banco.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1">
              <Label>Sale de</Label>
              <Select
                value={transfForm.origenId || undefined}
                onValueChange={(v) => {
                  const c = cuentas.find((x) => x.id === v);
                  setTransfForm((f) => ({
                    ...f,
                    origenId: v,
                    moneda: c?.moneda ?? f.moneda,
                  }));
                }}
              >
                <SelectTrigger className="w-full"><SelectValue placeholder="Elegí el cajón de origen" /></SelectTrigger>
                <SelectContent>
                  {cuentas.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {etiquetaCajon(c)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {origenTransf && saldoOrigen != null ? (
                <p className="text-[11px] text-muted-foreground">
                  Saldo actual: {saldoOrigen.toLocaleString("es-AR")}
                </p>
              ) : null}
            </div>
            <div className="space-y-1">
              <Label>Entra en</Label>
              <Select
                value={transfForm.destinoId || undefined}
                onValueChange={(v) => setTransfForm((f) => ({ ...f, destinoId: v }))}
              >
                <SelectTrigger className="w-full"><SelectValue placeholder="Elegí el cajón de destino" /></SelectTrigger>
                <SelectContent>
                  {cuentas.map((c) => (
                    <SelectItem key={c.id} value={c.id} disabled={c.id === transfForm.origenId}>
                      {etiquetaCajon(c)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {origenTransf && destinoTransf ? (
              <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
                <span className="font-medium">{etiquetaCajon(origenTransf)}</span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="font-medium">{etiquetaCajon(destinoTransf)}</span>
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Monto</Label>
                <Input
                  inputMode="decimal"
                  placeholder="0"
                  value={transfForm.monto}
                  onChange={(e) => setTransfForm((f) => ({ ...f, monto: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Fecha</Label>
                <FechaInput value={transfForm.fecha} onChange={(iso) => setTransfForm((f) => ({ ...f, fecha: iso }))} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Nota (opcional)</Label>
              <Input
                placeholder="Ej: depósito en el banco"
                value={transfForm.descripcion}
                onChange={(e) => setTransfForm((f) => ({ ...f, descripcion: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogTransf(false)}>Cancelar</Button>
            <Button disabled={busy} onClick={() => void onTransferir()}>Mover plata</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogCuenta} onOpenChange={setDialogCuenta}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nueva cuenta</DialogTitle>
            <DialogDescription>Caja, banco, tarjeta o cheques. El saldo inicial queda registrado.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1">
              <Label>Nombre</Label>
              <Input
                placeholder="Ej: Banco Galicia $"
                value={cuentaForm.nombre}
                onChange={(e) => setCuentaForm((f) => ({ ...f, nombre: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Tipo</Label>
                <Select
                  value={cuentaForm.tipo}
                  onValueChange={(v) => setCuentaForm((f) => ({ ...f, tipo: v as CuentaFinancieraRow["tipo"] }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="caja">Caja / efectivo</SelectItem>
                    <SelectItem value="banco">Banco / transferencia</SelectItem>
                    <SelectItem value="tarjeta">Tarjeta</SelectItem>
                    <SelectItem value="cheque">Cheque</SelectItem>
                    <SelectItem value="otro">Otro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Moneda</Label>
                <Select
                  value={cuentaForm.moneda}
                  onValueChange={(v) => setCuentaForm((f) => ({ ...f, moneda: v as "ars" | "usd" }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ars">Pesos</SelectItem>
                    <SelectItem value="usd">Dólares</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Saldo inicial</Label>
              <Input
                inputMode="decimal"
                placeholder="0"
                value={cuentaForm.saldo_inicial}
                onChange={(e) => setCuentaForm((f) => ({ ...f, saldo_inicial: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogCuenta(false)}>Cancelar</Button>
            <Button disabled={busy || !cuentaForm.nombre.trim()} onClick={() => void onCrearCuenta()}>
              Crear cuenta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FinanzasPlaceholder({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
      <h2 className="text-lg font-semibold">{titulo}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{texto}</p>
    </div>
  );
}
