import type { PlanCortePlancha } from "@/lib/plan-corte";

export const PIEZA_COLORS = [
  "#1e4e7a",
  "#8a4b1f",
  "#5b3d6e",
  "#2f6b4f",
  "#8b3a3a",
  "#3d5a80",
];

/** Medida como la carga la gente: el lado mayor primero, sin decimales de más. */
export function medida(a: number, b: number): string {
  const f = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 1 });
  return `${f(Math.max(a, b))}×${f(Math.min(a, b))}`;
}

/** Color del corte de la OT que se está mirando, en el dibujo y en su lista. */
export const COLOR_RESALTADO = "var(--accent)";

type Props = {
  plancha: PlanCortePlancha;
  className?: string;
  /** Color de cada pieza (por ejemplo, uno por trabajo). Si falta, va uno por pieza. */
  colorDePieza?: (key: string, index: number) => string;
  /** Número para ubicar la pieza en una lista al lado del dibujo. */
  numeroDePieza?: (key: string) => number | undefined;
  /** Si está, solo estas piezas van en color fuerte y el resto del dibujo queda apagado. */
  esResaltada?: (key: string) => boolean;
};

export function PlanCorteCroquis({ plancha, className, colorDePieza, numeroDePieza, esResaltada }: Props) {
  const w = Math.max(plancha.largoCm, 1);
  const h = Math.max(plancha.anchoCm, 1);
  const pad = 8;
  const patternId = `hatch-${plancha.chapaId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const lado = Math.max(w, h);
  /** Tamaño de letra según el rectángulo, sin pasarse de grande ni de chico. */
  const letra = (rw: number, rh: number) =>
    Math.min(lado / 22, Math.max(lado / 55, Math.min(rw, rh) / 4.5));

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={className}
      role="img"
      aria-label={`Plancha ${plancha.bulto} ${plancha.pctAprovechado.toFixed(0)} por ciento aprovechada`}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <pattern id={patternId} width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="#c4a35a" strokeWidth="4" opacity="0.55" />
        </pattern>
      </defs>
      <rect x={0} y={0} width={w} height={h} fill={esResaltada ? "#fafaf9" : "#f4efe6"} stroke="#1a1a1a" strokeWidth={Math.max(w, h) / 180} />
      {plancha.sobrantes.map((s, i) => {
        const fs = letra(s.largoCm, s.anchoCm);
        const entra = s.largoCm > fs * 4.5 && s.anchoCm > fs * 1.6;
        return (
          <g key={`s-${i}`}>
            <rect
              x={s.xCm}
              y={s.yCm}
              width={s.largoCm}
              height={s.anchoCm}
              fill={esResaltada ? "none" : `url(#${patternId})`}
              stroke={esResaltada ? "#d6d3d1" : "#a8843d"}
              strokeWidth={lado / 400}
            />
            {entra ? (
              <text
                x={s.xCm + s.largoCm / 2}
                y={s.yCm + s.anchoCm / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={esResaltada ? "#a8a29e" : "#6b5320"}
                stroke={esResaltada ? "none" : "#f4efe6"}
                strokeWidth={fs / 4}
                paintOrder="stroke"
                fontSize={fs}
              >
                {medida(s.largoCm, s.anchoCm)}
              </text>
            ) : null}
          </g>
        );
      })}
      {plancha.piezas.map((p, i) => {
        const resaltada = esResaltada?.(p.key) ?? false;
        const apagada = esResaltada != null && !resaltada;
        const colorTexto = apagada ? "#78716c" : resaltada ? "var(--accent-foreground)" : "white";
        const relleno = resaltada
          ? COLOR_RESALTADO
          : apagada
            ? "#e7e5e4"
            : (colorDePieza?.(p.key, i) ?? PIEZA_COLORS[i % PIEZA_COLORS.length]);
        return (
        <g key={p.key}>
          <rect
            x={p.xCm}
            y={p.yCm}
            width={p.largoCm}
            height={p.anchoCm}
            fill={relleno}
            stroke={apagada ? "#a8a29e" : "#0b0b0b"}
            strokeWidth={Math.max(w, h) / 350}
          />
          {(() => {
            const fs = letra(p.largoCm, p.anchoCm);
            const cx = p.xCm + p.largoCm / 2;
            const cy = p.yCm + p.anchoCm / 2;
            const numero = numeroDePieza?.(p.key);
            const pre = numero ? `${numero} · ` : "";
            if (p.largoCm < fs * (numero ? 6 : 4) || p.anchoCm < fs * 1.4) {
              // No entra la medida: al menos el número, al lado si la pieza es muy finita.
              if (!numero) return null;
              return (
                <text
                  x={cx}
                  y={cy}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={colorTexto}
                  stroke={esResaltada ? "none" : "#0b0b0b"}
                  strokeWidth={fs / 5}
                  paintOrder="stroke"
                  fontSize={fs}
                >
                  {numero}
                </text>
              );
            }
            const dosLineas = p.anchoCm > fs * 3;
            return (
              <text textAnchor="middle" dominantBaseline="middle" fill={colorTexto} fontSize={fs} fontWeight={resaltada ? 700 : undefined}>
                {dosLineas ? (
                  <>
                    <tspan x={cx} y={cy - fs * 0.6}>
                      {pre}
                      {p.label}
                    </tspan>
                    <tspan x={cx} y={cy + fs * 0.7} fontSize={fs * 0.8} opacity={0.85}>
                      {medida(p.largoCm, p.anchoCm)}
                    </tspan>
                  </>
                ) : (
                  <tspan x={cx} y={cy}>
                    {pre}
                    {medida(p.largoCm, p.anchoCm)}
                  </tspan>
                )}
              </text>
            );
          })()}
        </g>
        );
      })}
      <rect
        x={pad / 20}
        y={pad / 20}
        width={w - pad / 10}
        height={h - pad / 10}
        fill="none"
        stroke="#111"
        strokeWidth={Math.max(w, h) / 220}
      />
    </svg>
  );
}
