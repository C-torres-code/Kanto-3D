import { useMemo } from 'react';
import { computeProject, formatMoney, type Project, type ProjectStatus } from '../engine';
import { IsoPreview } from '../components/IsoPreview';
import { useCatalog, useStore } from '../store';

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  borrador: 'Borrador',
  enviado: 'Enviado al cliente',
  aprobado: 'Aprobado',
  en_corte: 'En corte',
  en_armado: 'En armado',
  instalado: 'Instalado',
  cancelado: 'Cancelado',
};

export function Projects() {
  const projects = useStore((s) => s.projects);
  const createProject = useStore((s) => s.createProject);
  const workshop = useStore((s) => s.workshop);
  const go = useStore((s) => s.go);

  return (
    <main className="page">
      <div className="hero">
        <div>
          <p className="muted" style={{ margin: '0 0 4px', fontWeight: 600 }}>{workshop.name ? `Hola, ${workshop.name}` : 'Bienvenido a Kanto 3D'}</p>
          <h1>Tus proyectos</h1>
        </div>
        <button className="btn primary" onClick={() => createProject()}>＋ Nuevo proyecto</button>
      </div>

      {!workshop.name && (
        <div className="card pad row wrap" style={{ marginBottom: 18, justifyContent: 'space-between' }}>
          <div>
            <h3>Configura tu taller y tus precios</h3>
            <p className="muted" style={{ margin: '4px 0 0' }}>Así tus presupuestos salen con tu nombre y con los precios de tu distribuidor.</p>
          </div>
          <button className="btn" onClick={() => go({ name: 'settings' })}>Configurar ahora</button>
        </div>
      )}

      {projects.length === 0 ? (
        <div className="card empty">
          <h2>Diseña tu primer mueble</h2>
          <p className="muted">Elige un modelo de la biblioteca, ajusta las medidas y obtén el 3D, el despiece, el plano de corte y el presupuesto.</p>
          <button className="btn primary" onClick={() => createProject('Mi primer proyecto')}>Empezar</button>
        </div>
      ) : (
        <div className="projects">
          {projects.map((p) => <ProjectCard key={p.id} p={p} />)}
        </div>
      )}
    </main>
  );
}

function ProjectCard({ p }: { p: Project }) {
  const go = useStore((s) => s.go);
  const del = useStore((s) => s.deleteProject);
  const dup = useStore((s) => s.duplicateProject);
  const boards = useStore((s) => s.boards);
  const catalog = useCatalog();
  const total = useMemo(() => (p.modules.length ? computeProject(p, catalog).budgets[p.tier].total : 0), [p, catalog.boards, catalog.backs, catalog.prices, catalog.settings]); // eslint-disable-line

  return (
    <div className="card pcard" onClick={() => go({ name: 'editor', projectId: p.id })}>
      <div className="thumb">
        {p.modules.length ? <IsoPreview modules={p.modules} boards={boards} room={p.room} countertop={p.countertopColor} height={120} /> : <span className="muted small" style={{ border: 0 }}>Sin muebles todavía</span>}
      </div>
      <div className="pad stack" style={{ gap: 6 }}>
        <div className="row">
          <h3 className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</h3>
          <span className={`badge ${p.status === 'aprobado' ? 'ok' : ''}`}>{STATUS_LABEL[p.status]}</span>
        </div>
        <div className="muted small">{p.client.name || 'Sin cliente'} · {p.modules.length} mueble{p.modules.length === 1 ? '' : 's'}</div>
        <div className="row">
          <b className="grow mono">{total ? formatMoney(total) : '—'}</b>
          <button className="iconbtn" title="Duplicar" onClick={(e) => { e.stopPropagation(); dup(p.id); }}>⧉</button>
          <button className="iconbtn" title="Eliminar" onClick={(e) => { e.stopPropagation(); if (confirm(`¿Eliminar "${p.name}"?`)) del(p.id); }}>🗑</button>
        </div>
      </div>
    </div>
  );
}
