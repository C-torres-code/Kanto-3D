import { useMemo, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { compareMachines, formatSheets, MACHINE_LABELS, sheetCount, sheetsLabel, type Project, type ProjectResult, type SheetLayout } from '../engine';
import { useCatalog, useStore } from '../store';

const PALETTE = ['#F7D9C4', '#D8E7F5', '#DDEFD9', '#F3E3F7', '#FFF0C2', '#E1E1F7', '#F9DDE3', '#D9F2F0'];
function colorFor(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export function CutPlan({ result, project }: { result: ProjectResult; project: Project }) {
  const catalog = useCatalog();
  const setSettings = useStore((s) => s.setSettings);
  const machine = catalog.settings.machine ?? 'escuadradora';
  const [showCuts, setShowCuts] = useState(true);
  const [compare, setCompare] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cmp = useMemo(() => (compare ? compareMachines(result, catalog, project) : []), [compare, result, catalog.settings, catalog.boards, catalog.backs, project]);
  const saw = machine !== 'cnc';
  const [printing, setPrinting] = useState(false);
  const printPlans = () => {
    flushSync(() => setPrinting(true));
    // se imprime solo la hoja de planos (fuera de los paneles con scroll, para que salgan todas las páginas)
    document.body.classList.add('print-portal-on');
    window.print();
    document.body.classList.remove('print-portal-on');
    setPrinting(false);
  };
  return (
    <div className="stack">
      <div className="row wrap" style={{ gap: 8 }}>
        <span className="badge">Máquina: {MACHINE_LABELS[machine]}</span>
        {saw && <label className="check small"><input type="checkbox" checked={showCuts} onChange={(e) => setShowCuts(e.target.checked)} /> Orden de cortes</label>}
        <span className="grow" />
        <button className="btn sm" onClick={() => setCompare(!compare)}>{compare ? 'Ocultar comparación' : '⚖ Comparar máquinas'}</button>
        <button className="btn sm" onClick={printPlans} title="Imprime los planos de corte: una hoja por página, con el orden de cortes">🖨 Imprimir Planos</button>
      </div>
      {printing && createPortal(<PlansPrint result={result} project={project} machine={MACHINE_LABELS[machine]} saw={saw} />, document.body)}
      {compare && (
        <div className="card pad" style={{ boxShadow: 'none' }}>
          <table className="tbl small">
            <thead><tr><th>Máquina</th><th>Hojas</th><th>Aprov.</th><th>Sobra</th><th /></tr></thead>
            <tbody>
              {cmp.map((c) => (
                <tr key={c.machine} style={c.machine === machine ? { fontWeight: 700 } : undefined}>
                  <td>{MACHINE_LABELS[c.machine]}<div className="muted" style={{ fontWeight: 400, fontSize: 11 }}>{c.machine === 'cnc' ? 'sin orden de cortes' : `${c.cuts} cortes`}{c.backSheets ? ` · +${formatSheets(c.backSheets)} de fondo` : ''}</div></td>
                  <td className="n">{formatSheets(c.sheets)}</td>
                  <td className="n">{Math.round(c.utilization * 100)}%</td>
                  <td className="n" style={{ whiteSpace: 'nowrap' }}>{c.wasteM2} m²</td>
                  <td>{c.machine === machine ? <span className="muted small">en uso</span> : <button className="btn sm" onClick={() => setSettings({ ...catalog.settings, machine: c.machine })}>Usar</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small" style={{ marginBottom: 0 }}>Hojas de melamina para este proyecto con cada máquina, con su disco o fresa y su refilado de Configuraciones. Las sierras cortan de lado a lado (guillotina); la CNC acomoda las piezas libremente y usa el sobrante de las piezas en L.</p>
        </div>
      )}
      {result.plans.map((plan) => (
        <div key={plan.materialId}>
          <div className="row" style={{ marginBottom: 8 }}>
            <h3 className="grow">{plan.materialName}</h3>
            <span className="badge accent">{sheetsLabel(sheetCount(plan))} · {Math.round(plan.utilization * 100)}%</span>
          </div>
          {plan.sheets.map((s) => <Sheet key={s.index} s={s} total={plan.sheets.length} showCuts={saw && showCuts} />)}
          {plan.unplaced.length > 0 && <div className="alert error">Piezas que no caben en la hoja: {plan.unplaced.map((u) => `${u.name} ${u.length}×${u.width}`).join(', ')}</div>}
        </div>
      ))}
      <p className="muted small">
        {saw
          ? 'Cortes de lado a lado: primero las tiras (1, 2, …), luego cada tira en piezas y al final los cortes que separan piezas apiladas o quitan sobrantes. Refila los bordes de la hoja antes de empezar. '
          : 'CNC: las piezas en L o con forma salen con su forma y en su sobrante se acomodan otras piezas; entre piezas queda el grosor de la fresa. '}
        Las piezas con veta van con su largo en el sentido de la veta de la hoja; ↻ marca las piezas giradas. La máquina, el disco o la fresa y el refilado se cambian en Configuraciones.
      </p>
    </div>
  );
}

function Sheet({ s, total, showCuts, print = false }: { s: SheetLayout; total: number; showCuts: boolean; print?: boolean }) {
  const L = s.sheetLength;
  const W = s.sheetWidth;
  const fs = 42;
  const cuts = showCuts ? s.cuts ?? [] : [];
  return (
    <div className="sheet">
      <div className="row small muted" style={{ marginBottom: 4 }}>
        <b className="grow" style={{ color: 'var(--text)' }}>Hoja {s.index + 1} de {total}{s.half ? ' · Media hoja' : ''}</b>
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
              {p.shape
                ? <polygon points={p.shape.map(([x, y]) => `${x},${y}`).join(' ')} fill={colorFor(p.name)} stroke="#1f2a30" strokeWidth={4} />
                : <rect x={p.x} y={p.y} width={p.w} height={p.h} fill={colorFor(p.name)} stroke="#1f2a30" strokeWidth={4} />}
              {!small && !p.shape && (
                <>
                  <text x={p.x + p.w / 2} y={p.y + p.h / 2 - fs * 0.2} textAnchor="middle" fontSize={fs} fontWeight={700} fill="#1f2a30">{p.name}</text>
                  <text x={p.x + p.w / 2} y={p.y + p.h / 2 + fs * 0.95} textAnchor="middle" fontSize={fs * 0.9} fill="#1f2a30">{Math.round(p.w)} × {Math.round(p.h)}{p.rotated ? ' ↻' : ''}</text>
                </>
              )}
              {p.shape && (() => {
                // el nombre va en la parte más ancha de la forma (cerca de la esquina que no se quita)
                const cx = p.shape.reduce((a, q) => a + q[0], 0) / p.shape.length, cy = p.shape.reduce((a, q) => a + q[1], 0) / p.shape.length;
                return <text x={cx} y={cy} textAnchor="middle" fontSize={fs * 0.8} fontWeight={700} fill="#1f2a30">{Math.round(p.w)} × {Math.round(p.h)}{p.rotated ? ' ↻' : ''}</text>;
              })()}
              {small && !p.shape && p.w > 140 && p.h > 60 && (
                <text x={p.x + p.w / 2} y={p.y + p.h / 2 + fs * 0.3} textAnchor="middle" fontSize={fs * 0.75} fill="#1f2a30">{Math.round(p.w)}×{Math.round(p.h)}</text>
              )}
            </g>
          );
        })}
        {cuts.map((c) => {
          const mx = (c.x1 + c.x2) / 2, my = (c.y1 + c.y2) / 2;
          const col = c.stage === 1 ? '#d9480f' : c.stage === 2 ? '#1c7ed6' : '#7048e8';
          return (
            <g key={c.n}>
              <line x1={c.x1} y1={c.y1} x2={c.x2} y2={c.y2} stroke={col} strokeWidth={c.stage === 1 ? 7 : 5} strokeDasharray={c.stage === 3 ? '18 12' : undefined} />
              <circle cx={mx} cy={my} r={30} fill={col} stroke="#fff" strokeWidth={4} />
              <text x={mx} y={my + 12} textAnchor="middle" fontSize={34} fontWeight={800} fill="#fff">{c.n}</text>
            </g>
          );
        })}
        <rect x={0} y={0} width={L} height={W} fill="none" stroke="#1f2a30" strokeWidth={8} />
      </svg>
      {cuts.length > 0 && (print ? (
        <div className="small" style={{ marginTop: 6 }}>
          <b>Orden de cortes ({cuts.length})</b>
          <ol style={{ margin: '4px 0 0', paddingLeft: 22, columns: 3, columnGap: 18 }}>
            {cuts.map((c) => <li key={c.n}>{c.label}</li>)}
          </ol>
        </div>
      ) : (
        <details className="small" style={{ marginTop: 4 }}>
          <summary>Orden de cortes de la hoja {s.index + 1} ({cuts.length})</summary>
          <ol style={{ margin: '6px 0 0', paddingLeft: 22, columns: 2, columnGap: 18 }}>
            {cuts.map((c) => <li key={c.n}>{c.label}</li>)}
          </ol>
        </details>
      ))}
    </div>
  );
}

/** Planos de corte para imprimir: encabezado y una hoja por página, con su orden de cortes */
function PlansPrint({ result, project, machine, saw }: { result: ProjectResult; project: Project; machine: string; saw: boolean }) {
  const today = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  const total = result.plans.reduce((a, p) => a + sheetCount(p), 0);
  return (
    <div className="print-only print-portal doc plans-print">
      <div className="doc-h">
        <div>
          <h1 style={{ margin: 0 }}>Planos de corte</h1>
          <div>{project.name}{project.client?.name ? ` · ${project.client.name}` : ''}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div>{today}</div>
          <div>Máquina: <b>{machine}</b></div>
          <div>{sheetsLabel(total)} en total</div>
        </div>
      </div>
      {result.plans.map((plan) => (
        <div key={plan.materialId}>
          {plan.sheets.map((s) => (
            <div key={s.index} className="plan-page">
              <h3 style={{ margin: '0 0 6px' }}>{plan.materialName} · {sheetsLabel(sheetCount(plan))} · {Math.round(plan.utilization * 100)}% aprovechado</h3>
              <Sheet s={s} total={plan.sheets.length} showCuts={saw} print />
            </div>
          ))}
          {plan.unplaced.length > 0 && <p><b>No caben en la hoja:</b> {plan.unplaced.map((u) => `${u.name} ${u.length}×${u.width}`).join(', ')}</p>}
        </div>
      ))}
      <p className="small">{saw ? 'Refila los bordes de la hoja antes de empezar. Sigue los números: primero las tiras, luego cada tira en piezas y al final los cortes de piezas apiladas y recortes. ' : ''}↻ = pieza girada. Medidas en milímetros.</p>
    </div>
  );
}
