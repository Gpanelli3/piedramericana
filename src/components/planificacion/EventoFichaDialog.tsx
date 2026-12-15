"use client";

import { useState, type ReactNode } from "react";
import { ConstanciaEntregaDialog } from "@/components/planificacion/ConstanciaEntregaDialog";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarClock, CircleCheck, Eye, MapPin, Pencil, Phone, Printer, StickyNote, Users, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PlanEvento } from "@/lib/planificacion-api";
import { textoChoque } from "@/lib/planificacion-reglas";
import { urlWhatsapp } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";
import { datosEvento, etiquetaHecho, motivoNoTildar } from "@/components/planificacion/PlanEventoCard";
import { COLOR_HECHO, horaCorta } from "@/components/planificacion/plan-ui";

type Props = {
  evento: PlanEvento | null;
  onOpenChange: (open: boolean) => void;
  /** Personas que ya tienen otro trabajo a esa hora (para avisarlo acá también). */
  choques?: string[];
  onEditar: (ev: PlanEvento) => void;
  onVer: (ev: PlanEvento) => void;
  /** Marca la entrega como hecha (ya confirmada acá). */
  onEntregada: (ev: PlanEvento) => void;
  busy?: boolean;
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

/** Acción secundaria de la ficha: ícono arriba y texto abajo, todas del mismo ancho. */
function BotonAccion({ icono, onClick, children }: { icono: ReactNode; onClick: () => void; children: ReactNode }) {
  return (
    <Button
      variant="outline"
      className="h-auto min-w-0 flex-col gap-1.5 whitespace-normal px-2 py-2.5 text-center text-xs leading-tight"
      onClick={onClick}
    >
      {icono}
      {children}
    </Button>
  );
}

/** Ficha de un trabajo del calendario: todo lo de la venta y la obra, con acceso a editarlo. */
export function EventoFichaDialog({
  evento: ev,
  onOpenChange,
  choques = [],
  onEditar,
  onVer,
  onEntregada,
  busy = false,
}: Props) {
  const [constanciaAbierta, setConstanciaAbierta] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  if (!ev) return <Dialog open={false} onOpenChange={onOpenChange} />;

  const d = datosEvento(ev);
  const ot = ev.ot;
  const sinAgendar = !ev.fecha;
  const cuandoRaw = sinAgendar
    ? "Sin agendar"
    : `${format(parseISO(ev.fecha), "EEEE d 'de' MMMM", { locale: es })}${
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

  const entregaPendiente = ev.tipo === "entrega" && ev.estado === "pendiente";
  const motivo = entregaPendiente ? motivoNoTildar(ev) : null;

  return (
    <Dialog
      open
      onOpenChange={(abierto) => {
        setConfirmando(false);
        onOpenChange(abierto);
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <span className={cn("flex w-fit items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold", d.color.chip)}>
            {d.icono}
            {d.etiqueta}
          </span>
          <DialogTitle className="text-xl">{d.titulo}</DialogTitle>
          {d.linea ? <DialogDescription>{d.linea}</DialogDescription> : null}
        </DialogHeader>

        {ev.estado === "hecho" ? (
          <p className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold", COLOR_HECHO.fondo)}>
            <CircleCheck className={cn("h-5 w-5 shrink-0", COLOR_HECHO.icono)} aria-hidden />
            <span>
              {etiquetaHecho(ev)}
              {ev.hecho_en ? (
                <span className="font-normal text-muted-foreground">
                  {" "}
                  el {format(parseISO(ev.hecho_en), "d/M 'a las' HH:mm")}
                </span>
              ) : null}
            </span>
          </p>
        ) : null}

        <div className="divide-y divide-border">
          <Fila icono={<CalendarClock className="h-4 w-4" />} titulo="Cuándo">
            <span>{cuando}</span>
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

          {sinAgendar ? null : (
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
          )}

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

        {entregaPendiente && confirmando && !motivo ? (
          <div role="group" aria-label="Confirmar entrega" className="space-y-3 rounded-lg border bg-muted/50 p-3">
            <div className="text-sm">
              <p className="font-semibold">¿Ya se entregó este trabajo?</p>
              <p className="text-muted-foreground">
                La OT queda como entregada. Desde el calendario no se puede deshacer.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button autoFocus variant="outline" onClick={() => setConfirmando(false)}>
                Cancelar
              </Button>
              <Button
                disabled={busy}
                onClick={() => {
                  setConfirmando(false);
                  onEntregada(ev);
                }}
              >
                <CircleCheck className="mr-1 h-4 w-4" />
                Sí, entregada
              </Button>
            </div>
          </div>
        ) : ev.tipo === "entrega" ? (
          <div className="space-y-2 pt-1">
            <div className="grid auto-cols-fr grid-flow-col gap-2">
              {ot ? (
                <>
                  <BotonAccion icono={<Printer />} onClick={() => setConstanciaAbierta(true)}>
                    Imprimir constancia
                  </BotonAccion>
                  <BotonAccion icono={<Eye />} onClick={() => onVer(ev)}>
                    Ver OT
                  </BotonAccion>
                </>
              ) : null}
              <BotonAccion icono={<Pencil />} onClick={() => onEditar(ev)}>
                {editarLabel}
              </BotonAccion>
            </div>
            {entregaPendiente ? (
              <Button className="w-full" disabled={busy || motivo !== null} onClick={() => setConfirmando(true)}>
                <CircleCheck className="h-4 w-4" />
                Entregada
              </Button>
            ) : null}
            {motivo ? (
              <p className="text-center text-xs text-amber-700 dark:text-amber-300">
                No se puede marcar entregada: {motivo.charAt(0).toLowerCase() + motivo.slice(1)}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {ev.tipo === "medicion" && ev.medicion && ev.estado === "pendiente" ? (
              <Button variant="outline" onClick={() => onVer(ev)}>
                <Eye className="mr-1 h-4 w-4" />
                Ver medición
              </Button>
            ) : null}
            {sinAgendar ? null : (
              <Button onClick={() => onEditar(ev)}>
                <Pencil className="mr-1 h-4 w-4" />
                {editarLabel}
              </Button>
            )}
          </div>
        )}

        {constanciaAbierta ? (
          <ConstanciaEntregaDialog evento={ev} onClose={() => setConstanciaAbierta(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
