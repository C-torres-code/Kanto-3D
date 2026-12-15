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
    const out: { look: Look; mode: Mode; sheets: number; total: number }[] = [];
    for (const [look] of LOOKS) for (const [mode] of MODES) {
      const r = computeProject({ ...project, grainLook: look, grainMode: mode }, catalog);
      const sheets = r.plans.filter((p) => p.kind === 'board').reduce((s, p) => s + p.sheets.length, 0);
      out.push({ look, mode, sheets, total: r.budgets[project.tier].total });
    }
    return out;
    // solo cambia si cambian los muebles, el catálogo o la gama
  }, [hasGrain, project.modules, project.tier, project.laborMode, project.laborValue, catalog]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!hasGrain) return null;
  const look = project.grainLook ?? 'vertical';
  const mode = project.grainMode ?? 'todo';
  const best = options.reduce((a, b) => (b.sheets < a.sheets || (b.sheets === a.sheets && b.total < a.total) ? b : a), options[0]);

  return (
    <div className="card pad stack" style={{ boxShadow: 'none', gap: 8 }}>
      <b>Sentido de la veta</b>
      <span className="muted small">
        Elige con el cliente cómo quiere ver la veta. Las medidas del corte salen en ese sentido (largo = veta).
        {' '}Veta de la hoja: {grainBoards.map((b) => `${b.name} (${(b.grainDir ?? 'largo') === 'largo' ? 'a lo largo' : 'a lo ancho'})`).join(', ')}.
      </span>
      <div className="grain-grid">
        {options.map((o) => {
          const on = o.look === look && o.mode === mode;
          const isBest = o === best;
          return (
            <button key={`${o.look}-${o.mode}`} className={`tier ${on ? 'on' : ''}`} style={{ textAlign: 'left' }} onClick={() => update(project.id, { grainLook: o.look, grainMode: o.mode })}>
              <span className="small" style={{ fontWeight: 700 }}>{LOOKS.find((l) => l[0] === o.look)![1]} · {MODES.find((m) => m[0] === o.mode)![1].toLowerCase()}</span>
              <b className="mono">{o.sheets} hoja{o.sheets === 1 ? '' : 's'} · {formatMoney(o.total, cur)}</b>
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
    </div>
  );
}
