import { useMemo } from 'react';
import { buildFromSpec, buildModule, findBack, findBoard, type DesignOption, type SpecBuild } from '../engine';
import { useCatalog, useStore } from '../store';
import { FrontView } from './FrontView';
import { IsoPreview } from './IsoPreview';

/** Muebles en una sola pared (cocina lineal, clóset, mueble suelto): se ven mejor de frente,
 *  con alacenas y nevera en su sitio; así se distinguen puertas, cajones y entrepaños */
function Preview({ build, height }: { build: SpecBuild; height: number }) {
  const catalog = useCatalog();
  const mods = build.modules;
  const flat = mods.length > 0 && mods.length <= 20 && mods.every((m) => m.position.rotY === 0 && !m.corner);
  const views = useMemo(() => (flat ? mods.map((m) => {
    const board = findBoard(catalog, m.boardId);
    const front = findBoard(catalog, m.frontBoardId ?? m.boardId);
    return { m, parts: m.kind === 'electro' ? [] : buildModule(m, board, findBack(catalog, m.backId), catalog.settings).parts, color: board.color, frontColor: front.color };
  }) : []), [flat, mods, catalog]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!flat) return <IsoPreview modules={build.modules} boards={catalog.boards} room={build.room} countertop={build.countertop} height={height} />;
  const x0 = Math.min(...mods.map((m) => m.position.x));
  const W = Math.max(...mods.map((m) => m.position.x + m.width)) - x0;
  const H = Math.max(...mods.map((m) => m.position.y + m.height));
  return (
    <div style={{ position: 'relative', width: '100%', height, display: 'flex', justifyContent: 'center' }}>
      <div style={{ position: 'relative', height, width: `min(100%, ${Math.round((W / H) * height)}px)`, aspectRatio: `${W} / ${H}` }}>
        {views.map((v) => (
          <div key={v.m.id} style={{ position: 'absolute', left: `${((v.m.position.x - x0) / W) * 100}%`, bottom: `${(v.m.position.y / H) * 100}%`, width: `${(v.m.width / W) * 100}%`, height: `${(v.m.height / H) * 100}%` }}>
            {v.m.kind === 'electro'
              ? <div style={{ width: '100%', height: '100%', background: '#9aa1a6', borderRadius: 3, opacity: 0.55 }} title={v.m.name} />
              : <FrontView module={v.m} parts={v.parts} color={v.color} frontColor={v.frontColor} dims={false} height={Math.max(8, height * (v.m.height / H))} />}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Muestra de 2 a 4 opciones de diseño; el carpintero elige una y la crea */
export function DesignPicker({ options, chosen, onChoose, onApply, notice, applyLabel = 'Crear este diseño' }: {
  options: DesignOption[]; chosen: number; onChoose: (i: number) => void; onApply: (b: SpecBuild) => void; notice?: string; applyLabel?: string;
}) {
  const boards = useStore((s) => s.boards);
  const backs = useStore((s) => s.backs);
  const builds = useMemo(() => options.map((o) => buildFromSpec(o.spec, boards, backs)), [options, boards, backs]);
  const cur = builds[chosen];
  const opt = options[chosen];
  if (!cur || !opt) return null;
  const count = cur.modules.filter((m) => m.kind !== 'electro').length;
  return (
    <div className="stack">
      <div className="design-opts">
        {options.map((o, i) => (
          <button key={i} className={`design-opt ${i === chosen ? 'on' : ''}`} onClick={() => onChoose(i)}>
            <Preview build={builds[i]} height={110} />
            <b className="small">{i + 1}. {o.titulo}</b>
            <span className="small muted">{o.detalle}</span>
          </button>
        ))}
      </div>
      <div className="card" style={{ boxShadow: 'none', background: 'var(--surface-2)', padding: 8, minHeight: 240, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Preview build={cur} height={230} />
      </div>
      <div className="row"><b className="grow">{opt.titulo}</b><span className="badge">{count} mueble{count === 1 ? '' : 's'}</span></div>
      <div className="small">{opt.spec.resumen}</div>
      {notice && <div className="alert aviso small">{notice}</div>}
      {opt.spec.supuestos?.length > 0 && (
        <div className="small"><b>Supuse esto (revísalo):</b><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{opt.spec.supuestos.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
      )}
      {cur.warnings.map((w, i) => <div key={i} className="alert aviso">⚠️ {w}</div>)}
      <button className="btn primary block" disabled={!cur.modules.length} onClick={() => onApply(cur)}>{applyLabel}</button>
      <p className="small muted" style={{ margin: 0 }}>Después puedes ajustar cada mueble, cambiar colores y ver el despiece.</p>
    </div>
  );
}
