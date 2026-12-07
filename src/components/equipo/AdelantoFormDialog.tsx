"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FechaInput } from "@/components/ui/fecha-input";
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
import { useAuth } from "@/contexts/AuthContext";
import { listEmpleados, nombreEmpleado, type EmpleadoRow } from "@/lib/empleados-api";
import {
  createAdelanto,
  getCuentaDeAdelanto,
  updateAdelanto,
  type AdelantoConEmpleado,
} from "@/lib/sueldos-api";
import type { CuentaFinancieraRow } from "@/lib/finanzas-api";
import { CajaSalidaSelect } from "@/components/equipo/CajaSalidaSelect";
import { formatPeriodo, hoyIso, parseMonto, periodoActual } from "@/lib/sueldos-calculos";
import { isSupabaseConfigured } from "@/lib/supabase";

type Draft = {
  empleado_id: string;
  fecha: string;
  monto: string;
  metodo: "efectivo" | "transferencia";
  notas: string;
  cuenta_id: string;
  /** "auto" o "AAAA-MM": mes del sueldo del que se descuenta. */
  periodo: string;
};

const AUTO = "auto";

function periodoKey(mes: number, anio: number): string {
  return `${anio}-${String(mes).padStart(2, "0")}`;
}

/** Mes actual y los 5 siguientes (más el elegido, si es otro). */
function opcionesPeriodo(elegido: string): { value: string; label: string }[] {
  const { mes, anio } = periodoActual();
  const out: { value: string; label: string }[] = [];
  for (let i = 0; i < 6; i++) {
    const n = (mes - 1 + i) % 12 + 1;
    const a = anio + Math.floor((mes - 1 + i) / 12);
    out.push({ value: periodoKey(n, a), label: formatPeriodo(n, a) });
  }
  if (/^\d{4}-\d{2}$/.test(elegido ?? "") && !out.some((o) => o.value === elegido)) {
    const [a, m] = elegido.split("-").map(Number);
    out.unshift({ value: elegido, label: formatPeriodo(m, a) });
  }
  return out;
}

function emptyDraft(): Draft {
  return {
    empleado_id: "",
    fecha: hoyIso(),
    monto: "",
    metodo: "efectivo",
    notas: "",
    cuenta_id: "",
    periodo: AUTO,
  };
}

type AdelantoFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adelanto?: AdelantoConEmpleado | null;
  /** Empleado preseleccionado al registrar uno nuevo (p. ej. desde la ficha). */
  empleadoIdInicial?: string | null;
  onSaved: (row: AdelantoConEmpleado) => void;
};

