import { useMemo, useState } from 'react';
import { buildModule, DESIGNS, moduleFromTemplate, TEMPLATES, type CabinetModule, type Room } from '../engine';
import { useStore } from '../store';
import { AIAssistant } from './AIAssistant';
import { FrontView } from './FrontView';
import { Generator } from './Generator';
import { SketchImport } from './SketchImport';
import { IsoPreview } from './IsoPreview';

type Tab = 'ia' | 'boceto' | 'generar' | 'disenos' | 'muebles';

export function Library({ projectId, onClose, initialTab }: { projectId: string; onClose: () => void; initialTab?: Tab | 'closet' }) {
  const project = useStore((s) => s.projects.find((p) => p.id === projectId));
  const applyLayout = useStore((s) => s.applyLayout);
  const [tab, setTab] = useState<Tab>(initialTab === 'closet' ? 'generar' : initialTab ?? (project?.modules.length ? 'muebles' : 'ia'));

  const apply = (layout: { modules: CabinetModule[]; room?: Room; countertop?: string; name?: string; referenceImage?: string }) => {
    if (project?.modules.length && !confirm('Esto reemplaza los muebles del proyecto actual. ¿Continuar?')) return;
    const keepName = project && !/^(Nuevo proyecto|Mi primer proyecto)$/.test(project.name);
    applyLayout(projectId, { ...layout, name: keepName ? undefined : layout.name });
    onClose();
  };

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="card modal" style={{ width: 'min(1040px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div className="panel-h" style={{ borderRadius: 'var(--radius) var(--radius) 0 0', flexWrap: 'wrap' }}>
          <h2 className="grow">Agregar al proyecto</h2>
          <button className="iconbtn" onClick={onClose}>✕</button>
          <div className="tabs" style={{ width: '100%', position: 'static', padding: 0, border: 0 }}>
            <button className={`tab ${tab === 'ia' ? 'on' : ''}`} onClick={() => setTab('ia')}>✨ Asistente de diseño</button>
            <button className={`tab ${tab === 'boceto' ? 'on' : ''}`} onClick={() => setTab('boceto')}>📷 Foto o boceto</button>
            <button className={`tab ${tab === 'generar' ? 'on' : ''}`} onClick={() => setTab('generar')}>⚡ Generar por medidas</button>
            <button className={`tab ${tab === 'disenos' ? 'on' : ''}`} onClick={() => setTab('disenos')}>Diseños completos <span className="badge count">{DESIGNS.length}</span></button>
            <button className={`tab ${tab === 'muebles' ? 'on' : ''}`} onClick={() => setTab('muebles')}>Muebles sueltos <span className="badge count">{TEMPLATES.length}</span></button>
          </div>
        </div>
        <div className="pad">
          {tab === 'ia' && <AIAssistant onApply={apply} />}
          {tab === 'boceto' && <SketchImport onApply={apply} />}
          {tab === 'generar' && <Generator onApply={apply} initialType={initialTab === 'closet' ? 'closet' : 'cocina'} />}
          {tab === 'disenos' && <Designs onApply={apply} />}
          {tab === 'muebles' && <Modules projectId={projectId} onClose={onClose} />}
        </div>
      </div>
    </div>
  );
}

function Designs({ onApply }: { onApply: (l: { modules: CabinetModule[]; room?: Room; countertop?: string; name?: string }) => void }) {
  const boards = useStore((s) => s.boards);
  const backs = useStore((s) => s.backs);
  const [cat, setCat] = useState('Todos');
  const cats = ['Todos', ...Array.from(new Set(DESIGNS.map((d) => d.category)))];
  const built = useMemo(() => DESIGNS.map((d) => ({ d, r: d.build(backs[0]?.id ?? '') })), [backs]);
  return (
    <div className="stack">
      <div className="row wrap">
        {cats.map((c) => <button key={c} className={`chip ${c === cat ? 'on' : ''}`} style={{ boxShadow: 'none' }} onClick={() => setCat(c)}>{c}</button>)}
      </div>
      <div className="lib designs">
        {built.filter(({ d }) => cat === 'Todos' || d.category === cat).map(({ d, r }) => (
          <button key={d.id} className="libitem" style={{ textAlign: 'left' }} onClick={() => onApply({ ...d.build(backs[0]?.id ?? ''), name: d.name })}>
            <IsoPreview modules={r.modules} boards={boards} room={r.room} countertop={r.countertop} height={150} />
            <div className="row" style={{ gap: 6 }}>
              <span className="badge">{d.category}</span>
              <span className={`badge ${d.level === 'Avanzado' ? 'accent' : ''}`}>{d.level}</span>
            </div>
            <div>
              <b>{d.name}</b>
              <div className="muted small">{d.shape} · {d.size} cm</div>
              <div className="muted small">{d.colors} · ~{d.hours} h</div>
            </div>
          </button>
        ))}
      </div>
      <p className="muted small" style={{ margin: 0 }}>Diseños de referencia: ajústalos a las medidas reales del espacio y verifica antes de fabricar.</p>
    </div>
  );
}

function Modules({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const addModule = useStore((s) => s.addModule);
  const boards = useStore((s) => s.boards);
  const backs = useStore((s) => s.backs);
  const settings = useStore((s) => s.settings);
  const [cat, setCat] = useState<string>('Todos');
  const [q, setQ] = useState('');
  const cats = ['Todos', ...Array.from(new Set(TEMPLATES.map((t) => t.category)))];

  const items = useMemo(
    () =>
      TEMPLATES.filter((t) => (cat === 'Todos' || t.category === cat) && (t.name + t.description).toLowerCase().includes(q.toLowerCase())).map((t) => {
        const m = moduleFromTemplate(t, boards[0].id, backs[0].id);
        return { t, m, parts: buildModule(m, boards[0], backs[0], settings).parts };
      }),
    [cat, q, boards, backs, settings],
  );

  return (
    <div className="stack">
      <input className="input" placeholder="Buscar: alacena, clóset, TV…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="row wrap">
        {cats.map((c) => <button key={c} className={`chip ${c === cat ? 'on' : ''}`} style={{ boxShadow: 'none' }} onClick={() => setCat(c)}>{c}</button>)}
      </div>
      <div className="lib">
        {items.map(({ t, m, parts }) => (
          <button key={t.id} className="libitem" style={{ textAlign: 'left' }} onClick={() => { addModule(projectId, t); onClose(); }}>
            {m.kind === 'electro' ? <IsoPreview modules={[m]} boards={boards} height={110} /> : <FrontView module={m} parts={parts} dims={false} height={110} />}
            <div>
              <b>{t.name}</b>
              <div className="muted small">{t.description}</div>
              <div className="muted small mono">{m.width}×{m.height}×{m.depth}</div>
            </div>
          </button>
        ))}
      </div>
      <p className="muted small" style={{ margin: 0 }}>Todos los muebles se ajustan después a la medida que necesites.</p>
    </div>
  );
}
