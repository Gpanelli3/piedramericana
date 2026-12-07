"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  listCuentasActivas,
  metodoPorTipoCuenta,
  type CuentaFinancieraRow,
} from "@/lib/finanzas-api";

type Props = {
  /** Cuenta elegida. */
  value: string;
  onChange: (cuenta: CuentaFinancieraRow | null) => void;
  /** Si viene, solo se muestran las cajas de ese método (efectivo → cajas, transferencia → bancos…). */
  metodo?: "efectivo" | "transferencia";
  className?: string;
};

/** Caja/cuenta en pesos de la que sale un pago de sueldo o un adelanto. */
export function CajaSalidaSelect({ value, onChange, metodo, className }: Props) {
  const [cuentas, setCuentas] = useState<CuentaFinancieraRow[]>([]);

  useEffect(() => {
    void listCuentasActivas().then(({ data }) => setCuentas(data.filter((c) => c.moneda === "ars")));
  }, []);

  const opciones = useMemo(
    () => (metodo ? cuentas.filter((c) => metodoPorTipoCuenta(c.tipo) === metodo) : cuentas),
    [cuentas, metodo],
  );

  // Si la elegida no está entre las opciones (o no hay ninguna), sugerir la primera:
  // efectivo primero cuando no se filtra por método.
  useEffect(() => {
    if (opciones.length === 0) {
      if (value) onChange(null);
      return;
    }
    if (opciones.some((c) => c.id === value)) return;
    const sugerida = opciones.find((c) => c.tipo === "caja") ?? opciones[0];
    onChange(sugerida);
  }, [opciones, value, onChange]);

  return (
    <Select
      value={value || undefined}
      onValueChange={(id) => onChange(opciones.find((c) => c.id === id) ?? null)}
    >
      <SelectTrigger className={className ?? "h-9 text-sm"}>
        <SelectValue placeholder={opciones.length === 0 ? "No hay cajas en pesos" : "Elegir caja…"} />
      </SelectTrigger>
      <SelectContent>
        {opciones.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.nombre}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