export function AdelantoFormDialog({
  open,
  onOpenChange,
  adelanto = null,
  empleadoIdInicial = null,
  onSaved,
}: AdelantoFormDialogProps) {
  const { user } = useAuth();
  const editando = Boolean(adelanto?.id);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [guardando, setGuardando] = useState(false);
  const [empleados, setEmpleados] = useState<EmpleadoRow[]>([]);

  useEffect(() => {
    if (!open) return;
    if (adelanto) {
      setDraft({
        empleado_id: adelanto.empleado_id,
        fecha: adelanto.fecha,
        monto: String(adelanto.monto),
        metodo: adelanto.metodo,
        notas: adelanto.notas ?? "",
        cuenta_id: "",
        periodo:
          adelanto.descontar_mes && adelanto.descontar_anio
            ? periodoKey(adelanto.descontar_mes, adelanto.descontar_anio)
            : AUTO,
      });
      void getCuentaDeAdelanto(adelanto.id).then((cuentaId) => {
        if (cuentaId) setDraft((d) => ({ ...d, cuenta_id: cuentaId }));
      });
    } else {
      setDraft({ ...emptyDraft(), empleado_id: empleadoIdInicial ?? "" });
    }
    void listEmpleados().then(({ data }) => setEmpleados(data));
  }, [open, adelanto, empleadoIdInicial]);

  const opciones = useMemo(
    () => empleados.filter((e) => e.activo || e.id === draft.empleado_id),
    [empleados, draft.empleado_id],
  );

  const elegirCuenta = useCallback(
    (c: CuentaFinancieraRow | null) => setDraft((d) => ({ ...d, cuenta_id: c?.id ?? "" })),
    [],
  );

  const puedeGuardar = Boolean(
    draft.empleado_id && draft.fecha && draft.monto.trim() && draft.cuenta_id,
  );

  const guardar = async () => {
    if (!puedeGuardar) return;
    if (!isSupabaseConfigured) {
      toast.error("Supabase no está configurado; no se puede guardar el adelanto.");
      return;
    }
    const monto = parseMonto(draft.monto);
    if (!Number.isFinite(monto) || monto <= 0) {
      toast.error("El monto tiene que ser mayor a 0");
      return;
    }

    setGuardando(true);
    try {
      const input = {
        empleado_id: draft.empleado_id,
        fecha: draft.fecha,
        monto,
        metodo: draft.metodo,
        notas: draft.notas,
        created_by: user?.id ?? null,
        cuenta_id: draft.cuenta_id,
        descontar_mes: draft.periodo === AUTO ? null : Number(draft.periodo.split("-")[1]),
        descontar_anio: draft.periodo === AUTO ? null : Number(draft.periodo.split("-")[0]),
      };
      const result =
        editando && adelanto
          ? await updateAdelanto(adelanto.id, input)
          : await createAdelanto(input);

      if (result.error || !result.data) {
        toast.error(result.error?.message ?? "No se pudo guardar el adelanto");
        return;
      }
      onSaved(result.data);
      onOpenChange(false);
      toast.success(editando ? "Adelanto actualizado" : "Adelanto registrado");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={dialogFormClassName} showCloseButton aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{editando ? "Editar adelanto" : "Nuevo adelanto"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 py-2">
          <div className="space-y-1">
            <Label className="text-xs">Empleado</Label>
            <Select
              value={draft.empleado_id || undefined}
              onValueChange={(v) => setDraft((d) => ({ ...d, empleado_id: v }))}
            >
              <SelectTrigger className="h-9 w-full text-sm">
                <SelectValue placeholder="Seleccionar…" />
              </SelectTrigger>
              <SelectContent>
                {opciones.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {nombreEmpleado(e)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Fecha</Label>
              <FechaInput
                value={draft.fecha}
                onChange={(iso) => setDraft((d) => ({ ...d, fecha: iso }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Monto</Label>
              <Input
                className="h-9 text-sm tabular-nums"
                inputMode="decimal"
                value={draft.monto}
                onChange={(e) => setDraft((d) => ({ ...d, monto: e.target.value }))}
                placeholder="0"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Método</Label>
              <Select
                value={draft.metodo}
                onValueChange={(v) =>
                  setDraft((d) => ({ ...d, metodo: v as Draft["metodo"] }))
                }
              >
                <SelectTrigger className="h-9 w-full text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="efectivo">Efectivo</SelectItem>
                  <SelectItem value="transferencia">Transferencia</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Sale de</Label>
              <CajaSalidaSelect
                value={draft.cuenta_id}
                onChange={elegirCuenta}
                metodo={draft.metodo}
                className="h-9 w-full text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Se descuenta del sueldo de (opcional)</Label>
              <Select
                value={draft.periodo}
                onValueChange={(v) => setDraft((d) => ({ ...d, periodo: v }))}
              >
                <SelectTrigger className="h-9 w-full text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={AUTO}>Automático</SelectItem>
                  {opcionesPeriodo(draft.periodo).map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Notas</Label>
            <Textarea
              className="min-h-[72px] resize-y text-sm"
              maxLength={500}
              value={draft.notas}
              onChange={(e) => setDraft((d) => ({ ...d, notas: e.target.value }))}
              placeholder="Viático, motivo, referencia…"
            />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancelar
            </Button>
          </DialogClose>
          <Button
            type="button"
            onClick={() => void guardar()}
            disabled={!puedeGuardar || guardando}
          >
            {guardando ? "Guardando…" : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
