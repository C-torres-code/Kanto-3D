import { useMemo, useRef, useState } from 'react';
import { useInstallButton } from '../App';
import { HeroKitchen } from '../components/HeroKitchen';
import { IsoPreview } from '../components/IsoPreview';
import { IconArrow, IconCalendar, IconClock, IconCloset, IconDownload, IconGrid, IconHeart, IconKitchen, IconPlus, IconSearch, IconSketch, IconSparkle } from '../components/icons';
import { formatMoney, formatSheets, sheetsLabel, type Project } from '../engine';
import { CATALOG_ITEMS, CATEGORIES } from '../lib/catalog-items';
import { expiringQuotes, figures, GROUP_PILL, groupOf, initials, monthSummary, shortMoney, timeAgo, tint, upcomingDeliveries } from '../lib/insights';
import { STATUS_LABEL } from './Projects';
import { useCatalog, useStore, type LibTab } from '../store';

/** Novedades de la app (lo último que se agregó) */
const NEWS = [
  'Nueva interfaz: menú superior en el computador y menú de íconos en el celular.',
  'Catálogo de muebles con precio aproximado según tus precios, y favoritos con notas y etiquetas.',
  'Travesaño delantero completo de lateral a lateral, con destaje en los divisores.',
  'Botón "Medidas": un toque muestra las medidas, dos muestran también las internas; doble clic para cambiarlas.',
  'Base del mueble sobre patas niveladoras o losa de cemento, con o sin zócalo.',
];

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
};

