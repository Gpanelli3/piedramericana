"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { PIEZA_COLORS, PlanCorteCroquis } from "@/components/presupuesto/PlanCorteCroquis";
import { fetchConciliacionSemana } from "@/lib/conciliacion-api";
import {
  DIAS_TALLER_ANTES,
  lunesDeSemana,
  sumarDias,
  type CorteConciliado,
  type GrupoPiedra,
} from "@/lib/conciliacion";
import { cn } from "@/lib/utils";

function fmtM2(n: number): string {
  return n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function medida(a: number, b: number): string {
  const f = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 1 });
  return `${f(Math.max(a, b))}×${f(Math.min(a, b))}`;
}

function rangoSemana(lunes: Date): string {
  const viernes = sumarDias(lunes, 4);
  const mes = (d: Date) => d.toLocaleDateString("es-AR", { month: "long" });
  return lunes.getMonth() === viernes.getMonth()
    ? `${lunes.getDate()} al ${viernes.getDate()} de ${mes(viernes)}`
    : `${lunes.getDate()} de ${mes(lunes)} al ${viernes.getDate()} de ${mes(viernes)}`;
}

function Etiqueta({ children, tono }: { children: React.ReactNode; tono: "ok" | "aviso" | "neutro" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1",
        tono === "ok" && "bg-emerald-50 text-emerald-800 ring-emerald-200",
        tono === "aviso" && "bg-amber-50 text-amber-800 ring-amber-200",
        tono === "neutro" && "bg-muted text-muted-foreground ring-border",
      )}
    >
      {children}
    </span>
  );
}

