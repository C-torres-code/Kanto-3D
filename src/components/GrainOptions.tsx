import { useMemo } from 'react';
import { computeProject, findBoard, formatMoney, type Project, type ProjectResult } from '../engine';
import { useCatalog, useStore } from '../store';

type Look = NonNullable<Project['grainLook']>;
type Mode = NonNullable<Project['grainMode']>;
const LOOKS: [Look, string][] = [['vertical', 'Veta vertical'], ['horizontal', 'Veta horizontal']];
const MODES: [Mode, string][] = [['todo', 'Todo el mueble'], ['frentes', 'Solo los frentes']];

/** El cliente elige cómo ver la veta; se compara cuántas hojas gasta cada opción y se recomienda la que mejor aprovecha */
export function GrainOptions({ project, result }: { project: Project; result: ProjectResult }) {
  const catalog = useCatalog();
  const update = useStore((s) => s.updateProject);
  const cur = catalog.settings.currency;
  const grainBoards = [...new Set(result.cutPieces.filter((c) => c.materialKind === 'board').map((c) => c.materialId))]
    .map((id) => findBoard(catalog, id)).filter((b) => b.grain);
  const hasGrain = grainBoards.length > 0;

  const options = useMemo(() => {
    if (!hasGrain) return [];
    const out: { look: Look; mode: Mode; sheets: number; total: number; tooBig: string[] }[] = [];
    for (const [look] of LOOKS) for (const [mode] of MODES) {
      const r = computeProject({ ...project, grainLook: look, grainMode: mode }, catalog);
      const sheets = r.plans.filter((p) => p.kind === 'board').reduce((s, p) => s + p.sheets.length, 0);
      // piezas que no caben en la hoja con la veta en ese sentido: esa opción no se puede hacer
      const tooBig = [...new Set(r.plans.flatMap((p) => p.unplaced.map((u) => `${u.name} (${u.length}×${u.width})`)))];
      out.push({ look, mode, sheets, total: r.budgets[project.tier].total, tooBig });
    }
    return out;
    // solo cambia si cambian los muebles, el catálogo o la gama
  }, [hasGrain, project.modules, project.tier, project.laborMode, project.laborValue, catalog]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!hasGrain) return null;
  const look = project.grainLook ?? 'vertical';
  const mode = project.grainMode ?? 'todo';
  const valid = options.filter((o) => o.tooBig.length === 0);
  const best = valid.length ? valid.reduce((a, b) => (b.sheets < a.sheets || (b.sheets === a.sheets && b.total < a.total) ? b : a), valid[0]) : undefined;
  const cur0 = options.find((o) => o.look === look && o.mode === mode);
  const label = (o: { look: Look; mode: Mode }) => `${LOOKS.find((l) => l[0] === o.look)![1]} · ${MODES.find((m) => m[0] === o.mode)![1].toLowerCase()}`;

  return (
    <details className="card pad stack grain-box" style={{ boxShadow: 'none', gap: 8 }}>
      <summary>
        <b>Sentido de la veta</b>
        <span className="muted small"> · {cur0 ? `${label(cur0)} · ${cur0.sheets} hoja${cur0.sheets === 1 ? '' : 's'}` : ''}</span>
        {cur0 && cur0.tooBig.length > 0 && <span className="small" style={{ color: 'var(--err)', fontWeight: 700 }}> · no se puede cortar así</span>}
        {cur0 && best && cur0 !== best && cur0.tooBig.length === 0 && <span className="small" style={{ color: 'var(--ok)', fontWeight: 700 }}> · hay una opción que ahorra {cur0.sheets - best.sheets} hoja{cur0.sheets - best.sheets === 1 ? '' : 's'}</span>}
      </summary>
      <span className="muted small">
        Elige con el cliente cómo quiere ver la veta. Las medidas del corte salen en ese sentido (largo = veta).
        {' '}Veta de la hoja: {grainBoards.map((b) => `${b.name} (${(b.grainDir ?? 'largo') === 'largo' ? 'a lo largo' : 'a lo ancho'})`).join(', ')}.
      </span>
      <div className="grain-grid">
        {options.map((o) => {
          const on = o.look === look && o.mode === mode;
          const isBest = o === best;
          const bad = o.tooBig.length > 0;
          return (
            <button key={`${o.look}-${o.mode}`} className={`tier ${on ? 'on' : ''} ${bad ? 'disabled' : ''}`} style={{ textAlign: 'left' }} disabled={bad && !on}
              title={bad ? `No caben en la hoja con la veta en ese sentido: ${o.tooBig.join(', ')}` : undefined}
              onClick={() => update(project.id, { grainLook: o.look, grainMode: o.mode })}>
              <span className="small" style={{ fontWeight: 700 }}>{label(o)}</span>
              {bad
                ? <span className="small" style={{ color: 'var(--err)', fontWeight: 700 }}>No se puede: {o.tooBig.length === 1 ? 'una pieza es' : `${o.tooBig.length} piezas son`} más larga{o.tooBig.length === 1 ? '' : 's'} que la hoja en ese sentido ({o.tooBig[0]}{o.tooBig.length > 1 ? '…' : ''})</span>
                : <b className="mono">{o.sheets} hoja{o.sheets === 1 ? '' : 's'} · {formatMoney(o.total, cur)}</b>}
              {isBest && <span className="small" style={{ color: 'var(--ok, #1a7f37)', fontWeight: 700 }}>★ Mejor aprovechamiento</span>}
            </button>
          );
        })}
      </div>
      <span className="muted small">
        {mode === 'frentes'
          ? 'Solo los frentes: puertas y frentes de cajón siguen la veta; las piezas de adentro se giran si así se aprovecha mejor la hoja.'
          : 'Todo el mueble: todas las piezas siguen la veta; se ve parejo por dentro y por fuera, pero puede gastar más hojas.'}
      </span>
    </details>
  );
}
