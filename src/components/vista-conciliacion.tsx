"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, Clock, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PIEZA_COLORS, PlanCorteCroquis } from "@/components/presupuesto/PlanCorteCroquis";
import { descargarHojasCorte } from "@/components/produccion/descargarRotuloOt";
import { useStock } from "@/contexts/StockContext";
import { fetchConciliacionSemana } from "@/lib/conciliacion-api";
import {
  aprobarCortesCompartidos,
  cortarPorSeparado,
  deshacerAprobacionCorte,
  listAprobacionesPendientes,
  listCortadosSemana,
  volverAJuntar,
  type AprobacionCorte,
} from "@/lib/cortes-compartidos-api";
import {
  armarAprobacion,
  DIAS_TALLER_ANTES,
  lunesDeSemana,
  sumarDias,
  type CorteConciliado,
  type GrupoPiedra,
} from "@/lib/conciliacion";
import { hojaDeCorteConciliado } from "@/lib/hoja-corte";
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

/** " · entrega 25/11" */
function fmtEntrega(fecha: string | null): string {
  if (!fecha) return "";
  const [, m, d] = fecha.split("-");
  return ` · entrega ${d}/${m}`;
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
  entregaDeOt,
}: {
  corte: CorteConciliado;
  numero: number;
  colorDeOt: (otId: string) => string;
  entregaDeOt: (otId: string) => string;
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
                <span className="tabular-nums text-muted-foreground">
                  {medida(p.largoCm, p.anchoCm)}
                  {entregaDeOt(p.otId)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function trabajosDe(g: GrupoPiedra): number {
  return g.ots.length + g.otsEsperandoMedidas.length + g.otsSinPiezas.length;
}

/** Corte aprobado, pendiente o ya hecho: dibujo, hoja para el taller y opción de deshacer. */
function BloqueAprobado({
  aprobacion,
  cortado = false,
  onDeshacer,
}: {
  aprobacion: AprobacionCorte;
  cortado?: boolean;
  onDeshacer?: () => void;
}) {
  const [bajando, setBajando] = useState(false);
  const bajarHoja = async () => {
    setBajando(true);
    const res = await descargarHojasCorte(
      aprobacion.cortes.map((c) => hojaDeCorteConciliado(c, aprobacion.piedraLabel)),
    );
    setBajando(false);
    if (res.error) toast.error(res.error.message);
    else toast.success("Hoja de corte descargada.");
  };
  const otIds = [...new Set(aprobacion.cortes.flatMap((c) => c.otIds))];
  const pieza = aprobacion.cortes[0]?.piezas[0];
  const colorDeOt = (otId: string) =>
    PIEZA_COLORS[Math.max(0, otIds.indexOf(otId)) % PIEZA_COLORS.length]!;
  return (
    <Collapsible
      defaultOpen={!cortado}
      className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
        <CollapsibleTrigger asChild>
          <button type="button" className="group flex min-w-0 basis-full items-center gap-x-3 text-left sm:flex-1 sm:basis-0">
            <ChevronDown
              className="h-4 w-4 shrink-0 -rotate-90 text-muted-foreground transition-transform group-data-[state=open]:rotate-0"
              aria-hidden
            />
            <span className="flex min-w-0 flex-wrap items-center gap-x-3">
              <span className="text-sm font-semibold text-foreground">{aprobacion.piedraLabel}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {cortado && otIds.length === 1 && pieza
                  ? `${pieza.cliente} · ${pieza.tituloOt}`
                  : `${otIds.length} trabajo${otIds.length === 1 ? "" : "s"}`}
                {cortado ? ` · ${aprobacion.cortes.map((c) => c.plancha.bulto).join(", ")}` : ""}
              </span>
            </span>
          </button>
        </CollapsibleTrigger>
        <span className="ml-auto flex items-center gap-2">
          {cortado ? null : <Etiqueta tono="ok">Aprobado</Etiqueta>}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={bajando}
            onClick={() => void bajarHoja()}
            data-guia="conciliacion-hoja"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden />
            Hoja de corte
          </Button>
          {aprobacion.empezada || !onDeshacer ? null : (
            <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={onDeshacer}>
              Deshacer
            </Button>
          )}
        </span>
      </div>
      <CollapsibleContent>
        {aprobacion.cortes.map((c, i) => (
          <Corte key={c.plancha.chapaId} corte={c} numero={i + 1} colorDeOt={colorDeOt} entregaDeOt={() => ""} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

function BloquePiedra({
  grupo,
  conFecha = false,
  guardando,
  onAprobar,
  onSeparar,
  onJuntar,
}: {
  grupo: GrupoPiedra;
  conFecha?: boolean;
  guardando: boolean;
  onAprobar: (grupo: GrupoPiedra) => void;
  onSeparar: (grupo: GrupoPiedra) => void;
  onJuntar: (grupo: GrupoPiedra) => void;
}) {
  const [abierto, setAbierto] = useState(!grupo.porSeparado);
  const colores = useMemo(() => {
    const m = new Map<string, string>();
    grupo.ots.forEach((o, i) => m.set(o.otId, PIEZA_COLORS[i % PIEZA_COLORS.length]!));
    return m;
  }, [grupo.ots]);
  const colorDeOt = (otId: string) => colores.get(otId) ?? PIEZA_COLORS[0]!;

  const entregaDeOt = (otId: string) => {
    const ot = conFecha ? grupo.ots.find((o) => o.otId === otId) : null;
    return ot ? fmtEntrega(ot.fechaEntrega) : "";
  };

  const nTrabajos = trabajosDe(grupo);
  const menosCortes = grupo.cortes.length > 0 && grupo.cortes.length < grupo.cortesPorSeparado;
  // Solo se aprueba si ahorra y entra todo; si no, cada OT sigue con su plancha.
  const sePuedeAprobar = grupo.ahorra && grupo.piezasSinCabida.length === 0;
  const soloEsperando = grupo.ots.length === 0 && grupo.otsEsperandoMedidas.length > 0;

  return (
    <section
      className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
      data-guia="conciliacion-piedra"
    >
      <Collapsible open={abierto} onOpenChange={setAbierto}>
        <div className={cn("flex flex-wrap items-center", grupo.porSeparado && "bg-muted/40")}>
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-muted/40"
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
                {menosCortes ? (
                  <Etiqueta tono="ok">
                    {grupo.cortes.length} corte{grupo.cortes.length === 1 ? "" : "s"} en vez de{" "}
                    {grupo.cortesPorSeparado}
                  </Etiqueta>
                ) : null}
                {grupo.piezasSinCabida.length > 0 ? <Etiqueta tono="aviso">Falta piedra</Etiqueta> : null}
                {soloEsperando ? <Etiqueta tono="neutro">Esperando medidas</Etiqueta> : null}
                {grupo.porSeparado ? <Etiqueta tono="neutro">Por separado</Etiqueta> : null}
              </span>
            </button>
          </CollapsibleTrigger>
          {grupo.porSeparado ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mr-4 h-8 text-xs"
              disabled={guardando}
              onClick={() => onJuntar(grupo)}
            >
              Volver a juntar
            </Button>
          ) : null}
        </div>
        <CollapsibleContent>
          {grupo.cortes.map((c, i) => (
            <Corte key={`${c.plancha.chapaId}-${i}`} corte={c} numero={i + 1} colorDeOt={colorDeOt} entregaDeOt={entregaDeOt} />
          ))}

          {sePuedeAprobar ? (
            <div className="flex flex-wrap justify-end gap-2 border-t border-border/60 px-4 py-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9"
                disabled={guardando}
                onClick={() => onSeparar(grupo)}
              >
                Cortar por separado
              </Button>
              <Button type="button" size="sm" className="h-9" onClick={() => onAprobar(grupo)} data-guia="conciliacion-aprobar">
                Aprobar y reservar
              </Button>
            </div>
          ) : null}

          {grupo.piezasSinCabida.length > 0 ? (
            <div className="flex gap-2 border-t border-amber-200/70 bg-amber-50/60 px-4 py-3 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <div className="min-w-0">
                <p>No hay piedra en Stock para estas piezas:</p>
                <ul className="mt-1 space-y-0.5 text-xs">
                  {grupo.piezasSinCabida.map((p, i) => (
                    <li key={i}>
                      {p.cliente} · {p.tituloOt} · {p.label}{" "}
                      <span className="tabular-nums">
                        {medida(p.largoCm, p.anchoCm)}
                        {entregaDeOt(p.otId)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}

          {[
            { titulo: "Esperando medidas", ots: grupo.otsEsperandoMedidas },
            { titulo: "Sin piezas con largo y ancho", ots: grupo.otsSinPiezas },
          ]
            .filter((l) => l.ots.length > 0)
            .map((l) => (
              <div key={l.titulo} className="border-t border-border/60 bg-muted/20 px-4 py-3">
                <p className="text-xs font-medium text-muted-foreground">{l.titulo}</p>
                <ul className="mt-1 space-y-0.5 text-xs text-foreground">
                  {l.ots.map((o) => (
                    <li key={o.otId}>
                      {o.cliente} · {o.titulo}
                      {conFecha ? fmtEntrega(o.fechaEntrega) : ""}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}

function ResumenAprobacion({ grupo }: { grupo: GrupoPiedra }) {
  const { cortes, liberar } = armarAprobacion(grupo);
  const lineas = [
    { titulo: "Se reserva", planchas: cortes.map((c) => c.plancha) },
    { titulo: "Vuelve a estar disponible", planchas: liberar },
  ].filter((l) => l.planchas.length > 0);
  return (
    <div className="space-y-3 text-sm text-foreground">
      {lineas.map((l) => (
        <div key={l.titulo}>
          <p className="text-xs font-medium text-muted-foreground">{l.titulo}</p>
          <ul className="mt-1 space-y-0.5 tabular-nums">
            {l.planchas.map((p) => (
              <li key={p.bulto}>
                {p.bulto} · {p.largoCm}×{p.anchoCm} cm
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function VistaConciliacion() {
  const [pestana, setPestana] = useState<"pendientes" | "cortados">("pendientes");
  const [lunes, setLunes] = useState(() => lunesDeSemana(new Date()));
  const [grupos, setGrupos] = useState<GrupoPiedra[]>([]);
  const [atrasados, setAtrasados] = useState<GrupoPiedra[]>([]);
  const [sinFecha, setSinFecha] = useState<GrupoPiedra[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aprobaciones, setAprobaciones] = useState<AprobacionCorte[]>([]);
  const [cortadas, setCortadas] = useState<AprobacionCorte[]>([]);
  const [porAprobar, setPorAprobar] = useState<GrupoPiedra | null>(null);
  const [porDeshacer, setPorDeshacer] = useState<AprobacionCorte | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [version, setVersion] = useState(0);
  const { reloadChapas } = useStock();

  const guardar = useCallback(
    async (accion: () => Promise<{ error: Error | null }>, listo: string) => {
      setGuardando(true);
      const res = await accion();
      setGuardando(false);
      setPorAprobar(null);
      setPorDeshacer(null);
      if (res.error) toast.error(res.error.message);
      else toast.success(listo);
      setVersion((v) => v + 1);
      await reloadChapas();
    },
    [reloadChapas],
  );

  const separar = (g: GrupoPiedra) =>
    void guardar(() => cortarPorSeparado(g), "Cada trabajo se corta con su plancha.");
  const juntar = (g: GrupoPiedra) =>
    void guardar(() => volverAJuntar(g), "Volvió la propuesta para cortarlos juntos.");
  /** Al cambiar la decisión la tarjeta se arma de nuevo: contraída o abierta según corresponda. */
  const claveDe = (g: GrupoPiedra) => `${g.piedraKey}${g.porSeparado ? "-separado" : ""}`;
  const accionesPiedra = { guardando, onAprobar: setPorAprobar, onSeparar: separar, onJuntar: juntar };

  useEffect(() => {
    let cancel = false;
    setCargando(true);
    setError(null);
    void Promise.all([
      fetchConciliacionSemana(lunes),
      listAprobacionesPendientes(),
      listCortadosSemana(lunes),
    ]).then(([res, apr, cor]) => {
      if (cancel) return;
      setCargando(false);
      setAprobaciones(apr.data);
      setCortadas(cor.data);
      if (res.error || apr.error || cor.error) setError("No se pudieron cargar los trabajos de la semana.");
      setGrupos(res.data);
      setAtrasados(res.atrasados);
      setSinFecha(res.sinFecha);
    });
    return () => {
      cancel = true;
    };
  }, [lunes, version]);

  const totalTrabajos = grupos.reduce((s, g) => s + trabajosDe(g), 0);
  const trabajosCortados = new Set(cortadas.flatMap((a) => a.cortes.flatMap((c) => c.otIds))).size;
  const planchasCortadas = cortadas.reduce((s, a) => s + a.cortes.length, 0);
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
          <div
            className="flex items-center gap-1 rounded-full border border-border bg-background p-0.5"
            data-guia="conciliacion-semana"
          >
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
          {pestana === "pendientes" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" aria-hidden />
              Taller: {DIAS_TALLER_ANTES} días antes de la entrega
            </span>
          ) : null}
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">
            {pestana === "pendientes"
              ? `${totalTrabajos} trabajo${totalTrabajos === 1 ? "" : "s"} · ${fmtM2(totalM2)} m² · ${grupos.length} piedra${grupos.length === 1 ? "" : "s"}`
              : `${trabajosCortados} trabajo${trabajosCortados === 1 ? "" : "s"} · ${planchasCortadas} plancha${planchasCortadas === 1 ? "" : "s"}`}
          </span>
        </div>
      </header>

      <main className="space-y-3 p-4 sm:p-6">
        <Tabs value={pestana} onValueChange={(v) => setPestana(v as typeof pestana)} className="pb-2">
          <TabsList data-guia="conciliacion-pestanas">
            <TabsTrigger value="pendientes">Pendientes</TabsTrigger>
            <TabsTrigger value="cortados">Cortados</TabsTrigger>
          </TabsList>
        </Tabs>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {pestana === "pendientes" ? (
          <>
            {aprobaciones.length > 0 ? (
              <>
                <h2 className="text-sm font-semibold text-foreground">Aprobados, sin cortar</h2>
                {aprobaciones.map((a) => (
                  <BloqueAprobado key={a.aprobacionId} aprobacion={a} onDeshacer={() => setPorDeshacer(a)} />
                ))}
              </>
            ) : null}
            {atrasados.length > 0 ? (
              <>
                <h2 className="pt-3 text-sm font-semibold text-foreground first:pt-0">Atrasados</h2>
                {atrasados.map((g) => (
                  <BloquePiedra key={`atrasado-${claveDe(g)}`} grupo={g} conFecha {...accionesPiedra} />
                ))}
              </>
            ) : null}
            {atrasados.length > 0 || aprobaciones.length > 0 ? (
              <h2 className="pt-3 text-sm font-semibold text-foreground">Semana del {rangoSemana(lunes)}</h2>
            ) : null}
            {!cargando && !error && grupos.length === 0 ? (
              <div className="rounded-xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
                No hay trabajos para el taller en esta semana.
              </div>
            ) : null}
            {grupos.map((g) => (
              <BloquePiedra key={claveDe(g)} grupo={g} {...accionesPiedra} />
            ))}
            {sinFecha.length > 0 ? (
              <>
                <h2 className="pt-3 text-sm font-semibold text-foreground">Sin fecha de entrega</h2>
                {sinFecha.map((g) => (
                  <BloquePiedra key={`sin-fecha-${claveDe(g)}`} grupo={g} {...accionesPiedra} />
                ))}
              </>
            ) : null}
          </>
        ) : (
          <>
            {!cargando && !error && cortadas.length === 0 ? (
              <div className="rounded-xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
                No hay trabajos cortados en esta semana.
              </div>
            ) : null}
            {cortadas.map((a) => (
              <BloqueAprobado key={a.aprobacionId} aprobacion={a} cortado />
            ))}
          </>
        )}
      </main>

      <Dialog open={porAprobar != null} onOpenChange={(o) => !o && !guardando && setPorAprobar(null)}>
        <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Aprobar y reservar</DialogTitle>
          </DialogHeader>
          {porAprobar ? <ResumenAprobacion grupo={porAprobar} /> : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={guardando} onClick={() => setPorAprobar(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={guardando}
              onClick={() => {
                const g = porAprobar;
                if (g) void guardar(() => aprobarCortesCompartidos(g), "Corte aprobado. La plancha quedó reservada.");
              }}
            >
              {guardando ? "Guardando…" : "Aprobar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={porDeshacer != null} onOpenChange={(o) => !o && !guardando && setPorDeshacer(null)}>
        <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Deshacer corte aprobado</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-foreground">
            Se libera {porDeshacer?.cortes.map((c) => c.plancha.bulto).join(", ")} y cada orden recupera la
            plancha que tenía, si sigue disponible.
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={guardando} onClick={() => setPorDeshacer(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={guardando}
              onClick={() => {
                const a = porDeshacer;
                if (a) void guardar(() => deshacerAprobacionCorte(a.aprobacionId), "Corte deshecho.");
              }}
            >
              {guardando ? "Guardando…" : "Deshacer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
