import type { RotuloPieza } from "@/lib/rotulo-ot-api";

export type ConstanciaEntregaDatos = {
  /** Retira en fábrica: firma quien retira. Si no, quien recibe en la obra. */
  retiraEnFabrica: boolean;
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
  piezas: RotuloPieza[];
  notas: string;
};

function Dato({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex min-w-0 items-baseline gap-2 border-b border-neutral-400 pb-0.5 text-[14px] leading-snug">
      <span className="shrink-0 font-semibold">{label}:</span>
      <span className="min-w-0 break-words">{value || "—"}</span>
    </p>
  );
}

function Firma({ titulo }: { titulo: string }) {
  return (
    <div className="space-y-5">
      <p className="text-[12px] font-semibold uppercase tracking-wide">{titulo}</p>
      <div className="border-b border-neutral-900 pb-0.5 text-[12px] text-neutral-600">Firma</div>
      <div className="border-b border-neutral-900 pb-0.5 text-[12px] text-neutral-600">Aclaración</div>
      <div className="border-b border-neutral-900 pb-0.5 text-[12px] text-neutral-600">DNI</div>
      <div className="border-b border-neutral-900 pb-0.5 text-[12px] text-neutral-600">Fecha y hora</div>
    </div>
  );
}

/** Hoja A4 para que el fletero se la lleve y quien recibe (o retira) firme la conformidad. */
export function ConstanciaEntregaDocumento({ datos }: { datos: ConstanciaEntregaDatos }) {
  const titulo = datos.retiraEnFabrica ? "CONSTANCIA DE RETIRO" : "CONSTANCIA DE ENTREGA";
  const conformidad = datos.retiraEnFabrica
    ? "Retiré el material detallado en conformidad, en buen estado y sin roturas."
    : "Recibí el material detallado en conformidad, en buen estado y sin roturas.";

  return (
    <article className="flex min-h-[277mm] w-full flex-col gap-4 border-2 border-neutral-900 bg-white p-4 text-neutral-900">
      <header className="border border-neutral-900 px-2 py-1.5 text-center">
        <p className="text-[11px] font-semibold tracking-[0.18em]">PIEDRA AMERICANA</p>
        <h1 className="text-xl font-semibold leading-tight">{titulo}</h1>
        <p className="text-[12px] text-neutral-700">{datos.tipoEntrega}</p>
      </header>

      <section className="grid grid-cols-2 gap-x-6 gap-y-1.5">
        <Dato label="Cliente" value={datos.cliente} />
        <Dato label="Presupuesto" value={datos.presupuestoNumero} />
        <Dato label="Trabajo" value={datos.ot} />
        <Dato label="Fecha" value={datos.cuando} />
        {datos.retiraEnFabrica ? null : <Dato label="Dirección" value={datos.direccion} />}
        <Dato label="Contacto" value={[datos.contacto, datos.telefono].filter(Boolean).join(" · ")} />
        <Dato label="Material" value={datos.material} />
        {datos.retiraEnFabrica ? null : <Dato label="Lleva" value={datos.quienesVan} />}
        {!datos.retiraEnFabrica && datos.referencia ? (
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
                <th className="py-1 pr-2 font-medium">Pieza</th>
                <th className="py-1 pr-2 font-medium">Medidas</th>
                <th className="py-1 text-right font-medium">m²</th>
              </tr>
            </thead>
            <tbody>
              {datos.piezas.map((p, i) => (
                <tr key={`${p.articulo}-${i}`} className="border-b border-neutral-300">
                  <td className="py-1 pr-2 font-medium">{p.articulo}</td>
                  <td className="py-1 pr-2">{p.medidas}</td>
                  <td className="py-1 text-right tabular-nums">{p.m2}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {datos.notas ? <p className="mt-2 text-[13px]"><span className="font-semibold">Notas:</span> {datos.notas}</p> : null}
      </section>

      <section className="space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-600">Observaciones</p>
        <div className="h-7 border-b border-neutral-400" />
        <div className="h-7 border-b border-neutral-400" />
        <div className="h-7 border-b border-neutral-400" />
      </section>

      <section className="mt-auto space-y-4">
        <p className="text-[13px] font-medium">{conformidad}</p>
        <div className="grid grid-cols-2 gap-10">
          <Firma titulo={datos.retiraEnFabrica ? "Retira" : "Recibe"} />
          <Firma titulo="Entrega · Piedra Americana" />
        </div>
      </section>
    </article>
  );
}
