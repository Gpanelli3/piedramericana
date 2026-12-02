import { EmpresaCabecera, useNombreEmpresa } from "@/components/documentos/EmpresaCabecera";
import type { ConstanciaPieza } from "@/lib/constancia-entrega";
import type { TipoEntregaOt } from "@/types/database";

export type ConstanciaEntregaDatos = {
  /** Retira en fábrica: firma quien retira. Si no, quien recibe en la obra. */
  tipo: TipoEntregaOt;
  tipoEntrega: string;
  cliente: string;
  presupuestoNumero: string;
  ot: string;
  cuando: string;
  direccion: string;
  referencia: string;
  contacto: string;
  telefono: string;
  /** Quiénes llevan la entrega (fletero, colocadores). */
  quienesVan: string;
  material: string;
  piezas: ConstanciaPieza[];
  /** Vacío si el trabajo no lleva bacha. */
  bacha: string;
  notas: string;
};

const TITULOS: Record<TipoEntregaOt, string> = {
  retira: "Constancia de retiro",
  logistica: "Constancia de entrega",
  colocacion: "Constancia de entrega y colocación",
};

const CONFORMIDAD: Record<TipoEntregaOt, string> = {
  retira: "Retiré el material detallado en conformidad, en buen estado y sin roturas.",
  logistica: "Recibí el material detallado en conformidad, en buen estado y sin roturas.",
  colocacion:
    "Recibí el material detallado en conformidad, en buen estado y sin roturas. El trabajo quedó colocado y terminado en conformidad.",
};

export function tituloConstancia(tipo: TipoEntregaOt): string {
  return TITULOS[tipo];
}

function Dato({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex min-w-0 items-baseline gap-2 border-b border-neutral-400 pb-0.5 text-[14px] leading-snug">
      <span className="shrink-0 font-semibold">{label}:</span>
      <span className="min-w-0 break-words">{value || "—"}</span>
    </p>
  );
}

/** Línea para completar a mano, con el nombre del dato debajo. */
function Renglon({ label, className }: { label: string; className: string }) {
  return (
    <div className={className}>
      <p className="border-t border-neutral-500 pt-1 text-[10px] leading-none text-neutral-500">{label}</p>
    </div>
  );
}

function Firma({ titulo }: { titulo: string }) {
  return (
    <div>
      <p className="text-[13px] font-semibold">{titulo}</p>
      <Renglon label="Firma" className="pt-20" />
      <Renglon label="Aclaración" className="pt-9" />
      <div className="grid grid-cols-2 gap-4">
        <Renglon label="DNI" className="pt-9" />
        <Renglon label="Fecha y hora" className="pt-9" />
      </div>
    </div>
  );
}

/** Hoja A4 para que el fletero se la lleve y quien recibe (o retira) firme la conformidad. */
export function ConstanciaEntregaDocumento({
  datos,
  copia,
}: {
  datos: ConstanciaEntregaDatos;
  copia: { nombre: string; para: string };
}) {
  const empresa = useNombreEmpresa();
  const retira = datos.tipo === "retira";

  return (
    <article className="flex min-h-[277mm] w-full flex-col gap-4 border-2 border-neutral-900 bg-white p-4 text-neutral-900">
      <header className="grid grid-cols-[1fr_1.3fr_auto] border border-neutral-900">
        <EmpresaCabecera />
        <div className="flex flex-col items-center justify-center px-3 py-3 text-center">
          <h1 className="text-lg font-semibold uppercase leading-tight">{tituloConstancia(datos.tipo)}</h1>
          <p className="text-[12px] text-neutral-700">{datos.tipoEntrega}</p>
        </div>
        <div className="flex flex-col items-center justify-center border-l border-neutral-900 px-4 text-center">
          <p className="text-[13px] font-bold uppercase tracking-wide">{copia.nombre}</p>
          <p className="text-[10px] text-neutral-600">{copia.para}</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-x-6 gap-y-1.5">
        <Dato label="Cliente" value={datos.cliente} />
        <Dato label="Presupuesto" value={datos.presupuestoNumero} />
        <Dato label="Trabajo" value={datos.ot} />
        <Dato label="Fecha" value={datos.cuando} />
        {retira ? null : <Dato label="Dirección" value={datos.direccion} />}
        <Dato label="Contacto" value={[datos.contacto, datos.telefono].filter(Boolean).join(" · ")} />
        <Dato label="Material" value={datos.material} />
        {retira ? null : <Dato label="Lleva" value={datos.quienesVan} />}
        {!retira && datos.referencia ? (
          <div className="col-span-2">
            <Dato label="Referencia" value={datos.referencia} />
          </div>
        ) : null}
      </section>

      <section>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-600">Detalle</p>
        {datos.piezas.length === 0 ? (
          <p className="py-1 text-[14px]">—</p>
        ) : (
          <table className="mt-0.5 w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-neutral-900 text-left text-[11px] text-neutral-600">
                <th className="w-24 py-1 pr-2 font-medium">Cantidad</th>
                <th className="py-1 pr-2 font-medium">Pieza</th>
                <th className="py-1 font-medium">Medidas</th>
              </tr>
            </thead>
            <tbody>
              {datos.piezas.map((p, i) => (
                <tr key={`${p.articulo}-${i}`} className="border-b border-neutral-300">
                  <td className="py-1 pr-2 font-semibold tabular-nums">{p.cantidad}</td>
                  <td className="py-1 pr-2 font-medium">{p.articulo}</td>
                  <td className="py-1">{p.medidas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {datos.bacha ? (
          <p className="mt-2 text-[13px]">
            <span className="font-semibold">Bacha:</span> {datos.bacha}
          </p>
        ) : null}
        {datos.notas ? <p className="mt-2 text-[13px]"><span className="font-semibold">Notas:</span> {datos.notas}</p> : null}
      </section>

      <section className="space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-600">Observaciones</p>
        <div className="h-7 border-b border-neutral-400" />
        <div className="h-7 border-b border-neutral-400" />
        <div className="h-7 border-b border-neutral-400" />
      </section>

      <section className="mt-auto space-y-4">
        <p className="text-[13px] font-medium">{CONFORMIDAD[datos.tipo]}</p>
        <div className="grid grid-cols-2 gap-10">
          <Firma titulo={retira ? "Retira" : "Recibe"} />
          <Firma titulo={`Entrega · ${empresa}`} />
        </div>
      </section>
    </article>
  );
}
