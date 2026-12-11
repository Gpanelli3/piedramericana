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
function medida(a: number, b: number): string {
  const f = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 1 });
  return `${f(Math.max(a, b))}×${f(Math.min(a, b))}`;
}

type Props = {
  plancha: PlanCortePlancha;
  className?: string;
  /** Color de cada pieza (por ejemplo, uno por trabajo). Si falta, va uno por pieza. */
  colorDePieza?: (key: string, index: number) => string;
};

export function PlanCorteCroquis({ plancha, className, colorDePieza }: Props) {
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
      <rect x={0} y={0} width={w} height={h} fill="#f4efe6" stroke="#1a1a1a" strokeWidth={Math.max(w, h) / 180} />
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
              fill={`url(#${patternId})`}
              stroke="#a8843d"
              strokeWidth={lado / 400}
            />
            {entra ? (
              <text
                x={s.xCm + s.largoCm / 2}
                y={s.yCm + s.anchoCm / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#6b5320"
                stroke="#f4efe6"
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
      {plancha.piezas.map((p, i) => (
        <g key={p.key}>
          <rect
            x={p.xCm}
            y={p.yCm}
            width={p.largoCm}
            height={p.anchoCm}
            fill={colorDePieza ? colorDePieza(p.key, i) : PIEZA_COLORS[i % PIEZA_COLORS.length]}
            stroke="#0b0b0b"
            strokeWidth={Math.max(w, h) / 350}
          />
          {(() => {
            const fs = letra(p.largoCm, p.anchoCm);
            const cx = p.xCm + p.largoCm / 2;
            const cy = p.yCm + p.anchoCm / 2;
            if (p.largoCm < fs * 4 || p.anchoCm < fs * 1.4) return null;
            const dosLineas = p.anchoCm > fs * 3;
            return (
              <text textAnchor="middle" dominantBaseline="middle" fill="white" fontSize={fs}>
                {dosLineas ? (
                  <>
                    <tspan x={cx} y={cy - fs * 0.6}>
                      {p.label}
                    </tspan>
                    <tspan x={cx} y={cy + fs * 0.7} fontSize={fs * 0.8} opacity={0.85}>
                      {medida(p.largoCm, p.anchoCm)}
                    </tspan>
                  </>
                ) : (
                  <tspan x={cx} y={cy}>
                    {medida(p.largoCm, p.anchoCm)}
                  </tspan>
                )}
              </text>
            );
          })()}
        </g>
      ))}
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
