"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Printer, Share2 } from "lucide-react";
import { toast } from "sonner";
import {
  cargarConstanciaEntrega,
  ConstanciaEntregaHojas,
  constanciaEntregaPdf,
  type ConstanciaEntrega,
} from "@/components/planificacion/constanciaEntrega";
import { tituloConstancia } from "@/components/planificacion/ConstanciaEntregaDocumento";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { descargarBlob, puedeCompartirArchivo } from "@/lib/descargar-pdf";
import { imprimirElemento } from "@/lib/imprimir-elemento";
import type { PlanEvento } from "@/lib/planificacion-api";

type Props = {
  evento: PlanEvento;
  onClose: () => void;
};

/** Ancho de una hoja A4 (210 mm) en píxeles CSS. */
const ANCHO_A4_PX = (210 / 25.4) * 96;

/** Vista previa de la constancia de entrega (o de retiro): verla, imprimirla, compartirla o descargarla. */
export function ConstanciaEntregaDialog({ evento, onClose }: Props) {
  const [constancia, setConstancia] = useState<ConstanciaEntrega | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [escala, setEscala] = useState(1);
  const hojaRef = useRef<HTMLDivElement>(null);
  const pdfRef = useRef<Promise<File> | null>(null);

  useEffect(() => {
    let cancelado = false;
    setError(null);
    void cargarConstanciaEntrega(evento).then((r) => {
      if (cancelado) return;
      pdfRef.current = null;
      setConstancia(r.data);
      if (r.error) setError(r.error.message);
    });
    return () => {
      cancelado = true;
    };
  }, [evento]);

  /** El PDF se arma una sola vez; si falla, el próximo intento lo vuelve a armar. */
  const obtenerPdf = useCallback((c: ConstanciaEntrega): Promise<File> => {
    if (!pdfRef.current) {
      const pdf = constanciaEntregaPdf(c);
      pdfRef.current = pdf;
      pdf.catch(() => {
        if (pdfRef.current === pdf) pdfRef.current = null;
      });
    }
    return pdfRef.current;
  }, []);

  // Se arma de entrada: el navegador solo deja compartir si pasa poco tiempo desde el clic.
  useEffect(() => {
    if (!constancia) return;
    // Fuera del efecto: el PDF se dibuja con flushSync, que no puede correr mientras React renderiza.
    const t = window.setTimeout(() => void obtenerPdf(constancia).catch(() => undefined), 0);
    return () => window.clearTimeout(t);
  }, [constancia, obtenerPdf]);

  // En pantallas angostas la hoja se achica para que entre completa a lo ancho.
  const medirVisor = useCallback((visor: HTMLDivElement | null) => {
    if (!visor) return;
    const observer = new ResizeObserver(([entrada]) => {
      setEscala(Math.min(1, entrada.contentRect.width / ANCHO_A4_PX));
    });
    observer.observe(visor);
    return () => observer.disconnect();
  }, []);

  async function conPdf(accion: (pdf: File) => Promise<void> | void, mensajeError: string) {
    if (!constancia) return;
    setOcupado(true);
    try {
      await accion(await obtenerPdf(constancia));
    } catch (e) {
      // Cerró el menú de compartir sin elegir nada.
      if (e instanceof Error && e.name === "AbortError") return;
      toast.error(mensajeError);
    } finally {
      setOcupado(false);
    }
  }

  async function compartir(pdf: File) {
    if (puedeCompartirArchivo(pdf)) {
      await navigator.share({ files: [pdf], title: titulo });
      return;
    }
    descargarBlob(pdf, pdf.name);
    toast.info("Este navegador no permite compartir archivos. Descargamos el PDF para que lo adjuntes.");
  }

  async function imprimir() {
    const hoja = hojaRef.current;
    if (!hoja || !constancia) return;
    try {
      await imprimirElemento(hoja, constancia.nombreArchivo);
    } catch {
      toast.error("No se pudo abrir la impresión.");
    }
  }

  const titulo = constancia ? tituloConstancia(constancia.datos.tipo) : "Constancia de entrega";

  return (
    <Dialog open onOpenChange={(abierto) => (abierto ? undefined : onClose())}>
      <DialogContent className="flex h-[94dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[900px]">
        <DialogHeader className="shrink-0 border-b px-5 py-4 pr-12 text-left">
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>
            {constancia ? `${constancia.datos.cliente} · ${constancia.datos.presupuestoNumero}` : "Vista previa"}
          </DialogDescription>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" disabled={!constancia} onClick={() => void imprimir()}>
              <Printer className="h-4 w-4" />
              Imprimir
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!constancia || ocupado}
              onClick={() => void conPdf(compartir, "No se pudo compartir la constancia.")}
            >
              <Share2 className="h-4 w-4" />
              Compartir
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!constancia || ocupado}
              onClick={() => void conPdf((pdf) => descargarBlob(pdf, pdf.name), "No se pudo descargar la constancia.")}
            >
              <Download className="h-4 w-4" />
              Descargar
            </Button>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto bg-neutral-200 p-3 sm:p-5 dark:bg-neutral-800">
          <div ref={medirVisor}>
            {constancia ? (
              <div className="mx-auto w-fit" style={{ zoom: escala }}>
                <div ref={hojaRef} className="space-y-5 [&>*]:shadow-md">
                  <ConstanciaEntregaHojas datos={constancia.datos} />
                </div>
              </div>
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">{error ?? "Armando la constancia…"}</p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
