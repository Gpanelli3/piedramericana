"use client";

import { useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { BarraFiltrosLista } from "@/components/lista/BarraFiltrosLista";
import type { PresupuestoEstado } from "@/types/database";
import { presupuestoEstaDormido, type PresupuestoRowLista } from "@/lib/presupuestos-api";
import type { MedicionEstado } from "@/lib/medicion-reglas";
import { etiquetaMedicionEstado } from "@/lib/medicion-reglas";
import {
  FILTROS_LISTA_VACIOS,
  filaPasaFiltros,
  filaPasaTab,
  hayFiltrosActivos,
  opcionesClientes,
  opcionesVendedores,
  ORDEN_LISTA_DEFAULT,
  ordenarFilas,
  type FiltrosLista,
  type OrdenLista,
} from "@/lib/lista-filtros";
import { cn } from "@/lib/utils";
import { urlWhatsapp } from "@/lib/whatsapp";

export type PresupuestoFiltroTab = "dormidos" | "aprobados" | "todos";

function tituloFiltro(tab: PresupuestoFiltroTab): string {
  switch (tab) {
    case "dormidos":
      return "Dormidos";
    case "aprobados":
      return "Aprobados";
    case "todos":
      return "Todos";
    default:
      return "Presupuestos";
  }
}

function formatUsd(n: number): string {
  return n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatArs(n: number): string {
  try {
    return new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(Math.round(n));
  } catch {
    return String(Math.round(n));
  }
}

function formatoTotal(row: Pick<PresupuestoRowLista, "total" | "moneda">): string {
  return row.moneda === "usd" ? `${formatUsd(row.total)} USD` : `$ ${formatArs(row.total)}`;
}

function formatoFecha(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function statusLabel(s: PresupuestoEstado): string {
  switch (s) {
    case "pendiente":
      return "Pendiente";
    case "aprobado":
      return "Aprobado";
    case "rechazado":
      return "Rechazado";
    default:
      return s;
  }
}

function etiquetaEstado(row: PresupuestoRowLista): string {
  if (presupuestoEstaDormido(row)) return "Dormido";
  return statusLabel(row.status);
}

function badgeVariante(row: PresupuestoRowLista): "soft" | "warning" | "success" | "destructive" {
  if (presupuestoEstaDormido(row)) return "soft";
  if (row.status === "pendiente") return "warning";
  if (row.status === "aprobado") return "success";
  return "destructive";
}

/** Estado del presupuesto y, debajo, en qué anda la venta (medición, entrega o importe a confirmar). */
function CeldaEstado({
  row,
  aConfirmar,
  entregada,
  medicion,
}: {
  row: PresupuestoRowLista;
  aConfirmar: boolean;
  entregada: boolean;
  medicion: MedicionEstado;
}) {
  // El importe cambió al medir: hasta que el cliente lo acepte no se muestra como "Aprobado".
  if (aConfirmar) {
    return (
      <Badge className="gap-1.5 bg-accent font-semibold text-accent-foreground">
        <TriangleAlert aria-hidden />
        Confirmar con el cliente
      </Badge>
    );
  }
  const detalle = entregada
    ? "Entregada"
    : medicion !== "sin_solicitar"
      ? etiquetaMedicionEstado(medicion)
      : null;
  return (
    <div className="flex flex-col items-start gap-1">
      <Badge
        variant={badgeVariante(row)}
        className={cn(
          badgeVariante(row) === "destructive" &&
            "bg-destructive/10 text-destructive dark:bg-destructive/20",
        )}
      >
        {etiquetaEstado(row)}
      </Badge>
      {detalle ? (
        <span
          className={cn(
            "pl-2.5 text-xs",
            entregada ? "font-medium text-success-strong" : "text-muted-foreground",
          )}
        >
          {detalle}
        </span>
      ) : null}
    </div>
  );
}

function nombreContactoVisible(cliente: string, contacto: string): string {
  const nombre = contacto.trim();
  if (!nombre) return "";
  if (nombre.localeCompare(cliente.trim(), "es", { sensitivity: "accent" }) === 0) return "";
  return nombre;
}

function CeldaContacto({ cliente, contacto, tel }: { cliente: string; contacto: string; tel: string }) {
  const nombre = nombreContactoVisible(cliente, contacto);
  const numero = tel.trim();
  const href = numero ? urlWhatsapp(numero) : null;
  if (!nombre && !numero) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {nombre ? <span className="truncate text-sm">{nombre}</span> : null}
      {numero ? (
        href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title="Abrir WhatsApp"
            aria-label={`Abrir WhatsApp de ${numero}`}
            className="inline-flex h-6 w-fit items-center whitespace-nowrap rounded-lg border border-border bg-card px-2 text-xs font-medium tabular-nums text-foreground shadow-xs outline-none transition-colors hover:border-success-strong/40 hover:bg-success-soft hover:text-success-strong focus-visible:ring-[3px] focus-visible:ring-ring/50"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            {numero}
          </a>
        ) : (
          <span className="truncate text-xs text-muted-foreground">{numero}</span>
        )
      ) : null}
    </div>
  );
}

type Props = {
  loading: boolean;
  rows: PresupuestoRowLista[];
  tab: PresupuestoFiltroTab;
  onVerResumen: (id: string) => void;
  medicionPorId?: Record<string, MedicionEstado>;
  /** Presupuestos donde el vendedor tiene que confirmar con el cliente el importe que cambió al medir. */
  aConfirmarIds?: Set<string>;
  /** Presupuestos con la venta entregada completa. */
  entregadosIds?: Set<string>;
};

export function PresupuestosLista({
  loading,
  rows,
  tab,
  onVerResumen,
  medicionPorId,
  aConfirmarIds,
  entregadosIds,
}: Props) {
  const [q, setQ] = useState("");
  const [soloAConfirmar, setSoloAConfirmar] = useState(false);
  const cantAConfirmar = useMemo(
    () => rows.filter((r) => aConfirmarIds?.has(r.id)).length,
    [rows, aConfirmarIds],
  );
  const filtroAConfirmar = soloAConfirmar && cantAConfirmar > 0;
  const [filtros, setFiltros] = useState<FiltrosLista>(FILTROS_LISTA_VACIOS);
  const [orden, setOrden] = useState<OrdenLista>(ORDEN_LISTA_DEFAULT);

  const vendedoresOpciones = useMemo(() => opcionesVendedores(rows), [rows]);
  const clientesOpciones = useMemo(() => opcionesClientes(rows), [rows]);

  const visibles = useMemo(() => {
    const filtradas = rows.filter(
      (r) =>
        (filtroAConfirmar ? aConfirmarIds?.has(r.id) : filaPasaTab(r, tab)) &&
        filaPasaFiltros(r, filtros),
    );
    const needle = q.trim().toLowerCase();
    const buscadas = !needle
      ? filtradas
      : filtradas.filter(
          (r) =>
            r.numero.toLowerCase().includes(needle) ||
            r.cliente.toLowerCase().includes(needle) ||
            r.contacto.toLowerCase().includes(needle) ||
            r.tel.toLowerCase().includes(needle),
        );
    return ordenarFilas(buscadas, orden);
  }, [rows, tab, filtros, q, orden, filtroAConfirmar, aConfirmarIds]);

  const estadoVacioMsj = (): string => {
    if (q.trim() || hayFiltrosActivos(filtros)) {
      return "Ningún presupuesto coincide con los filtros.";
    }
    if (tab === "dormidos") return "No hay presupuestos dormidos. Entran acá si pasan 7 días sin confirmarse.";
    if (tab === "aprobados") return "Todavía no hay presupuestos aprobados.";
    return "No hay presupuestos cargados.";
  };

  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          {filtroAConfirmar ? "A confirmar con el cliente" : tituloFiltro(tab)}
        </h2>
        <BarraFiltrosLista
          busqueda={q}
          onBusqueda={setQ}
          placeholder="Buscar por número, cliente o teléfono…"
          ariaLabel="Buscar presupuestos"
          filtros={filtros}
          onFiltrosChange={setFiltros}
          orden={orden}
          onOrdenChange={setOrden}
          vendedores={vendedoresOpciones.lista}
          haySinVendedor={vendedoresOpciones.haySinVendedor}
          clientes={clientesOpciones}
          idPrefix="presupuestos"
          filtroExtra={
            cantAConfirmar > 0
              ? {
                  titulo: "Medición",
                  label: "A confirmar con el cliente",
                  cantidad: cantAConfirmar,
                  activo: filtroAConfirmar,
                  onToggle: () => setSoloAConfirmar((v) => !v),
                }
              : undefined
          }
        />
      </div>

      {loading ? (
        <p className="flex flex-1 items-center justify-center text-center text-sm text-muted-foreground">
          Cargando presupuestos…
        </p>
      ) : visibles.length === 0 ? (
        <p className="flex flex-1 items-center justify-center text-center text-sm text-muted-foreground">
          {estadoVacioMsj()}
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]" data-guia="lista">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Presupuesto</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Contacto</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="pl-8">Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibles.map((r) => {
                const medEstado = medicionPorId?.[r.id] ?? "sin_solicitar";
                return (
                  <TableRow
                    key={r.id}
                    className="cursor-pointer outline-none focus-visible:bg-accent/10"
                    tabIndex={0}
                    role="button"
                    aria-label={`Ver presupuesto ${r.numero}`}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a")) return;
                      onVerResumen(r.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onVerResumen(r.id);
                      }
                    }}
                  >
                    <TableCell className="font-medium tabular-nums">
                      {r.numero}
                    </TableCell>
                    <TableCell className="max-w-[12rem] truncate">{r.cliente}</TableCell>
                    <TableCell className="max-w-[14rem]">
                      <CeldaContacto cliente={r.cliente} contacto={r.contacto} tel={r.tel} />
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap tabular-nums">
                      {formatoFecha(r.created_at)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums whitespace-nowrap">
                      {formatoTotal(r)}
                    </TableCell>
                    <TableCell className="pl-8">
                      <CeldaEstado
                        row={r}
                        aConfirmar={aConfirmarIds?.has(r.id) ?? false}
                        entregada={entregadosIds?.has(r.id) ?? false}
                        medicion={medEstado}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
