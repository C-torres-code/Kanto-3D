import type { CabinetModule, Part } from '../engine';

interface Props {
  module: CabinetModule;
  parts: Part[];
  color?: string;
  frontColor?: string;
  dims?: boolean;
  height?: number;
}

/** Vista frontal en 2D (plano de taller) con medidas */
export function FrontView({ module: m, parts, color = '#e9e4dc', frontColor = '#d9cbb8', dims = true, height = 220 }: Props) {
  const pad = dims ? 70 : 10;
  const W = m.width;
  const H = m.height;
  const fronts = parts.filter((p) => (p.role === 'puerta' || p.role === 'frente_cajon' || p.role === 'tapa_ciega' || p.role === 'corrediza') && !p.name.includes('interno') && !p.leg);
  const carcass = parts.filter((p) => ['lateral', 'divisor', 'piso', 'techo', 'travesano', 'travesano_frontal', 'estante_fijo', 'estante', 'zocalo'].includes(p.role) && !p.leg);
  const y = (v: number) => H - v; // SVG va hacia abajo
  const fs = Math.max(W, H) / 22;

  return (
    <svg viewBox={`${-pad} ${-pad} ${W + pad * 2} ${H + pad * 2}`} style={{ width: '100%', height, display: 'block' }}>
      <rect x={0} y={0} width={W} height={H} fill="none" stroke="currentColor" strokeOpacity={0.15} />
      {carcass.map((p) => (
        <rect key={p.id} x={p.pos[0]} y={y(p.pos[1] + p.size[1])} width={p.size[0]} height={p.size[1]} fill={color} stroke="currentColor" strokeOpacity={0.35} strokeWidth={fs / 12} />
      ))}
      {fronts.map((p) => {
        const isDoor = p.role === 'puerta' || p.role === 'corrediza';
        const fixed = p.role === 'tapa_ciega';
        const fx = p.pos[0];
        const fy = y(p.pos[1] + p.size[1]);
        const hx = isDoor && p.group?.type !== 'lift' ? (p.role === 'corrediza' ? (p.pos[0] > 1 ? fx + p.size[0] - fs * 0.8 : fx + fs * 0.6) : p.group?.hinge === 'left' ? fx + p.size[0] - fs * 0.8 : fx + fs * 0.6) : fx + p.size[0] / 2 - fs;
        const hy = isDoor && p.group?.type !== 'lift' ? fy + p.size[1] / 2 - fs : p.group?.type === 'lift' ? fy + p.size[1] - fs * 1.2 : fy + Math.min(fs * 1.2, p.size[1] / 3);
        return (
          <g key={p.id}>
            <rect x={fx} y={fy} width={p.size[0]} height={p.size[1]} fill={frontColor} stroke="currentColor" strokeOpacity={0.55} strokeWidth={fs / 10} rx={fs / 8} />
            {fixed ? (
              <line x1={fx} y1={fy} x2={fx + p.size[0]} y2={fy + p.size[1]} stroke="currentColor" strokeOpacity={0.25} strokeWidth={fs / 12} />
            ) : isDoor && p.group?.type !== 'lift' ? (
              <rect x={hx} y={hy} width={fs * 0.22} height={fs * 2} rx={fs * 0.1} fill="currentColor" fillOpacity={0.6} />
            ) : (
              <rect x={hx} y={hy} width={fs * 2} height={fs * 0.22} rx={fs * 0.1} fill="currentColor" fillOpacity={0.6} />
            )}
            {dims && p.size[0] > fs * 4 && p.size[1] > fs * 2.2 && (
              <text x={fx + p.size[0] / 2} y={fy + p.size[1] / 2 + fs * 0.35} textAnchor="middle" fontSize={fs * 0.8} fill="currentColor" fillOpacity={0.75} fontWeight={600}>
                {Math.round(p.size[0])}×{Math.round(p.size[1])}
              </text>
            )}
          </g>
        );
      })}
      {dims && (
        <g fill="currentColor" stroke="currentColor" fontSize={fs} fontWeight={700}>
          <line x1={0} y1={-pad * 0.45} x2={W} y2={-pad * 0.45} strokeWidth={fs / 10} />
          <line x1={0} y1={-pad * 0.65} x2={0} y2={-pad * 0.25} strokeWidth={fs / 10} />
          <line x1={W} y1={-pad * 0.65} x2={W} y2={-pad * 0.25} strokeWidth={fs / 10} />
          <text x={W / 2} y={-pad * 0.6} textAnchor="middle" stroke="none">{W}</text>
          <line x1={W + pad * 0.45} y1={0} x2={W + pad * 0.45} y2={H} strokeWidth={fs / 10} />
          <line x1={W + pad * 0.25} y1={0} x2={W + pad * 0.65} y2={0} strokeWidth={fs / 10} />
          <line x1={W + pad * 0.25} y1={H} x2={W + pad * 0.65} y2={H} strokeWidth={fs / 10} />
          <text x={W + pad * 0.6} y={H / 2} textAnchor="middle" stroke="none" transform={`rotate(90 ${W + pad * 0.6} ${H / 2})`}>{H}</text>
        </g>
      )}
    </svg>
  );
}
