"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { descargarConstanciaEntrega } from "@/components/planificacion/descargarConstanciaEntrega";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarClock, Eye, MapPin, Pencil, Phone, Printer, StickyNote, Users, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PlanEvento } from "@/lib/planificacion-api";
import { textoChoque } from "@/lib/planificacion-reglas";
import { urlWhatsapp } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";
import { datosEvento } from "@/components/planificacion/PlanEventoCard";
import { horaCorta } from "@/components/planificacion/plan-ui";

type Props = {
  evento: PlanEvento | null;
  onOpenChange: (open: boolean) => void;
  /** Personas que ya tienen otro trabajo a esa hora (para avisarlo acá también). */
  choques?: string[];
  onEditar: (ev: PlanEvento) => void;
  onVer: (ev: PlanEvento) => void;
};

/** Link a Google Maps: la ubicación marcada en el presupuesto o, si no hay, la dirección escrita. */
function urlMapa(lat: number | null | undefined, lng: number | null | undefined, direccion: string): string | null {
  if (typeof lat === "number" && typeof lng === "number") {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  const d = direccion.trim();
  if (!d || d === "—") return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d)}`;
}

function Fila({ icono, titulo, children }: { icono: ReactNode; titulo: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 py-2.5">
      <span className="mt-0.5 shrink-0 text-muted-foreground">{icono}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{titulo}</p>
        <div className="text-sm">{children}</div>
      </div>
    </div>
  );
}

/** Ficha de un trabajo del calendario: todo lo de la venta y la obra, con acceso a editarlo. */
export function EventoFichaDialog({ evento: ev, onOpenChange, choques = [], onEditar, onVer }: Props) {
  const [imprimiendo, setImprimiendo] = useState(false);
  if (!ev) return <Dialog open={false} onOpenChange={onOpenChange} />;

  const d = datosEvento(ev);
  const ot = ev.ot;
  const cuandoRaw = `${format(parseISO(ev.fecha), "EEEE d 'de' MMMM", { locale: es })}${
    ev.hora_desde ? ` · ${horaCorta(ev.hora_desde)}${ev.hora_hasta ? ` a ${horaCorta(ev.hora_hasta)}` : ""}` : " · Sin hora"
  }`;
  const cuando = cuandoRaw.charAt(0).toUpperCase() + cuandoRaw.slice(1);
  // Si no hay dirección, la referencia ya se muestra como dirección: no repetirla.
  const referencia = ot?.referenciaObra && ot.referenciaObra !== d.direccion ? ot.referenciaObra : "";
  const mapa = urlMapa(ot?.obraLat, ot?.obraLng, d.direccion);
  const whatsapp = d.telefono ? urlWhatsapp(d.telefono) : null;
  const contacto = ot?.contacto && ot.contacto !== d.titulo ? ot.contacto : "";
  const editarLabel =
    ev.tipo === "entrega" ? "Editar entrega" : ev.tipo === "medicion" ? "Editar medición" : "Editar tarea";

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <span className={cn("flex w-fit items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold", d.color.chip)}>
            {d.icono}
            {d.etiqueta}
          </span>
          <DialogTitle className="text-xl">{d.titulo}</DialogTitle>
          {d.linea ? <DialogDescription>{d.linea}</DialogDescription> : null}
        </DialogHeader>

        <div className="divide-y divide-border">
          <Fila icono={<CalendarClock className="h-4 w-4" />} titulo="Cuándo">
            <span>{cuando}</span>
            {ev.estado === "hecho" ? <span className="ml-1.5 text-emerald-700 dark:text-emerald-300">· Hecho</span> : null}
          </Fila>

          {ev.tipo !== "tarea" || d.direccion ? (
            <Fila icono={<MapPin className="h-4 w-4" />} titulo="Dónde">
              {d.direccion ? <p>{d.direccion}</p> : <p className="text-muted-foreground">Sin dirección cargada</p>}
              {referencia ? <p className="text-xs text-muted-foreground">Referencia: {referencia}</p> : null}
              {mapa ? (
                <a
                  href={mapa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-amber-800 hover:underline dark:text-amber-300"
                >
                  Abrir en el mapa
                </a>
              ) : null}
            </Fila>
          ) : null}

          {d.telefono || contacto ? (
            <Fila icono={<Phone className="h-4 w-4" />} titulo="Contacto">
              {contacto ? <p>{contacto}</p> : null}
              {d.telefono ? (
                whatsapp ? (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-700 hover:underline dark:text-emerald-300"
                  >
                    {d.telefono}
                  </a>
                ) : (
                  <p>{d.telefono}</p>
                )
              ) : null}
            </Fila>
          ) : null}

          <Fila icono={<Users className="h-4 w-4" />} titulo="Quiénes van">
            {ev.empleados.length > 0 ? (
              <p>
                {ev.empleados.map((e, i) => (
                  <span
                    key={e.id}
                    className={choques.includes(e.nombre) ? "font-semibold text-rose-700 dark:text-rose-300" : undefined}
                  >
                    {i > 0 ? ", " : ""}
                    {e.nombre}
                  </span>
                ))}
              </p>
            ) : (
              <p className="text-muted-foreground">Sin asignar</p>
            )}
            {choques.length > 0 ? (
              <p className="text-xs text-rose-700 dark:text-rose-300">{textoChoque(choques)}</p>
            ) : null}
          </Fila>

          {ot ? (
            <Fila icono={<Package className="h-4 w-4" />} titulo="Trabajo">
              <p>{ot.materialLabel}</p>
              {ot.m2Display && ot.m2Display !== "—" ? (
                <p className="text-xs text-muted-foreground">{ot.m2Display}</p>
              ) : null}
            </Fila>
          ) : null}

          {ev.notas?.trim() && ev.tipo !== "tarea" ? (
            <Fila icono={<StickyNote className="h-4 w-4" />} titulo="Notas">
              <p className="whitespace-pre-line">{ev.notas}</p>
            </Fila>
          ) : null}
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {ev.tipo === "entrega" && ot ? (
            <>
              <Button
                variant="outline"
                disabled={imprimiendo}
                onClick={() => {
                  setImprimiendo(true);
                  void descargarConstanciaEntrega(ev).then((r) => {
                    setImprimiendo(false);
                    if (r.error) toast.error(r.error.message);
                    else toast.success("Constancia descargada. Imprimila para que la firmen.");
                  });
                }}
              >
                <Printer className="mr-1 h-4 w-4" />
                {imprimiendo ? "Armando…" : "Imprimir constancia"}
              </Button>
              <Button variant="outline" onClick={() => onVer(ev)}>
                <Eye className="mr-1 h-4 w-4" />
                Ver OT
              </Button>
            </>
          ) : null}
          <Button onClick={() => onEditar(ev)}>
            <Pencil className="mr-1 h-4 w-4" />
            {editarLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
