"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
} from "lucide-react";
import type { PresupuestoRowList } from "@/lib/presupuestos-api";
import { queryKeys } from "@/lib/query-client";
import { useQueryClient } from "@tanstack/react-query";
import { usePresupuestosResumen } from "@/hooks/usePresupuestosResumen";
import { VentaCobrosDialog } from "@/components/venta/VentaCobrosDialog";
import { exportVentasCsv } from "@/lib/reportes-export-api";
import { etiquetaEtapaOt } from "@/lib/etiquetas-ot";
import { BarraFiltrosLista } from "@/components/lista/BarraFiltrosLista";
import {
  FILTROS_LISTA_VACIOS,
  filaPasaFiltros,
  hayFiltrosActivos,
  opcionesClientes,
  opcionesVendedores,
  ORDEN_LISTA_DEFAULT,
  ordenarFilas,
  type FiltrosLista,
  type OrdenLista,
} from "@/lib/lista-filtros";

function formatMonto(n: number, moneda: "ars" | "usd") {
  const opts: Intl.NumberFormatOptions = {
    minimumFractionDigits: 0,
    maximumFractionDigits: moneda === "usd" ? 2 : 0,
  };
  if (moneda === "usd") {
    return `USD ${n.toLocaleString("es-AR", opts)}`;
  }
  return `$ ${n.toLocaleString("es-AR", opts)}`;
}