export function Home() {
  const projects = useStore((s) => s.projects);
  const favorites = useStore((s) => s.favorites);
  const workshop = useStore((s) => s.workshop);
  const createProject = useStore((s) => s.createProject);
  const go = useStore((s) => s.go);
  const catalog = useCatalog();
  const inst = useInstallButton();
  const cur = catalog.settings.currency;

  const recent = useMemo(() => [...projects].filter((p) => p.status !== 'cancelado').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [projects]);
  const last = recent.find((p) => p.modules.length > 0);
  const lastFig = useMemo(() => (last ? figures(last, catalog) : null), [last, catalog]);
  const month = useMemo(() => monthSummary(projects, catalog), [projects, catalog]);
  const expiring = useMemo(() => expiringQuotes(projects, catalog.settings.validityDays), [projects, catalog.settings.validityDays]);
  const deliveries = useMemo(() => upcomingDeliveries(projects).slice(0, 4), [projects]);
  const delta = month.prevQuoted > 0 ? Math.round(((month.quoted - month.prevQuoted) / month.prevQuoted) * 100) : null;

  const start = (open: LibTab, name?: string) => createProject(name, open);
  const bars = (vals: number[]) => {
    const mx = Math.max(1, ...vals);
    return <div className="bars" aria-hidden>{vals.map((v, i) => <i key={i} className={i === vals.length - 1 ? 'last' : ''} style={{ height: `${Math.max(6, (v / mx) * 40)}px` }} />)}</div>;
  };

  return (
    <main className="gpage">
      <div className="row wrap" style={{ justifyContent: 'space-between', gap: 12 }}>
        <div className="muted" style={{ fontSize: 15 }}>{greeting()}{workshop.name ? <>, <b style={{ color: 'var(--text)' }}>{workshop.name}</b></> : ''}</div>
        <GlobalSearch />
      </div>

      <section className="gpanel hero3d">
        <div className="hero3d-text">
          <div>
            <div className="kicker">{workshop.name ? `${workshop.name}${workshop.city ? ` · ${workshop.city}` : ''}` : 'Kanto 3D'}</div>
            <h1 style={{ marginTop: 14 }}>Diseña en 3D.<br /><i>Cotiza al instante.</i></h1>
            <p>De la medida de la pared a la cotización por WhatsApp, sin salir de la app.</p>
          </div>
          <div className="row wrap hero3d-actions" style={{ gap: 12 }}>
            <button className="btn primary lg" onClick={() => createProject()}><IconPlus size={18} />Nuevo proyecto</button>
            <button className="btn lg" onClick={() => start('boceto')}>Subir un boceto</button>
          </div>
        </div>
        <div className="hero3d-art">
          <HeroKitchen />
          {last && lastFig ? (
            <>
              <div className="ftag hide-m" style={{ left: 0, top: 64 }}><small>METROS LINEALES</small><b className="serif">{lastFig.linear.toLocaleString('es-CO')} m</b></div>
              <div className="ftag hide-m" style={{ right: 24, top: 30 }}><b>{lastFig.pieces} piezas</b><div className="muted small">{sheetsLabel(lastFig.sheets)} · {last.name}</div></div>
              <div className="ftag" style={{ right: 40, bottom: 24 }}><small>COTIZACIÓN</small><b className="serif" style={{ color: 'var(--accent)', fontSize: 22 }}>{formatMoney(lastFig.total, cur)}</b></div>
            </>
          ) : (
            <>
              <div className="ftag hide-m" style={{ right: 24, top: 30 }}><b>Despiece y plan de corte</b><div className="muted small">automáticos</div></div>
              <div className="ftag" style={{ right: 40, bottom: 24 }}><small>COTIZACIÓN</small><b className="serif" style={{ color: 'var(--accent)' }}>Lista para WhatsApp</b></div>
            </>
          )}
        </div>
      </section>

      <section className="quick" aria-label="Accesos rápidos">
        <button className="qcard" onClick={() => start('generar', 'Cocina')}><span className="qi"><IconKitchen /></span><b>Cocina rápida</b><span>Mide la pared y te armo bajos y aéreos</span></button>
        <button className="qcard" onClick={() => start('closet', 'Clóset')}><span className="qi"><IconCloset /></span><b>Clóset</b><span>Batientes o corredizas, con cajones</span></button>
        <button className="qcard" onClick={() => start('boceto')}><span className="qi"><IconSketch /></span><b>Desde un boceto</b><span>Sube la foto del dibujo a mano</span></button>
        <button className="qcard" onClick={() => start('ia')}><span className="qi"><IconSparkle /></span><b>Asistente de diseño</b><span>Escribe lo que quieres y te doy opciones</span></button>
        <button className="qcard" onClick={() => go({ name: 'catalog' })}><span className="qi"><IconGrid /></span><b>Desde el catálogo</b><span>Parte de un mueble ya diseñado</span></button>
      </section>

      <section className="kpis" aria-label="Resumen del mes">
        <div className="gpanel kpi"><div><div className="lbl">Cotizado este mes</div><div className="val">{shortMoney(month.quoted)}</div><div className="sub" style={delta !== null ? { color: delta >= 0 ? 'var(--ok)' : 'var(--err)' } : undefined}>{delta !== null ? `${delta >= 0 ? '+' : ''}${delta}% vs el mes pasado` : `${month.sentCount} ${month.sentCount === 1 ? 'cotización' : 'cotizaciones'}`}</div></div>{bars(month.series.quoted)}</div>
        <div className="gpanel kpi"><div><div className="lbl">Aprobados este mes</div><div className="val">{month.approved}{month.sentCount ? <span className="muted" style={{ fontSize: 18 }}> de {month.sentCount}</span> : null}</div><div className="sub" style={{ color: 'var(--ok)' }}>{month.sentCount ? `${Math.round((month.approved / month.sentCount) * 100)}% de cierre` : 'Envía tu primera cotización'}</div></div>{bars(month.series.approved)}</div>
        <div className="gpanel kpi"><div><div className="lbl">Hojas de melamina</div><div className="val">{formatSheets(month.sheets)}</div><div className="sub">en proyectos aprobados</div></div>{bars(month.series.sheets)}</div>
        <div className="gpanel kpi"><div><div className="lbl">Entregas pendientes</div><div className="val">{month.upcoming}</div><div className="sub" style={month.upcoming ? { color: 'var(--warn)' } : undefined}>{deliveries[0] ? `próxima: ${fmtDay(deliveries[0].date)}` : 'pon la fecha en Proyectos'}</div></div>{bars(month.series.upcoming)}</div>
      </section>

      <div className="gsplit">
        <section className="gpanel pad stack" style={{ gap: 4 }}>
          <div className="sec-title" style={{ marginBottom: 6 }}><h2>Continúa donde quedaste</h2>{recent.length > 0 && <button className="linkbtn" onClick={() => go({ name: 'projects' })}>Ver todos</button>}</div>
          {recent.length === 0 ? (
            <div className="stack" style={{ padding: '18px 0', gap: 10 }}>
              <p className="muted" style={{ margin: 0 }}>Todavía no tienes proyectos. Empieza con un acceso rápido o desde el catálogo.</p>
              <div><button className="btn primary" onClick={() => createProject('Mi primer proyecto')}>Crear mi primer proyecto</button></div>
            </div>
          ) : (
            <>
              {recent[0] && <ContinueHero p={recent[0]} />}
              {recent.slice(1, 4).map((p) => <ProjectRow key={p.id} p={p} />)}
            </>
          )}
        </section>

        <div className="stack" style={{ gap: 16 }}>
          {(expiring.length > 0 || deliveries.length > 0) && (
            <section className="gpanel pad stack" style={{ gap: 10 }}>
              <div className="sec-title"><h2>Pendientes</h2></div>
              {expiring.map(({ p, days }) => (
                <button key={p.id} className="plist-row" onClick={() => go({ name: 'editor', projectId: p.id })}>
                  <span className="qi" style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--warn-soft)', color: 'var(--warn)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IconClock /></span>
                  <div className="grow"><b>{p.name}</b><div className="small" style={{ color: days < 0 ? 'var(--err)' : 'var(--warn)', fontWeight: 700 }}>{days < 0 ? `Cotización vencida hace ${-days} día${days === -1 ? '' : 's'}` : days === 0 ? 'La cotización vence hoy' : `La cotización vence en ${days} día${days === 1 ? '' : 's'}`}</div></div>
                  <IconArrow size={18} />
                </button>
              ))}
              {deliveries.map(({ p, date }) => (
                <button key={p.id} className="plist-row" onClick={() => go({ name: 'editor', projectId: p.id })}>
                  <span style={{ width: 44, height: 46, borderRadius: 10, background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <small style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)' }}>{date.toLocaleDateString('es-CO', { month: 'short' }).replace('.', '').toUpperCase()}</small>
                    <b style={{ fontSize: 17 }}>{date.getDate()}</b>
                  </span>
                  <div className="grow"><b>Entregar {p.name}</b><div className="muted small">{p.client.name || STATUS_LABEL[p.status]}</div></div>
                  <IconCalendar size={18} />
                </button>
              ))}
            </section>
          )}
          <button className="gpanel pad row" style={{ gap: 16, textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit' }} onClick={() => go({ name: 'catalog' })}>
            <div className="grow">
              <div className="kicker" style={{ color: 'var(--accent)' }}>Catálogo</div>
              <div className="serif" style={{ fontSize: 22, marginTop: 6, lineHeight: 1.2 }}>{CATALOG_ITEMS.length} muebles listos para ajustar a tus medidas</div>
              <div className="muted small" style={{ marginTop: 8 }}>{CATEGORIES.slice(0, 5).join(' · ')}</div>
            </div>
            <span style={{ width: 48, height: 48, borderRadius: '50%', background: 'var(--accent)', color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><IconArrow /></span>
          </button>
        </div>
      </div>

      <div className="gsplit">
        <section className="gpanel pad stack" style={{ gap: 12 }}>
          <div className="sec-title"><h2>Favoritos</h2><button className="linkbtn" onClick={() => go({ name: 'favorites' })}>{favorites.length ? 'Ver todos' : 'Abrir'}</button></div>
          {favorites.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>Toca el <IconHeart size={14} /> en el catálogo o en tus proyectos para tener a mano lo que más haces.</p>
          ) : (
            <div className="quick" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
              {[...favorites].sort((a, b) => b.uses - a.uses).slice(0, 4).map((f) => (
                <button key={f.id} className="qcard" onClick={() => go({ name: 'favorites' })}>
                  <div style={{ height: 70, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IsoPreview modules={f.modules} boards={catalog.boards} room={f.room} countertop={f.countertop} height={70} /></div>
                  <b style={{ fontSize: 13 }}>{f.name}</b>
                </button>
              ))}
            </div>
          )}
        </section>
        <div className="stack" style={{ gap: 16 }}>
          {!inst.installed && (
            <section className="gpanel pad row" style={{ gap: 14, alignItems: 'center' }}>
              <span className="qi" style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--accent-soft)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><IconDownload /></span>
              <div className="grow"><b>Lleva Kanto en tu celular</b><div className="muted small">Se instala como app y funciona sin internet en el taller y en la obra.</div></div>
              <button className="btn primary" onClick={inst.onClick}>Descargar</button>
            </section>
          )}
          <section className="gpanel pad stack" style={{ gap: 8 }}>
            <div className="sec-title"><h2>Novedades</h2></div>
            <ul className="news" style={{ margin: 0, paddingLeft: 18 }}>{NEWS.map((n) => <li key={n}>{n}</li>)}</ul>
          </section>
        </div>
      </div>
    </main>
  );
}

const fmtDay = (d: Date) => d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });

function ContinueHero({ p }: { p: Project }) {
  const go = useStore((s) => s.go);
  const boards = useStore((s) => s.boards);
  const catalog = useCatalog();
  const f = useMemo(() => figures(p, catalog), [p, catalog]);
  const g = groupOf(p.status);
  return (
    <button className="plist-row" style={{ borderTop: 0, alignItems: 'stretch', gap: 16, padding: '4px 0 12px' }} onClick={() => go({ name: 'editor', projectId: p.id })}>
      <div style={{ width: 150, height: 100, borderRadius: 14, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' }}>
        {p.modules.length ? <IsoPreview modules={p.modules} boards={boards} room={p.room} countertop={p.countertopColor} height={96} /> : <span className="muted small">Sin muebles</span>}
      </div>
      <div className="grow stack" style={{ gap: 4, justifyContent: 'center' }}>
        <div className="row" style={{ gap: 8 }}><span className={`spill ${GROUP_PILL[g]}`}>{STATUS_LABEL[p.status]}</span><span className="muted small">{timeAgo(p.updatedAt)}</span></div>
        <b className="serif" style={{ fontSize: 20, lineHeight: 1.2 }}>{p.name}</b>
        <div className="muted small">{p.client.name || 'Sin cliente'} · {p.modules.length} mueble{p.modules.length === 1 ? '' : 's'}{f.total ? ` · ${formatMoney(f.total, catalog.settings.currency)}` : ''}</div>
        <span className="linkbtn" style={{ alignSelf: 'flex-start' }}>Continuar →</span>
      </div>
    </button>
  );
}

function ProjectRow({ p }: { p: Project }) {
  const go = useStore((s) => s.go);
  const catalog = useCatalog();
  const f = useMemo(() => figures(p, catalog), [p, catalog]);
  const g = groupOf(p.status);
  return (
    <button className="plist-row" onClick={() => go({ name: 'editor', projectId: p.id })}>
      <span className="ini" style={{ background: tint(p.id) }}>{initials(p.name)}</span>
      <div className="grow" style={{ minWidth: 0 }}><b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</b><div className="muted small">{p.modules.length} mueble{p.modules.length === 1 ? '' : 's'} · {timeAgo(p.updatedAt)}</div></div>
      <span className={`spill ${GROUP_PILL[g]} hide-mobile`}>{STATUS_LABEL[p.status]}</span>
      <b style={{ minWidth: 90, textAlign: 'right' }}>{f.total ? shortMoney(f.total) : '—'}</b>
    </button>
  );
}

/** buscador general: proyectos, catálogo y favoritos */
function GlobalSearch() {
  const projects = useStore((s) => s.projects);
  const favorites = useStore((s) => s.favorites);
  const go = useStore((s) => s.go);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const t = q.trim().toLowerCase();
  const res = t.length < 2 ? [] : [
    ...projects.filter((p) => `${p.name} ${p.client.name}`.toLowerCase().includes(t)).slice(0, 5).map((p) => ({ k: `p${p.id}`, label: p.name, sub: `Proyecto · ${p.client.name || STATUS_LABEL[p.status]}`, act: () => go({ name: 'editor', projectId: p.id }) })),
    ...favorites.filter((f) => `${f.name} ${f.note ?? ''} ${f.tags.join(' ')}`.toLowerCase().includes(t)).slice(0, 3).map((f) => ({ k: `f${f.id}`, label: f.name, sub: 'Favorito', act: () => go({ name: 'favorites' }) })),
    ...CATALOG_ITEMS.filter((i) => `${i.name} ${i.description} ${i.category}`.toLowerCase().includes(t)).slice(0, 5).map((i) => ({ k: i.key, label: i.name, sub: `Catálogo · ${i.category}`, act: () => go({ name: 'catalog' }) })),
  ];
  return (
    <div className="gsearch" ref={box} style={{ width: 'min(380px, 100%)' }} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <label><IconSearch size={18} /><input aria-label="Buscar proyectos, muebles o favoritos" placeholder="Buscar proyectos, muebles, clientes" value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} /></label>
      {open && t.length >= 2 && (
        <div className="gpanel gsearch-res" role="listbox">
          {res.length === 0 ? <div className="muted small" style={{ padding: 10 }}>No encontramos «{q}».</div> : res.map((r) => (
            <button key={r.k} onClick={() => { setOpen(false); setQ(''); r.act(); }}><div className="grow"><b>{r.label}</b><div className="muted small">{r.sub}</div></div><IconArrow size={16} /></button>
          ))}
        </div>
      )}
    </div>
  );
}
