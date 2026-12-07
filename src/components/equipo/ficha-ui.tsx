import type { ReactNode } from "react";

/** Bloques comunes de las fichas de Equipo (empleado, no empleado). */

export function Seccion({
  titulo,
  accion,
  children,
}: {
  titulo: string;
  accion?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</h3>
        {accion}
      </div>
      {children}
    </section>
  );
}

/** Recuadro blanco con filas separadas, mismo estilo que las tarjetas de sueldos. */
export function Tarjeta({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-border rounded-md border border-border bg-card shadow-xs">{children}</div>
  );
}

export function Dato({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-3 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}
