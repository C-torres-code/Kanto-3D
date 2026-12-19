import { useMemo, useState } from 'react';
import { FrontView } from '../components/FrontView';
import { IsoPreview } from '../components/IsoPreview';
import { HeartButton, UseDialog, useFavorite } from '../components/UseDialog';
import { IconSearch } from '../components/icons';
import { buildModule, formatMoney, TEMPLATES } from '../engine';
import { approxPrice, CATALOG_ITEMS, CATEGORIES, type CatalogCategory, type CatalogItem } from '../lib/catalog-items';
import { useCatalog, useStore } from '../store';

export function Catalog() {
  const [cat, setCat] = useState<CatalogCategory | 'Todo'>('Todo');
  const [type, setType] = useState<'todo' | 'mueble' | 'ambiente'>('todo');
  const [q, setQ] = useState('');
  const counts = useMemo(() => Object.fromEntries(CATEGORIES.map((c) => [c, CATALOG_ITEMS.filter((i) => i.category === c).length])), []);
  const items = CATALOG_ITEMS.filter((i) => (cat === 'Todo' || i.category === cat) && (type === 'todo' || i.type === type) && (i.name + ' ' + i.description).toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <main className="gpage">
      <div className="ghead">
        <div>
          <div className="kicker">Catálogo de muebles</div>
          <h1>{CATALOG_ITEMS.length} muebles listos <i style={{ color: 'var(--accent)' }}>para tus medidas</i></h1>
        </div>
        <div className="gsearch" style={{ width: 'min(360px, 100%)' }}>
          <label><IconSearch size={18} /><input aria-label="Buscar en el catálogo" placeholder="Buscar: alacena, clóset, TV…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        </div>
      </div>
      <div className="chips">
        <button className={`fchip ${cat === 'Todo' ? 'on' : ''}`} onClick={() => setCat('Todo')}>Todo <span className="n">{CATALOG_ITEMS.length}</span></button>
        {CATEGORIES.filter((c) => counts[c]).map((c) => (
          <button key={c} className={`fchip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c} <span className="n">{counts[c]}</span></button>
        ))}
      </div>
      <div className="chips">
        {([['todo', 'Muebles y ambientes'], ['mueble', 'Muebles sueltos'], ['ambiente', 'Ambientes completos']] as const).map(([k, l]) => (
          <button key={k} className={`fchip ${type === k ? 'on' : ''}`} style={{ height: 34 }} onClick={() => setType(k)}>{l}</button>
        ))}
      </div>
      {items.length === 0 ? (
        <div className="gpanel gempty"><h2>No encontramos ese mueble</h2><p className="muted" style={{ margin: 0 }}>Prueba con otra palabra o con otra categoría.</p></div>
      ) : (
        <div className="ccards">{items.map((i) => <CatalogCard key={i.key} item={i} />)}</div>
      )}
      <p className="muted small" style={{ margin: 0 }}>Los precios son aproximados, con tus precios de Configuraciones en gama estándar y la primera melamina de tu lista. Al usarlo lo ajustas a la medida real.</p>
    </main>
  );
}

export function CatalogArt({ item, height = 130 }: { item: CatalogItem; height?: number }) {
  const boards = useStore((s) => s.boards);
  const backs = useStore((s) => s.backs);
  const settings = useStore((s) => s.settings);
  const built = useMemo(() => item.build(boards[0]?.id ?? '', backs[0]?.id ?? ''), [item, boards, backs]);
  const single = item.type === 'mueble' && built.modules.length === 1 && built.modules[0].kind !== 'electro' ? built.modules[0] : null;
  const parts = useMemo(() => (single && boards[0] && backs[0] ? buildModule(single, boards[0], backs[0], settings).parts : []), [single, boards, backs, settings]);
  return single ? <FrontView module={single} parts={parts} dims={false} height={height} /> : <IsoPreview modules={built.modules} boards={boards} room={built.room} countertop={built.countertop} height={height} />;
}

function CatalogCard({ item }: { item: CatalogItem }) {
  const catalog = useCatalog();
  const fav = useFavorite(item.key);
  const [use, setUse] = useState(false);
  const price = useMemo(() => approxPrice(item, catalog), [item, catalog.prices, catalog.boards, catalog.backs, catalog.settings]); // eslint-disable-line
  const toggleFav = () => fav.toggle(() => {
    const b = item.build(catalog.boards[0]?.id ?? '', catalog.backs[0]?.id ?? '');
    return { kind: 'mueble', name: item.name, modules: b.modules, room: b.room, countertop: b.countertop };
  });
  return (
    <div className="gpanel ccard">
      <div className="art"><CatalogArt item={item} /></div>
      <HeartButton on={fav.on} onClick={toggleFav} label={item.name} />
      <div className="body">
        <div className="row" style={{ gap: 6 }}><span className="spill">{item.category}</span>{item.type === 'ambiente' && <span className="spill accent">Ambiente</span>}</div>
        <b style={{ fontSize: 15 }}>{item.name}</b>
        <div className="muted small">{item.description}</div>
        <div className="muted small mono">{item.dims}</div>
        <div className="row" style={{ marginTop: 'auto', paddingTop: 6 }}>
          <div className="grow"><div className="muted small">Desde aprox.</div><b className="serif" style={{ fontSize: 18 }}>{price ? formatMoney(price, catalog.settings.currency) : '—'}</b></div>
          <button className="btn sm primary" onClick={() => setUse(true)}>Usar</button>
        </div>
      </div>
      {use && <UseCatalogItem item={item} onClose={() => setUse(false)} />}
    </div>
  );
}

export function UseCatalogItem({ item, onClose }: { item: CatalogItem; onClose: () => void }) {
  const s = useStore();
  const onNew = () => {
    const b = item.build(s.boards[0]?.id ?? '', s.backs[0]?.id ?? '');
    s.createFromLayout(item.name, b);
    onClose();
  };
  const onExisting = (projectId: string) => {
    const t = TEMPLATES.find((x) => x.id === item.templateId);
    if (t) { s.addModule(projectId, t); s.go({ name: 'editor', projectId }); }
    onClose();
  };
  return <UseDialog title={item.name} allowExisting={item.type === 'mueble'} onNew={onNew} onExisting={onExisting} onClose={onClose} />;
}
