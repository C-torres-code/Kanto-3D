import type { ProjectResult, SheetLayout } from '../engine';

const PALETTE = ['#F7D9C4', '#D8E7F5', '#DDEFD9', '#F3E3F7', '#FFF0C2', '#E1E1F7', '#F9DDE3', '#D9F2F0'];
function colorFor(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export function CutPlan({ result }: { result: ProjectResult }) {
  return (
    <div className="stack">
      {result.plans.map((plan) => (
        <div key={plan.materialId}>
          <div className="row" style={{ marginBottom: 8 }}>
            <h3 className="grow">{plan.materialName}</h3>
            <span className="badge accent">{plan.sheets.length} hoja{plan.sheets.length === 1 ? '' : 's'} · {Math.round(plan.utilization * 100)}%</span>
          </div>
          {plan.sheets.map((s) => <Sheet key={s.index} s={s} total={plan.sheets.length} />)}
          {plan.unplaced.length > 0 && <div className="alert error">Piezas que no caben en la hoja: {plan.unplaced.map((u) => `${u.name} ${u.length}×${u.width}`).join(', ')}</div>}
        </div>
      ))}
      <p className="muted small">Las piezas con veta se cortan con su largo en el sentido de la veta de la hoja; ↻ marca las piezas giradas (solo pasa en melaminas sin veta o, con "Solo los frentes", en las piezas de adentro). Se deja el grosor del disco entre cortes. Puedes ajustar el disco y el refilado en "Mis precios y taller".</p>
    </div>
  );
}

function Sheet({ s, total }: { s: SheetLayout; total: number }) {
  const L = s.sheetLength;
  const W = s.sheetWidth;
  const fs = 42;
  return (
    <div className="sheet">
      <div className="row small muted" style={{ marginBottom: 4 }}>
        <b className="grow" style={{ color: 'var(--text)' }}>Hoja {s.index + 1} de {total}</b>
        <span className="mono">{L} × {W} · {Math.round(s.utilization * 100)}% aprovechado</span>
      </div>
      <svg viewBox={`0 0 ${L} ${W}`}>
        <defs>
          <pattern id="waste" width="60" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="60" stroke="#c9c2b8" strokeWidth="14" />
          </pattern>
        </defs>
        <rect x={0} y={0} width={L} height={W} fill="url(#waste)" />
        <rect x={0} y={0} width={L} height={W} fill="#efe9e1" opacity={0.6} />
        {s.placements.map((p, i) => {
          const small = p.w < 260 || p.h < 120;
          return (
            <g key={i}>
              <rect x={p.x} y={p.y} width={p.w} height={p.h} fill={colorFor(p.name)} stroke="#1f2a30" strokeWidth={4} />
              {!small && (
                <>
                  <text x={p.x + p.w / 2} y={p.y + p.h / 2 - fs * 0.2} textAnchor="middle" fontSize={fs} fontWeight={700} fill="#1f2a30">{p.name}</text>
                  <text x={p.x + p.w / 2} y={p.y + p.h / 2 + fs * 0.95} textAnchor="middle" fontSize={fs * 0.9} fill="#1f2a30">{Math.round(p.w)} × {Math.round(p.h)}{p.rotated ? ' ↻' : ''}</text>
                </>
              )}
              {small && p.w > 140 && p.h > 60 && (
                <text x={p.x + p.w / 2} y={p.y + p.h / 2 + fs * 0.3} textAnchor="middle" fontSize={fs * 0.75} fill="#1f2a30">{Math.round(p.w)}×{Math.round(p.h)}</text>
              )}
            </g>
          );
        })}
        <rect x={0} y={0} width={L} height={W} fill="none" stroke="#1f2a30" strokeWidth={8} />
      </svg>
    </div>
  );
}