function TarjetaResumen({
  titulo,
  valores,
  detalle,
}: {
  titulo: string;
  /** Un solo valor va grande; si hay dos (dólares y pesos), van iguales, uno debajo del otro. */
  valores: string[];
  detalle: string;
}) {
  return (
    <Card className="gap-1.5 px-4 py-3">
      <p className="text-[13px] font-medium text-muted-foreground">{titulo}</p>
      <div className="flex min-h-14 flex-col justify-center font-semibold tabular-nums tracking-tight text-foreground">
        {valores.map((v, i) => (
          <p key={i} className={valores.length > 1 ? "text-xl leading-7" : "text-4xl"}>
            {v}
          </p>
        ))}
      </div>
      <p className="min-h-4 text-xs text-muted-foreground">{detalle}</p>
    </Card>
  );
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

const SIN_FILAS: PresupuestoRowList[] = [];
const soloAprobadas = (rows: PresupuestoRowList[]) => rows.filter((r) => r.status === "aprobado");

export function VistaAdministracion() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  // Ventas aprobadas, en caché compartida con Clientes: al volver se muestran al instante.
  const ventasQuery = usePresupuestosResumen(soloAprobadas);
  const filas = ventasQuery.data ?? SIN_FILAS;
  const cargando = ventasQuery.isPending && ventasQuery.fetchStatus !== "idle";
  /** Incluye la revalidación por detrás: para abrir un `pid` hay que tener datos frescos. */
  const actualizando = ventasQuery.isFetching;
  const [busqueda, setBusqueda] = useState("");
  const [filtros, setFiltros] = useState<FiltrosLista>(FILTROS_LISTA_VACIOS);
  const [orden, setOrden] = useState<OrdenLista>(ORDEN_LISTA_DEFAULT);
  const [cobrosAbierto, setCobrosAbierto] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [filaCobros, setFilaCobros] = useState<PresupuestoRowList | null>(null);

  /** Tras un cobro: refresca Ventas y Presupuestos (saldo) y marca las OTs para revalidar. */
  const recargar = useCallback(async () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.ots });
    await queryClient.invalidateQueries({ queryKey: queryKeys.ventas });
  }, [queryClient]);

  const limpiarPid = useCallback(() => {
    setSearchParams(
      (prev) => {
        if (!prev.get("pid")) return prev;
        const n = new URLSearchParams(prev);
        n.delete("pid");
        return n;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  useEffect(() => {
    const pid = searchParams.get("pid");
    if (!pid || cargando || actualizando) return;
    const fila = filas.find((r) => r.id === pid);
    if (!fila) {
      toast.error("No hay una venta abierta para ese presupuesto.");
      limpiarPid();
      return;
    }
    setFilaCobros(fila);
    setCobrosAbierto(true);
    limpiarPid();
  }, [cargando, actualizando, filas, searchParams, limpiarPid]);

  const vendedoresOpciones = useMemo(() => opcionesVendedores(filas), [filas]);
  const clientesOpciones = useMemo(() => opcionesClientes(filas), [filas]);

  const hayRecorte =
    Boolean(busqueda.trim()) || hayFiltrosActivos(filtros);

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const porFiltro = filas.filter((r) => filaPasaFiltros(r, filtros));
    const buscadas = !q
      ? porFiltro
      : porFiltro.filter((r) => {
          const etapa = etiquetaEtapaOt(r.ot_etapa, r.ot_estado).toLowerCase();
          return (
            r.numero.toLowerCase().includes(q) ||
            r.cliente.toLowerCase().includes(q) ||
            etapa.includes(q)
          );
        });
    return ordenarFilas(buscadas, orden);
  }, [filas, busqueda, filtros, orden]);

  const kpis = useMemo(() => {
    let saldoUsd = 0;
    let saldoArs = 0;
    let totalUsd = 0;
    let totalArs = 0;
    for (const r of filtradas) {
      const sal = r.saldo_misma_moneda;
      const tot = r.total;
      if (r.moneda === "usd") {
        if (typeof sal === "number" && sal > 0) saldoUsd += sal;
        if (typeof tot === "number" && Number.isFinite(tot)) totalUsd += tot;
      } else {
        if (typeof sal === "number" && sal > 0) saldoArs += sal;
        if (typeof tot === "number" && Number.isFinite(tot)) totalArs += tot;
      }
    }
    const conSaldo = filtradas.filter((r) => {
      const s = r.saldo_misma_moneda;
      return typeof s === "number" && s > 0.005;
    }).length;
    return {
      saldoUsd,
      saldoArs,
      totalUsd,
      totalArs,
      conSaldo,
      totalAprob: filtradas.length,
    };
  }, [filtradas]);

  function paramsRango(): URLSearchParams {
    const p = new URLSearchParams();
    if (filtros.fechaDesde) p.set("desde", filtros.fechaDesde);
    if (filtros.fechaHasta) p.set("hasta", filtros.fechaHasta);
    return p;
  }

  function abrirCobros(f: PresupuestoRowList) {
    setFilaCobros(f);
    setCobrosAbierto(true);
  }

  async function onExportExcel() {
    setExportBusy(true);
    const res = await exportVentasCsv({
      desde: filtros.fechaDesde,
      hasta: filtros.fechaHasta,
    });
    setExportBusy(false);
    if (res.error) toast.error(res.error.message);
    else toast.success("Excel descargado.");
  }

  function onExportPdf() {
    const p = paramsRango();
    p.set("descargar", "1");
    navigate(`/obras-cobros/imprimir?${p.toString()}`);
  }

  function onExportImprimir() {
    const q = paramsRango().toString();
    navigate(q ? `/obras-cobros/imprimir?${q}` : "/obras-cobros/imprimir");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <header className="border-b border-border bg-card px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl" data-guia="modulo-titulo">
            Ventas — Caja y cuentas corrientes
          </h1>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={exportBusy || cargando}
                className="h-9 shrink-0 gap-1.5 self-start sm:self-auto"
                data-guia="exportar"
              >
                <Download className="h-4 w-4" aria-hidden />
                Exportar
                <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[10.5rem]">
              <DropdownMenuItem
                disabled={exportBusy}
                onSelect={() => void onExportExcel()}
                className="gap-2"
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden />
                Excel
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={exportBusy}
                onSelect={onExportPdf}
                className="gap-2"
              >
                <FileText className="h-4 w-4" aria-hidden />
                PDF
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={exportBusy}
                onSelect={onExportImprimir}
                className="gap-2"
              >
                <Printer className="h-4 w-4" aria-hidden />
                Imprimir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="space-y-6 px-5 py-5 sm:px-6 sm:py-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <TarjetaResumen
            titulo="Ventas aprobadas"
            valores={[cargando ? "…" : String(kpis.totalAprob)]}
            detalle={hayRecorte ? "Según filtros activos" : "Presupuestos en estado aprobado"}
          />
          <TarjetaResumen
            titulo="Ventas totales"
            valores={
              cargando
                ? ["…"]
                : [formatMonto(kpis.totalUsd, "usd"), formatMonto(kpis.totalArs, "ars")]
            }
            detalle={hayRecorte ? "Según filtros activos" : "Suma de los totales aprobados"}
          />
          <TarjetaResumen
            titulo="Saldo por cobrar"
            valores={
              cargando
                ? ["…"]
                : [formatMonto(kpis.saldoUsd, "usd"), formatMonto(kpis.saldoArs, "ars")]
            }
            detalle={
              cargando ? "" : kpis.conSaldo > 0 ? `${kpis.conSaldo} con saldo pendiente` : "Al día"
            }
          />
        </div>

        <BarraFiltrosLista
          busqueda={busqueda}
          onBusqueda={setBusqueda}
          placeholder="Buscar por obra, cliente o etapa…"
          ariaLabel="Buscar en obras y cobros"
          filtros={filtros}
          onFiltrosChange={setFiltros}
          orden={orden}
          onOrdenChange={setOrden}
          vendedores={vendedoresOpciones.lista}
          haySinVendedor={vendedoresOpciones.haySinVendedor}
          clientes={clientesOpciones}
          idPrefix="ventas"
        />

        <Card className="overflow-hidden py-0" data-guia="lista">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Presupuesto</TableHead>
                    <TableHead>Cliente / Arquitecto</TableHead>
                    <TableHead>Etapa</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Cobrado</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                    <TableHead>Vendedor</TableHead>
                    <TableHead>Fecha</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cargando ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                        Cargando…
                      </TableCell>
                    </TableRow>
                  ) : filtradas.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                        {hayRecorte ?
                          "Ninguna venta coincide con los filtros."
                        : "No hay presupuestos aprobados."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filtradas.map((r) => {
                      const pagado = r.total_pagado_misma_moneda ?? 0;
                      const saldo = r.saldo_misma_moneda ?? r.total;
                      return (
                        <TableRow
                          key={r.id}
                          className="cursor-pointer"
                          onClick={() => abrirCobros(r)}
                        >
                          <TableCell className="max-w-[140px]">
                            <p className="text-sm font-medium tabular-nums">{r.numero}</p>
                          </TableCell>
                          <TableCell className="max-w-[200px]">
                            <p className="truncate text-sm text-foreground">{r.cliente || "—"}</p>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {etiquetaEtapaOt(r.ot_etapa, r.ot_estado)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-medium">
                            {formatMonto(r.total, r.moneda)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-medium">
                            {formatMonto(pagado, r.moneda)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-medium">
                            {saldo <= 0.009 ?
                              <span className="font-medium text-green-700 dark:text-green-400">Pagado</span>
                            : (
                              <span className="text-destructive">{formatMonto(saldo, r.moneda)}</span>
                            )}
                          </TableCell>
                          <TableCell className="max-w-[140px]">
                            <p className="truncate text-sm text-muted-foreground">
                              {r.vendedor_nombre?.trim() || "—"}
                            </p>
                          </TableCell>
                          <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                            {formatoFecha(r.created_at)}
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

      <VentaCobrosDialog
        open={cobrosAbierto}
        onOpenChange={(open) => {
          setCobrosAbierto(open);
          if (!open) setFilaCobros(null);
        }}
        presupuestoId={filaCobros?.id ?? null}
        rowResumen={filaCobros}
        onDatosCambiaron={recargar}
      />
    </div>
  );
}
