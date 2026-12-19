import { useMemo, useState } from 'react';
import { FrontView } from '../components/FrontView';
import { IsoPreview } from '../components/IsoPreview';
import { UseDialog } from '../components/UseDialog';
import { IconClose, IconHeart, IconTag, IconTrash } from '../components/icons';
import { buildModule, formatMoney, newProject, type Favorite } from '../engine';
import { figures, timeAgo } from '../lib/insights';
import { useCatalog, useStore } from '../store';

export function Favorites() {
  const favorites = useStore((s) => s.favorites);
  const go = useStore((s) => s.go);
  const [tab, setTab] = useState<'todos' | 'mueble' | 'proyecto'>('todos');
  const [tag, setTag] = useState<string | null>(null);
  const tags = useMemo(() => Array.from(new Set(favorites.flatMap((f) => f.tags))).sort((a, b) => a.localeCompare(b)), [favorites]);
  const top = favorites.filter((f) => f.uses > 0).sort((a, b) => b.uses - a.uses).slice(0, 4);
  const list = favorites.filter((f) => (tab === 'todos' || f.kind === tab) && (!tag || f.tags.includes(tag)));

  return (
    <main className="gpage">
      <div className="ghead">
        <div>
          <div className="kicker">Favoritos</div>
          <h1>Lo que más <i style={{ color: 'var(--accent)' }}>te sirve</i></h1>
        </div>
        <p className="muted" style={{ margin: 0, maxWidth: 420 }}>Cada favorito guarda una copia: si después cambias el proyecto o el mueble original, el favorito queda igual.</p>
      </div>

      {favorites.length === 0 ? (
        <div className="gpanel gempty">
          <span style={{ color: 'var(--accent)' }}><IconHeart size={40} /></span>
          <h2>Aún no tienes favoritos</h2>
          <p className="muted" style={{ margin: 0, maxWidth: 460 }}>Toca el corazón en un mueble del catálogo o en uno de tus proyectos para guardarlo aquí y usarlo de nuevo con un toque.</p>
          <div className="row wrap" style={{ justifyContent: 'center' }}>
            <button className="btn primary lg" onClick={() => go({ name: 'catalog' })}>Ir al catálogo</button>
            <button className="btn lg" onClick={() => go({ name: 'projects' })}>Ver mis proyectos</button>
          </div>
        </div>
      ) : (
        <>
          {top.length > 0 && (
            <section className="stack" style={{ gap: 12 }}>
              <div className="sec-title"><h2>Los que más usas</h2></div>
              <div className="quick" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                {top.map((f) => <TopFav key={f.id} f={f} />)}
              </div>
            </section>
          )}
          <div className="chips">
            {([['todos', 'Todos'], ['mueble', 'Muebles'], ['proyecto', 'Proyectos']] as const).map(([k, l]) => (
              <button key={k} className={`fchip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l} <span className="n">{k === 'todos' ? favorites.length : favorites.filter((f) => f.kind === k).length}</span></button>
            ))}
          </div>
          {tags.length > 0 && (
            <div className="chips" aria-label="Etiquetas">
              <span className="row muted small" style={{ gap: 6 }}><IconTag size={16} />Etiquetas:</span>
              <button className={`fchip ${tag === null ? 'on' : ''}`} style={{ height: 32 }} onClick={() => setTag(null)}>Todas</button>
              {tags.map((t) => <button key={t} className={`fchip ${tag === t ? 'on' : ''}`} style={{ height: 32 }} onClick={() => setTag(tag === t ? null : t)}>{t}</button>)}
            </div>
          )}
          {list.length === 0 ? (
            <div className="gpanel gempty"><h2>Nada con este filtro</h2></div>
          ) : (
            <div className="ccards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>{list.map((f) => <FavCard key={f.id} f={f} allTags={tags} />)}</div>
          )}
        </>
      )}
    </main>
  );
}

function FavArt({ f, height = 130 }: { f: Favorite; height?: number }) {
  const boards = useStore((s) => s.boards);
  const backs = useStore((s) => s.backs);
  const settings = useStore((s) => s.settings);
  const single = f.modules.length === 1 && f.modules[0].kind !== 'electro' && !f.modules[0].corner ? f.modules[0] : null;
  const parts = useMemo(() => {
    if (!single) return [];
    const b = boards.find((x) => x.id === single.boardId) ?? boards[0];
    const bk = backs.find((x) => x.id === single.backId) ?? backs[0];
    return b && bk ? buildModule(single, b, bk, settings).parts : [];
  }, [single, boards, backs, settings]);
  return single ? <FrontView module={single} parts={parts} dims={false} height={height} /> : <IsoPreview modules={f.modules} boards={boards} room={f.room} countertop={f.countertop} height={height} />;
}

function useFavPrice(f: Favorite) {
  const catalog = useCatalog();
  // proyecto de mentiras, solo para calcular: se guarda por favorito
  const p = useMemo(() => ({ ...newProject(f.name), id: f.id, modules: f.modules, room: f.room, countertopColor: f.countertop }), [f.id, f.modules, f.room, f.countertop, f.name]);
  return useMemo(() => figures(p, catalog).total, [p, catalog.boards, catalog.backs, catalog.prices, catalog.settings]); // eslint-disable-line
}

function TopFav({ f }: { f: Favorite }) {
  const [use, setUse] = useState(false);
  const useFav = useStore((s) => s.useFavorite);
  return (
    <>
      <button className="qcard" onClick={() => setUse(true)}>
        <div style={{ height: 80, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><FavArt f={f} height={80} /></div>
        <b>{f.name}</b>
        <span>Usado {f.uses} {f.uses === 1 ? 'vez' : 'veces'}{f.lastUsedAt ? ` · ${timeAgo(f.lastUsedAt)}` : ''}</span>
      </button>
      {use && <UseDialog title={f.name} allowExisting={f.kind === 'mueble' && f.modules.length <= 3} onNew={() => useFav(f.id)} onExisting={(pid) => useFav(f.id, pid)} onClose={() => setUse(false)} />}
    </>
  );
}

function FavCard({ f, allTags }: { f: Favorite; allTags: string[] }) {
  const update = useStore((s) => s.updateFavorite);
  const remove = useStore((s) => s.removeFavorite);
  const useFav = useStore((s) => s.useFavorite);
  const currency = useStore((s) => s.settings.currency);
  const price = useFavPrice(f);
  const [use, setUse] = useState(false);
  const [newTag, setNewTag] = useState('');
  const addTag = (t: string) => {
    const v = t.trim();
    if (v && !f.tags.includes(v)) update(f.id, { tags: [...f.tags, v] });
    setNewTag('');
  };
  const listId = `tags-${f.id}`;

  return (
    <div className="gpanel ccard">
      <div className="art"><FavArt f={f} /></div>
      <div className="body">
        <div className="row" style={{ gap: 6 }}>
          <span className={`spill ${f.kind === 'proyecto' ? 'accent' : ''}`}>{f.kind === 'proyecto' ? 'Proyecto' : 'Mueble'}</span>
          <span className="muted small">{f.modules.length} mueble{f.modules.length === 1 ? '' : 's'}{f.uses ? ` · usado ${f.uses}×` : ''}</span>
        </div>
        <input className="input" value={f.name} onChange={(e) => update(f.id, { name: e.target.value })} aria-label="Nombre del favorito" style={{ fontWeight: 700, fontSize: 15 }} />
        <textarea className="input" rows={2} placeholder="Nota: cliente, precio acordado, qué cambiar…" value={f.note ?? ''} onChange={(e) => update(f.id, { note: e.target.value || undefined })} aria-label="Nota" style={{ resize: 'vertical' }} />
        <div className="chips" style={{ gap: 6 }}>
          {f.tags.map((t) => (
            <span key={t} className="spill row" style={{ gap: 4 }}>{t}<button className="iconbtn" style={{ width: 22, height: 22, padding: 0 }} aria-label={`Quitar etiqueta ${t}`} onClick={() => update(f.id, { tags: f.tags.filter((x) => x !== t) })}><IconClose size={12} /></button></span>
          ))}
          <input className="input" list={listId} value={newTag} placeholder="+ etiqueta" aria-label="Agregar etiqueta" onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addTag(newTag); }} onBlur={() => addTag(newTag)} style={{ height: 30, width: 110, padding: '0 8px', fontSize: 12 }} />
          <datalist id={listId}>{allTags.filter((t) => !f.tags.includes(t)).map((t) => <option key={t} value={t} />)}</datalist>
        </div>
        <div className="row" style={{ marginTop: 'auto', paddingTop: 6 }}>
          <div className="grow"><div className="muted small">Hoy costaría aprox.</div><b className="serif" style={{ fontSize: 18 }}>{price ? formatMoney(price, currency) : '—'}</b></div>
          <button className="iconbtn" title="Quitar de favoritos" aria-label={`Quitar ${f.name} de favoritos`} onClick={() => { if (confirm(`¿Quitar "${f.name}" de favoritos?`)) remove(f.id); }}><IconTrash size={18} /></button>
          <button className="btn sm primary" onClick={() => setUse(true)}>Usar</button>
        </div>
      </div>
      {use && <UseDialog title={f.name} allowExisting={f.kind === 'mueble' && f.modules.length <= 3} onNew={() => useFav(f.id)} onExisting={(pid) => useFav(f.id, pid)} onClose={() => setUse(false)} />}
    </div>
  );
}
