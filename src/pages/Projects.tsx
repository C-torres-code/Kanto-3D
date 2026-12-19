import { useMemo, useState } from 'react';
import { formatMoney, type Project, type ProjectStatus } from '../engine';
import { IsoPreview } from '../components/IsoPreview';
import { HeartButton, useFavorite } from '../components/UseDialog';
import { IconCalendar, IconCopy, IconPlus, IconSearch, IconTrash } from '../components/icons';
import { figures, GROUP_LABEL, GROUP_PILL, groupOf, timeAgo, type StatusGroup } from '../lib/insights';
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

const GROUPS: StatusGroup[] = ['borrador', 'enviado', 'aprobado', 'produccion', 'entregado', 'cancelado'];

export function Projects() {
  const projects = useStore((s) => s.projects);
  const createProject = useStore((s) => s.createProject);
  const workshop = useStore((s) => s.workshop);
  const go = useStore((s) => s.go);
  const [group, setGroup] = useState<StatusGroup | 'todos'>('todos');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'recientes' | 'entrega' | 'nombre'>('recientes');

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of projects) c[groupOf(p.status)] = (c[groupOf(p.status)] ?? 0) + 1;
    return c;
  }, [projects]);

  const list = projects
    .filter((p) => (group === 'todos' ? p.status !== 'cancelado' : groupOf(p.status) === group))
    .filter((p) => `${p.name} ${p.client.name}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => {
      if (sort === 'nombre') return a.name.localeCompare(b.name);
      if (sort === 'entrega') return (a.deliveryDate ?? '9999').localeCompare(b.deliveryDate ?? '9999');
      return b.updatedAt.localeCompare(a.updatedAt);
    });

  return (
    <main className="gpage">
      <div className="ghead">
        <div>
          <div className="kicker">{workshop.name || 'Tu taller'}</div>
          <h1>Tus proyectos</h1>
        </div>
        <button className="btn primary lg" onClick={() => createProject()}><IconPlus size={18} />Nuevo proyecto</button>
      </div>

      {!workshop.name && (
        <div className="gpanel pad row wrap" style={{ justifyContent: 'space-between' }}>
          <div>
            <h3>Configura tu taller y tus precios</h3>
            <p className="muted" style={{ margin: '4px 0 0' }}>Así tus presupuestos salen con tu nombre y con los precios de tu distribuidor.</p>
          </div>
          <button className="btn" onClick={() => go({ name: 'settings' })}>Configurar ahora</button>
        </div>
      )}

      {projects.length > 0 && (
        <>
          <div className="row wrap" style={{ gap: 12 }}>
            <div className="gsearch grow" style={{ minWidth: 220 }}>
              <label><IconSearch size={18} /><input aria-label="Buscar proyecto" placeholder="Buscar por proyecto o cliente" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            </div>
            <label className="row small" style={{ gap: 8 }}>
              <span className="muted">Ordenar</span>
              <select className="input" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} style={{ height: 46, width: 'auto' }}>
                <option value="recientes">Más recientes</option>
                <option value="entrega">Fecha de entrega</option>
                <option value="nombre">Nombre</option>
              </select>
            </label>
          </div>
          <div className="chips">
            <button className={`fchip ${group === 'todos' ? 'on' : ''}`} onClick={() => setGroup('todos')}>Todos <span className="n">{projects.filter((p) => p.status !== 'cancelado').length}</span></button>
            {GROUPS.filter((g) => g !== 'cancelado' || counts.cancelado).map((g) => (
              <button key={g} className={`fchip ${group === g ? 'on' : ''}`} onClick={() => setGroup(g)}>{GROUP_LABEL[g]} <span className="n">{counts[g] ?? 0}</span></button>
            ))}
          </div>
        </>
      )}

      {projects.length === 0 ? (
        <div className="gpanel gempty">
          <h2>Diseña tu primer mueble</h2>
          <p className="muted" style={{ margin: 0 }}>Parte del catálogo, de un boceto o de las medidas de la pared y obtén el 3D, el despiece, el plano de corte y la cotización.</p>
          <div className="row wrap" style={{ justifyContent: 'center' }}>
            <button className="btn primary lg" onClick={() => createProject('Mi primer proyecto')}>Empezar</button>
            <button className="btn lg" onClick={() => go({ name: 'catalog' })}>Ver catálogo</button>
          </div>
        </div>
      ) : list.length === 0 ? (
        <div className="gpanel gempty"><h2>Nada por aquí</h2><p className="muted" style={{ margin: 0 }}>No hay proyectos con este filtro.</p></div>
      ) : (
        <div className="projects">{list.map((p) => <ProjectCard key={p.id} p={p} />)}</div>
      )}
    </main>
  );
}

function ProjectCard({ p }: { p: Project }) {
  const go = useStore((s) => s.go);
  const del = useStore((s) => s.deleteProject);
  const dup = useStore((s) => s.duplicateProject);
  const update = useStore((s) => s.updateProject);
  const boards = useStore((s) => s.boards);
  const catalog = useCatalog();
  const fav = useFavorite(`proj:${p.id}`);
  const total = useMemo(() => figures(p, catalog).total, [p, catalog.boards, catalog.backs, catalog.prices, catalog.settings]); // eslint-disable-line
  const g = groupOf(p.status);
  const late = p.deliveryDate && g !== 'entregado' && g !== 'cancelado' && new Date(`${p.deliveryDate}T23:59:59`).getTime() < Date.now();

  return (
    <div className="gpanel pcard" style={{ position: 'relative', overflow: 'hidden' }} onClick={() => go({ name: 'editor', projectId: p.id })}>
      <div className="thumb">
        {p.modules.length ? <IsoPreview modules={p.modules} boards={boards} room={p.room} countertop={p.countertopColor} height={120} /> : <span className="muted small" style={{ border: 0 }}>Sin muebles todavía</span>}
      </div>
      {p.modules.length > 0 && <HeartButton on={fav.on} label={p.name} onClick={() => fav.toggle(() => ({ kind: 'proyecto', name: p.name, modules: p.modules, room: p.room, countertop: p.countertopColor }))} />}
      <div className="pad stack" style={{ gap: 8 }}>
        <div className="row">
          <h3 className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 18 }}>{p.name}</h3>
          <span className={`spill ${GROUP_PILL[g]}`} title={STATUS_LABEL[p.status]}>{STATUS_LABEL[p.status]}</span>
        </div>
        <div className="muted small">{p.client.name || 'Sin cliente'} · {p.modules.length} mueble{p.modules.length === 1 ? '' : 's'} · {timeAgo(p.updatedAt)}</div>
        <label className="row small" style={{ gap: 8 }} onClick={(e) => e.stopPropagation()}>
          <IconCalendar size={16} />
          <span className={late ? '' : 'muted'} style={late ? { color: 'var(--err)', fontWeight: 700 } : undefined}>{late ? 'Entrega vencida' : 'Entrega'}</span>
          <input type="date" className="input" value={p.deliveryDate ?? ''} onChange={(e) => update(p.id, { deliveryDate: e.target.value || undefined })} style={{ height: 34, width: 'auto', padding: '0 8px' }} aria-label={`Fecha de entrega de ${p.name}`} />
        </label>
        <div className="row">
          <b className="grow serif" style={{ fontSize: 19 }}>{total ? formatMoney(total, catalog.settings.currency) : '—'}</b>
          <button className="iconbtn" title="Duplicar" aria-label={`Duplicar ${p.name}`} onClick={(e) => { e.stopPropagation(); dup(p.id); }}><IconCopy size={18} /></button>
          <button className="iconbtn" title="Eliminar" aria-label={`Eliminar ${p.name}`} onClick={(e) => { e.stopPropagation(); if (confirm(`¿Eliminar "${p.name}"?`)) del(p.id); }}><IconTrash size={18} /></button>
        </div>
      </div>
    </div>
  );
}