function Corte({
  corte,
  numero,
  colorDeOt,
}: {
  corte: CorteConciliado;
  numero: number;
  colorDeOt: (otId: string) => string;
}) {
  const { plancha } = corte;
  const otDePieza = new Map(corte.piezas.map((p) => [p.key, p.otId]));
  return (
    <div className="grid gap-4 border-t border-border/60 px-4 py-4 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center">
      <div className="overflow-hidden rounded-lg border border-border bg-muted/20 p-1.5">
        <PlanCorteCroquis
          plancha={plancha}
          className="mx-auto h-36 w-full"
          colorDePieza={(key) => colorDeOt(otDePieza.get(key) ?? "")}
        />
      </div>
      <div className="min-w-0 space-y-1.5">
        <p className="text-sm text-foreground tabular-nums">
          <span className="font-medium">
            Corte {numero} · {plancha.bulto} · {plancha.largoCm}×{plancha.anchoCm} cm
          </span>
          {plancha.esRetazo ? (
            <span className="ml-2 inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 align-middle text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
              Sobrante
            </span>
          ) : null}
          <span className="ml-2 text-xs text-muted-foreground">
            {Math.round(plancha.pctAprovechado)} % aprovechado
          </span>
        </p>
        <ul className="space-y-0.5">
          {corte.piezas.map((p) => (
            <li key={p.key} className="flex items-center gap-2 text-xs text-foreground">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ background: colorDeOt(p.otId) }}
                aria-hidden
              />
              <span className="min-w-0 truncate">
                {p.cliente} · {p.tituloOt} · {p.label}{" "}
                <span className="tabular-nums text-muted-foreground">{medida(p.largoCm, p.anchoCm)}</span>
              </span>
            </li>
          ))}
        </ul>
        {plancha.sobrantes.length > 0 ? (
          <p className="text-xs text-muted-foreground tabular-nums">
            Quedan para Stock: {plancha.sobrantes.map((s) => medida(s.largoCm, s.anchoCm)).join(", ")}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function BloquePiedra({ grupo }: { grupo: GrupoPiedra }) {
  const [abierto, setAbierto] = useState(true);
  const colores = useMemo(() => {
    const m = new Map<string, string>();
    grupo.ots.forEach((o, i) => m.set(o.otId, PIEZA_COLORS[i % PIEZA_COLORS.length]!));
    return m;
  }, [grupo.ots]);
  const colorDeOt = (otId: string) => colores.get(otId) ?? PIEZA_COLORS[0]!;

  const nTrabajos = grupo.ots.length + grupo.otsEsperandoMedidas.length;
  const ahorra = grupo.cortes.length > 0 && grupo.cortes.length < grupo.cortesPorSeparado;
  const soloEsperando = grupo.ots.length === 0 && grupo.otsEsperandoMedidas.length > 0;

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <Collapsible open={abierto} onOpenChange={setAbierto}>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-muted/40"
          >
            <ChevronDown
              className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", !abierto && "-rotate-90")}
              aria-hidden
            />
            <span className="text-sm font-semibold text-foreground">{grupo.piedraLabel}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {nTrabajos} trabajo{nTrabajos === 1 ? "" : "s"}
              {grupo.m2Piezas > 0 ? ` · ${fmtM2(grupo.m2Piezas)} m²` : ""}
            </span>
            <span className="ml-auto flex flex-wrap gap-1.5">
              {ahorra ? (
                <Etiqueta tono="ok">
                  {grupo.cortes.length} corte{grupo.cortes.length === 1 ? "" : "s"} en vez de{" "}
                  {grupo.cortesPorSeparado}
                </Etiqueta>
              ) : null}
              {grupo.piezasSinCabida.length > 0 ? <Etiqueta tono="aviso">Falta piedra</Etiqueta> : null}
              {soloEsperando ? <Etiqueta tono="neutro">Esperando medidas</Etiqueta> : null}
            </span>
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          {grupo.cortes.map((c, i) => (
            <Corte key={`${c.plancha.chapaId}-${i}`} corte={c} numero={i + 1} colorDeOt={colorDeOt} />
          ))}

          {grupo.piezasSinCabida.length > 0 ? (
            <div className="flex gap-2 border-t border-amber-200/70 bg-amber-50/60 px-4 py-3 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <div className="min-w-0">
                <p>No hay piedra en Stock para estas piezas:</p>
                <ul className="mt-1 space-y-0.5 text-xs">
                  {grupo.piezasSinCabida.map((p, i) => (
                    <li key={i}>
                      {p.cliente} · {p.tituloOt} · {p.label}{" "}
                      <span className="tabular-nums">{medida(p.largoCm, p.anchoCm)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}

          {grupo.otsEsperandoMedidas.length > 0 ? (
            <div className="border-t border-border/60 bg-muted/20 px-4 py-3">
              <p className="text-xs font-medium text-muted-foreground">Esperando medidas</p>
              <ul className="mt-1 space-y-0.5 text-xs text-foreground">
                {grupo.otsEsperandoMedidas.map((o) => (
                  <li key={o.otId}>
                    {o.cliente} · {o.titulo}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}

export function VistaConciliacion() {
  const [lunes, setLunes] = useState(() => lunesDeSemana(new Date()));
  const [grupos, setGrupos] = useState<GrupoPiedra[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    setCargando(true);
    setError(null);
    void fetchConciliacionSemana(lunes).then((res) => {
      if (cancel) return;
      setCargando(false);
      if (res.error) setError("No se pudieron cargar los trabajos de la semana.");
      setGrupos(res.data);
    });
    return () => {
      cancel = true;
    };
  }, [lunes]);

  const totalTrabajos = grupos.reduce((s, g) => s + g.ots.length + g.otsEsperandoMedidas.length, 0);
  const totalM2 = grupos.reduce((s, g) => s + g.m2Piezas, 0);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-background">
      <header className="border-b border-border bg-card px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl" data-guia="modulo-titulo">
            Conciliación
            {cargando ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">Actualizando…</span>
            ) : null}
          </h1>
          <div className="flex items-center gap-1 rounded-full border border-border bg-background p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-full"
              aria-label="Semana anterior"
              onClick={() => setLunes((l) => sumarDias(l, -7))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-1 text-sm font-medium tabular-nums">{rangoSemana(lunes)}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-full"
              aria-label="Semana siguiente"
              onClick={() => setLunes((l) => sumarDias(l, 7))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5" aria-hidden />
            Taller: {DIAS_TALLER_ANTES} días antes de la entrega
          </span>
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">
            {totalTrabajos} trabajo{totalTrabajos === 1 ? "" : "s"} · {fmtM2(totalM2)} m² · {grupos.length}{" "}
            piedra{grupos.length === 1 ? "" : "s"}
          </span>
        </div>
      </header>

      <main className="space-y-3 p-4 sm:p-6">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {!cargando && !error && grupos.length === 0 ? (
          <div className="rounded-xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
            No hay trabajos para el taller en esta semana.
          </div>
        ) : null}
        {grupos.map((g) => (
          <BloquePiedra key={g.piedraKey} grupo={g} />
        ))}
      </main>
    </div>
  );
}
