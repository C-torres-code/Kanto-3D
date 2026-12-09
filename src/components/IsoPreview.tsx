import type { Board, CabinetModule, Room } from '../engine';
import { findCountertop, moduleFootprint } from '../engine';

/** Vista isométrica liviana (SVG) para miniaturas del catálogo y del generador */
export function IsoPreview({ modules, boards, room, countertop, height = 160 }: { modules: CabinetModule[]; boards: Board[]; room?: Room; countertop?: string; height?: number }) {
  const C = Math.cos(Math.PI / 6);
  const S = 0.5;
  // cámara desde adelante a la izquierda y arriba: se ven caras -x, +y, +z
  const P = (x: number, y: number, z: number): [number, number] => [(x + z) * C, (z - x) * S - y];
  const color = (id?: string) => boards.find((b) => b.id === id)?.color ?? '#cfc8bd';
  const ct = findCountertop(countertop).color;

  const boxes = modules.flatMap((m) => moduleFootprint(m).map(([a, b, c, d], k) => {
    const r = (m.position.rotY * Math.PI) / 180;
    const pts = [[a, b], [c, b], [a, d], [c, d]].map(([x, z]) => [m.position.x + x * Math.cos(r) + z * Math.sin(r), m.position.z - x * Math.sin(r) + z * Math.cos(r)]);
    const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0]));
    const z0 = Math.min(...pts.map((p) => p[1])), z1 = Math.max(...pts.map((p) => p[1]));
    const y0 = m.position.y, y1 = m.position.y + m.height + (m.extras?.countertop ? 30 : 0);
    // hacia dónde mira el frente (el tramo que dobla del esquinero en L mira de lado)
    const [lx, lz] = k === 0 ? [0, 1] : m.corner?.side === 'right' ? [-1, 0] : [1, 0];
    const nx = Math.round(lx * Math.cos(r) + lz * Math.sin(r)), nz = Math.round(-lx * Math.sin(r) + lz * Math.cos(r));
    const facing: 'z' | 'x-' | 'none' = nz === 1 ? 'z' : nx === -1 ? 'x-' : 'none';
    const body = m.kind === 'electro' ? '#c3c8cc' : color(m.boardId);
    const front = m.kind === 'electro' ? '#b5bbc0' : color(m.frontBoardId ?? m.boardId);
    return { m, x0, x1, y0, y1, z0, z1, facing, body, front, top: m.extras?.countertop ? ct : body };
  }));
  boxes.sort((a, b) => (-(a.x0 + a.x1) / 2 + (a.y0 + a.y1) / 2 + (a.z0 + a.z1) / 2) - (-(b.x0 + b.x1) / 2 + (b.y0 + b.y1) / 2 + (b.z0 + b.z1) / 2));

  const all: [number, number][] = [];
  for (const b of boxes) for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) for (const z of [b.z0, b.z1]) all.push(P(x, y, z));
  const A = room?.walls.find((w) => w.id === 'A')?.length;
  const B = room?.walls.find((w) => w.id === 'B')?.length;
  const H = room?.height ?? 2400;
  if (A) { all.push(P(0, H, 0), P(A, H, 0), P(0, 0, 0), P(A, 0, 0)); }
  if (B && A) all.push(P(A, H, B), P(A, 0, B));
  if (!all.length) return <div style={{ height }} />;
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const pad = 80;
  const vb = `${Math.min(...xs) - pad} ${Math.min(...ys) - pad} ${Math.max(...xs) - Math.min(...xs) + pad * 2} ${Math.max(...ys) - Math.min(...ys) + pad * 2}`;
  const poly = (pts: [number, number, number][]) => pts.map(([x, y, z]) => P(x, y, z).join(',')).join(' ');
  const stroke = 'rgba(0,0,0,0.25)';

  return (
    <svg viewBox={vb} style={{ width: '100%', height, display: 'block' }} preserveAspectRatio="xMidYMid meet">
      {A && <polygon points={poly([[0, 0, 0], [A, 0, 0], [A, H, 0], [0, H, 0]])} fill="#efebe4" stroke="rgba(0,0,0,0.08)" strokeWidth={8} />}
      {A && B && <polygon points={poly([[A, 0, 0], [A, 0, B], [A, H, B], [A, H, 0]])} fill="#e6e1d9" stroke="rgba(0,0,0,0.08)" strokeWidth={8} />}
      {boxes.map((b, i) => (
        <g key={i} stroke={stroke} strokeWidth={6} strokeLinejoin="round">
          <polygon points={poly([[b.x0, b.y0, b.z0], [b.x0, b.y0, b.z1], [b.x0, b.y1, b.z1], [b.x0, b.y1, b.z0]])} fill={b.facing === 'x-' ? b.front : b.body} style={{ filter: 'brightness(0.82)' }} />
          <polygon points={poly([[b.x0, b.y0, b.z1], [b.x1, b.y0, b.z1], [b.x1, b.y1, b.z1], [b.x0, b.y1, b.z1]])} fill={b.facing === 'z' ? b.front : b.body} />
          <polygon points={poly([[b.x0, b.y1, b.z0], [b.x1, b.y1, b.z0], [b.x1, b.y1, b.z1], [b.x0, b.y1, b.z1]])} fill={b.top} style={{ filter: 'brightness(1.08)' }} />
        </g>
      ))}
    </svg>
  );
}
