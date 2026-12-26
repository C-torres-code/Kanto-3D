import { useMemo, useState } from 'react';
import { SAME_BOARD_BACK, buildModule, innerDrawerSpacer, col, findBack, BUILTIN_FRAME, findBoard, frontTopGap, hasFrontRail, railDoorDrop, sec, type CabinetModule, type Column, type EdgeType, type ColumnAppliance, type ModuleExtras, type ModuleKind, type Section, type SectionKind } from '../engine';
import { useCatalog, useStore } from '../store';
import { NumField } from './fields';
import { FrontView } from './FrontView';

const KINDS: { v: ModuleKind; l: string }[] = [
  { v: 'bajo', l: 'Bajo (cocina/baño)' },
  { v: 'alto', l: 'Aéreo / alacena' },
  { v: 'torre', l: 'Torre' },
  { v: 'closet', l: 'Clóset' },
  { v: 'libre', l: 'Libre (TV, biblioteca…)' },
  { v: 'electro', l: 'Electrodoméstico (no se corta)' },
];
const SEC_KINDS: { v: SectionKind; l: string }[] = [
  { v: 'puertas', l: 'Puertas' },
  { v: 'cajones', l: 'Cajones' },
  { v: 'estantes', l: 'Estantes abiertos' },
  { v: 'abierto', l: 'Espacio abierto' },
  { v: 'hueco', l: 'Hueco (horno, nevera)' },
  { v: 'ciego', l: 'Tapa fija (esquina ciega)' },
];

export function ModuleEditor({ projectId, module: m }: { projectId: string; module: CabinetModule }) {
  const update = useStore((s) => s.updateModule);
  const catalog = useCatalog();
  const set = (patch: Partial<CabinetModule>) => update(projectId, m.id, patch);
  const board = findBoard(catalog, m.boardId);
  const front = findBoard(catalog, m.frontBoardId ?? m.boardId);
  const back = findBack(catalog, m.backId);
  const parts = useMemo(() => buildModule(m, board, back, catalog.settings).parts, [m, board, back, catalog.settings]);

  const brands = Array.from(new Set(catalog.boards.map((b) => b.brand)));
  const boardOptions = brands.map((br) => (
    <optgroup key={br} label={br}>
      {catalog.boards.filter((b) => b.brand === br).map((b) => <option key={b.id} value={b.id}>{b.name}{b.rh ? ' 💧' : ''}</option>)}
    </optgroup>
  ));

  const setCols = (columns: Column[]) => set({ columns });
  const ex = m.extras ?? {};
  const setEx = (patch: Partial<ModuleExtras>) => set({ extras: { ...ex, ...patch } });
  const check = (label: string, key: keyof ModuleExtras) => (
    <label className="check"><input type="checkbox" checked={!!ex[key]} onChange={(e) => setEx({ [key]: e.target.checked } as Partial<ModuleExtras>)} /> {label}</label>
  );
  const setCol = (i: number, c: Column) => setCols(m.columns.map((x, k) => (k === i ? c : x)));
  const [colSel, setColSel] = useState(0);
  const ci = Math.min(colSel, m.columns.length - 1);
  const kitchenBase = m.kind === 'bajo' && !m.corner && !!ex.countertop;
  const isOven = (s: Section) => s.kind === 'hueco' && /horno/i.test(s.label ?? '');
  /** lavaplatos, estufa u horno en una columna (el lavaplatos no va con los otros dos) */
  const toggleAppliance = (i: number, a: ColumnAppliance, on: boolean) => {
    const c = m.columns[i];
    let list = (c.appliances ?? []).filter((x) => x !== a);
    if (on) list = a === 'lavaplatos' ? ['lavaplatos'] : [...list.filter((x) => x !== 'lavaplatos'), a];
    let sections = c.sections;
    const hadOven = sections.some(isOven);
    if (list.includes('horno') && !hadOven) sections = [sec('cajones', 1, 'auto'), { ...sec('hueco', 1, 590), label: 'Horno' }];
    if (!list.includes('horno') && hadOven) sections = [sec('puertas', 1)];
    const width = list.includes('horno') && typeof c.width === 'number' && c.width < 560 ? 564 : c.width;
    // si se escoge por columna, se quitan el lavaplatos y la estufa de todo el mueble para que no queden dos
    const columns = m.columns.map((x, k) => (k === i ? { ...c, appliances: list.length ? list : undefined, sections, width } : x));
    set({ columns, extras: { ...ex, sink: a === 'lavaplatos' ? false : ex.sink, cooktop: a === 'estufa' ? false : ex.cooktop } });
  };
  const setSec = (i: number, j: number, s: Section) => setCol(i, { ...m.columns[i], sections: m.columns[i].sections.map((x, k) => (k === j ? s : x)) });

  return (
    <div className="card pad stack" style={{ boxShadow: 'none', marginTop: 6 }}>
      <div className="row">
        <h3 className="grow">Editar mueble</h3>
      </div>
      <label className="field"><span>Nombre</span><input className="input" value={m.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <label className="field">
        <span>Tipo</span>
        <select className="input" value={m.kind} onChange={(e) => set({ kind: e.target.value as ModuleKind })}>
          {KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}
        </select>
      </label>
      <div className="grid3">
        <NumField label="Ancho" value={m.width} min={150} max={4000} onChange={(v) => set({ width: v as number })} />
        <NumField label="Alto" value={m.height - Math.max(0, m.plinth)} min={150} max={3000} onChange={(v) => set({ height: (v as number) + Math.max(0, m.plinth) })} />
        <NumField label="Fondo" value={m.depth} min={100} max={1200} onChange={(v) => set({ depth: v as number })} />
      </div>
      {(m.kind === 'bajo' || m.kind === 'alto') && (
        <div className="grid2">
          <label className="field"><span>Forma</span>
            <select className="input" value={m.corner ? m.corner.side : 'recto'} onChange={(e) => {
              const v = e.target.value;
              set({ corner: v === 'recto' ? undefined : { side: v as 'left' | 'right', length: m.corner?.length ?? m.width } });
            }}>
              <option value="recto">Recto</option>
              <option value="right">Esquinero en L (dobla a la derecha)</option>
              <option value="left">Esquinero en L (dobla a la izquierda)</option>
            </select>
          </label>
          {m.corner && (
            <label className="field"><span>Las puertas abren hacia</span>
              <select className="input" value={m.cornerOpen ?? 'largo'} onChange={(e) => set({ cornerOpen: e.target.value as CabinetModule['cornerOpen'] })}>
                <option value="largo">El lado largo</option>
                <option value="punta">El lado de la punta</option>
              </select>
            </label>
          )}
          {m.corner && (
            <NumField label="Largo en la otra pared" suffix="desde la pared" value={m.corner.length} min={m.depth + 200} max={2000} onChange={(v) => set({ corner: { ...m.corner!, length: v as number } })} />
          )}
        </div>
      )}
      {m.corner && m.back !== 'sin' && (
        <div className="row wrap small" style={{ gap: 14 }}>
          <span className="muted">Sin pared detrás (lámina del mismo tablero):</span>
          <label className="check"><input type="checkbox" checked={!!m.cornerBackBoard?.long} onChange={(e) => set({ cornerBackBoard: { ...m.cornerBackBoard, long: e.target.checked || undefined } })} /> Tramo largo</label>
          <label className="check"><input type="checkbox" checked={!!m.cornerBackBoard?.short} onChange={(e) => set({ cornerBackBoard: { ...m.cornerBackBoard, short: e.target.checked || undefined } })} /> Tramo corto</label>
        </div>
      )}
      {m.corner && m.kind === 'alto' && (m.columns[0]?.sections[0]?.kind === 'abierto' || m.columns[0]?.sections[0]?.kind === 'estantes') && (
        <label className="field" title="Cómo se corta el frente del piso, el techo y los entrepaños en L, de un lateral al otro">
          <span>Frente de las piezas en L</span>
          <select className="input" value={m.cornerFront ?? 'recto'} onChange={(e) => set({ cornerFront: e.target.value === 'recto' ? undefined : e.target.value as CabinetModule['cornerFront'] })}>
            <option value="recto">En L (recto)</option>
            <option value="diagonal">En diagonal (de un lateral al otro)</option>
            <option value="curva">Curvo (óvalo o círculo)</option>
          </select>
        </label>
      )}
      <div className="grid3">
        <NumField label="Altura de la base" value={m.plinth} min={0} max={200} onChange={(v) => { const p = Math.max(0, v as number); set({ plinth: p, height: m.height + (p - Math.max(0, m.plinth)) }); }} />
        <NumField label="Posición X" value={m.position.x} min={-10000} max={20000} onChange={(v) => set({ position: { ...m.position, x: v as number } })} />
        <NumField label="Altura del piso" value={m.position.y} min={0} max={3000} onChange={(v) => set({ position: { ...m.position, y: v as number } })} />
        <NumField label="Posición Z" value={m.position.z} min={-10000} max={20000} onChange={(v) => set({ position: { ...m.position, z: v as number } })} />
        <label className="field" title="Alto del mueble + altura de la base. Solo informativo"><span>Alto Total</span>
          <input className="input mono" value={m.height} readOnly tabIndex={-1} style={{ background: 'var(--surface-2, #f1efeb)', cursor: 'default' }} />
        </label>
      </div>
      {m.plinth > 0 && (m.kind === 'bajo' || m.kind === 'torre' || m.kind === 'closet') && (
        <div className="grid2">
          <label className="field"><span>Va sobre</span>
            <select className="input" value={m.support ?? 'patas'} onChange={(e) => set({ support: e.target.value as CabinetModule['support'] })}>
              <option value="patas">Patas niveladoras</option>
              <option value="losa">Losa de cemento</option>
            </select>
          </label>
          <label className="check" style={{ alignSelf: 'end', paddingBottom: 10 }}><input type="checkbox" checked={m.plinthBoard !== false} onChange={(e) => set({ plinthBoard: e.target.checked })} /> Con zócalo al frente</label>
        </div>
      )}
      <div className="grid2">
        <label className="field"><span>Giro</span>
          <select className="input" value={m.position.rotY} onChange={(e) => set({ position: { ...m.position, rotY: Number(e.target.value) } })}>
            <option value={0}>Pared del fondo</option><option value={-90}>Pared derecha</option><option value={90}>Pared izquierda</option><option value={180}>De espaldas</option>
          </select>
        </label>
        <label className="field"><span>Tiradores</span>
          <select className="input" value={m.handle ?? 'barra'} onChange={(e) => set({ handle: e.target.value as CabinetModule['handle'] })}>
            <option value="barra">Con tirador</option><option value="sin">Sin tirador (push)</option>
          </select>
        </label>
      </div>
      {m.kind === 'electro' ? (
        <label className="field"><span>Electrodoméstico</span>
          <select className="input" value={ex.appliance ?? 'nevera'} onChange={(e) => setEx({ appliance: e.target.value as ModuleExtras['appliance'] })}>
            <option value="nevera">Nevera</option><option value="lavadora">Lavadora</option><option value="horno">Horno</option>
          </select>
        </label>
      ) : (
        <div className="row wrap" style={{ gap: 12 }}>
          {m.kind !== 'alto' && check('Mesón', 'countertop')}
          {m.kind !== 'alto' && ex.countertop && (m.columns.length <= 1 || !kitchenBase) && !m.columns[0]?.appliances?.length && check('Lavaplatos', 'sink')}
          {m.kind !== 'alto' && ex.countertop && (m.columns.length <= 1 || !kitchenBase) && !m.columns[0]?.appliances?.length && check('Estufa', 'cooktop')}
          {kitchenBase && m.columns.length === 1 && (
            <label className="check"><input type="checkbox" checked={m.columns[0].sections.some(isOven)} onChange={(e) => toggleAppliance(0, 'horno', e.target.checked)} /> Horno empotrado</label>
          )}
          {m.kind === 'alto' && check('Campana debajo', 'hood')}
          {check('Luz LED debajo', 'led')}
        </div>
      )}
      {ex.countertop && m.kind !== 'alto' && (
        <NumField label="Vuelo del mesón (barra)" suffix="mm" value={ex.overhang ?? 0} min={0} max={500} onChange={(v) => setEx({ overhang: v as number })} />
      )}
      {m.kind !== 'electro' && (
        <details className="card pad" style={{ boxShadow: 'none' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Más opciones del mueble</summary>
          <div className="stack" style={{ marginTop: 10 }}>
            <div className="grid2">
              <label className="field"><span>Fondo trasero (3 mm)</span>
                <select className="input" value={m.back === 'sin' ? 'sin' : m.backGroove && m.kind !== 'bajo' ? 'ranura' : 'completo'}
                  onChange={(e) => set(e.target.value === 'ranura' ? { back: 'completo', backGroove: true } : { back: e.target.value as CabinetModule['back'], backGroove: undefined, cleat: undefined })}>
                  <option value="completo">Lámina clavada atrás</option>
                  {m.kind !== 'bajo' && !m.corner && <option value="ranura">Lámina en ranura (ranura de fondo)</option>}
                  <option value="sin">Sin fondo</option>
                </select>
              </label>
              <label className="field"><span>Travesaños traseros</span>
                <select className="input" value={m.backRails ?? 'ninguno'} onChange={(e) => set({ backRails: e.target.value as CabinetModule['backRails'] })}>
                  <option value="ninguno">Ninguno</option><option value="arriba">Arriba</option><option value="abajo">Abajo</option><option value="ambos">Arriba y abajo</option>
                </select>
              </label>
              <NumField label="Luz arriba de los frentes" suffix={hasFrontRail(m) ? `auto: ${frontTopGap({ ...m, topGap: undefined }, catalog.settings, board.thickness)} con travesaño` : 'auto: 0'} value={m.topGap ?? 'auto'} allowAuto min={0} max={200} onChange={(v) => set({ topGap: v === 'auto' ? undefined : (v as number) })} />
              <NumField label="Puertas corredizas" suffix="hojas, 0 = no" value={m.sliding ?? 0} min={0} max={6} onChange={(v) => set({ sliding: (v as number) || undefined })} />
              <NumField label="Relleno izquierdo" suffix="mm" value={ex.fillerLeft ?? 0} min={0} max={200} onChange={(v) => setEx({ fillerLeft: (v as number) || undefined })} />
              <NumField label="Relleno derecho" suffix="mm" value={ex.fillerRight ?? 0} min={0} max={200} onChange={(v) => setEx({ fillerRight: (v as number) || undefined })} />
            </div>
            {m.kind === 'bajo' && !m.corner && (
              <label className="check">
                <input type="checkbox" checked={m.topRails !== false} onChange={(e) => set({ topRails: e.target.checked ? undefined : false })} />
                Travesaños de arriba (amarran la caja debajo del mesón)
              </label>
            )}
            {m.backGroove && m.back !== 'sin' && m.kind !== 'bajo' && !m.corner && (
              <label className="check">
                <input type="checkbox" checked={!!m.cleat} onChange={(e) => set({ cleat: e.target.checked || undefined })} />
                Colgador de chaflán 45° (travesaño trasero de ~200 mm cortado por la mitad: una mitad va en el mueble y la otra en la pared, y el mueble se cuelga en ella)
              </label>
            )}
            {(m.kind === 'bajo' || ex.countertop) && (
              <>
                <label className="check">
                  <input type="checkbox" checked={hasFrontRail(m) && !m.frontRailFull} onChange={(e) => set({ frontRail: e.target.checked, frontRailFull: undefined })} />
                  Travesaño delantero arriba (puertas y cajones empiezan {railDoorDrop(m, catalog.settings)} mm más abajo del borde de arriba del travesaño)
                </label>
                {!m.corner && m.columns.length > 1 && (
                  <label className="check">
                    <input type="checkbox" checked={!!m.frontRailFull} onChange={(e) => set(e.target.checked ? { frontRail: true, frontRailFull: true } : { frontRail: false, frontRailFull: undefined })} />
                    Travesaño delantero arriba completo, de lateral a lateral (los divisores llevan un destaje por donde pasa)
                  </label>
                )}
                {hasFrontRail(m) && (
                  <div className="grid3">
                    <NumField label="Alto del travesaño" suffix={`auto: ${catalog.settings.counterTopGap ?? 50}`} value={m.frontRailHeight ?? 'auto'} allowAuto min={40} max={200}
                      onChange={(v) => set({ frontRailHeight: v === 'auto' ? undefined : (v as number) })} />
                    <NumField label="La puerta empieza" suffix={`mm bajo el borde de arriba del travesaño · auto: ${catalog.settings.counterTopGap ?? 50}`} value={m.railDoorDrop ?? 'auto'} allowAuto min={0} max={200}
                      onChange={(v) => set({ railDoorDrop: v === 'auto' ? undefined : (v as number) })} />
                  </div>
                )}
              </>
            )}
            {(m.kind === 'bajo' || ex.countertop) && !hasFrontRail(m) && m.topGap === undefined && <p className="small muted" style={{ margin: 0 }}>Sin travesaño: las puertas y los cajones llegan hasta el borde superior.</p>}
            {!m.corner && !(m.sliding ?? 0) && m.columns.some((c) => c.sections.some((x) => x.kind === 'puertas' && (x.count || 1) === 1 && x.opening !== 'arriba')) && (
              <label className="field"><span>Bisagras de las puertas sencillas</span>
                <select className="input" value={m.hingeSide ?? 'auto'} onChange={(e) => set({ hingeSide: e.target.value === 'auto' ? undefined : e.target.value as CabinetModule['hingeSide'] })}>
                  <option value="auto">Automático</option>
                  <option value="left">A la izquierda</option>
                  <option value="right">A la derecha</option>
                </select>
              </label>
            )}
            {(m.sliding ?? 0) > 0 && (
              <label className="field"><span>Rieles de las corredizas</span>
                <select className="input" value={m.slidingMount ?? 'externa'} onChange={(e) => set({ slidingMount: e.target.value as CabinetModule['slidingMount'] })}>
                  <option value="externa">Por fuera (las hojas tapan todo el frente)</option>
                  <option value="interna">Por dentro (entre los laterales, como clóset empotrado)</option>
                </select>
              </label>
            )}
            {(m.sliding ?? 0) >= 3 && (m.sliding ?? 0) % 2 === 1 && (
              <label className="field"><span>La hoja del centro corre hacia</span>
                <select className="input" value={m.slidingCenter ?? 'derecha'} onChange={(e) => set({ slidingCenter: e.target.value as CabinetModule['slidingCenter'] })}>
                  <option value="derecha">La derecha</option>
                  <option value="izquierda">La izquierda</option>
                </select>
              </label>
            )}
            {m.columns.some((c) => c.sections.some((x) => (x.innerDrawers ?? 0) > 0)) && (
              <NumField label="Regleta de ajuste de cajones internos" suffix="mm por lado (0 = sin regleta)" value={innerDrawerSpacer(m)} min={0} max={120}
                onChange={(v) => set({ drawerSpacer: v as number })} />
            )}
            {m.columns.some((c) => c.sections.some((x) => (x.innerDrawers ?? 0) > 0)) && <p className="small muted" style={{ margin: 0 }}>Suplemento lateral que separa los cajones del costado para que abran sin chocar: 50 a 70 mm con corredizas, 40 a 50 mm con puertas de bisagra.</p>}
            {(m.sliding ?? 0) > 0 && <p className="small muted" style={{ margin: 0 }}>Con corredizas, las partes "Puertas" de las columnas quedan sin puerta propia (las tapan las hojas corredizas). Los cajones van como cajones internos.</p>}
          </div>
        </details>
      )}
      {m.kind === 'closet' && !m.corner && <BuiltInOptions m={m} set={set} />}

      <label className="field">
        <span>Color del cuerpo</span>
        <div className="row"><span className="swatch" style={{ background: board.color }} />
          <select className="input" value={m.boardId} onChange={(e) => set({ boardId: e.target.value })}>{boardOptions}</select>
        </div>
      </label>
      <label className="field">
        <span>Color de puertas y frentes</span>
        <div className="row"><span className="swatch" style={{ background: front.color }} />
          <select className="input" value={m.frontBoardId ?? ''} onChange={(e) => set({ frontBoardId: e.target.value || undefined })}>
            <option value="">Igual que el cuerpo</option>
            {boardOptions}
          </select>
        </div>
      </label>
      <label className="field" title="Flexible: 1 mm. Rígido: 3 mm. Puede ir uno en las puertas y frentes de cajón y otro en el resto del mueble">
        <span>Cubrecanto</span>
        <select className="input" value={m.edgeBand?.split ? 'separado' : m.edgeBand?.all ?? 'flexible'} onChange={(e) => {
          const v = e.target.value;
          set({ edgeBand: v === 'separado' ? { split: true, doors: m.edgeBand?.doors ?? 'rigido', rest: m.edgeBand?.rest ?? 'flexible' } : v === 'flexible' ? undefined : { all: v as EdgeType } });
        }}>
          <option value="flexible">Flexible 1 mm (todo el mueble)</option>
          <option value="rigido">Rígido 3 mm (todo el mueble)</option>
          <option value="separado">Uno para las puertas y otro para el resto</option>
        </select>
      </label>
      {m.edgeBand?.split && (
        <div className="grid3">
          <label className="field"><span>Cubrecanto para las puertas (y frentes de cajón)</span>
            <select className="input" value={m.edgeBand.doors ?? 'flexible'} onChange={(e) => set({ edgeBand: { ...m.edgeBand, doors: e.target.value as EdgeType } })}>
              <option value="flexible">Flexible 1 mm</option><option value="rigido">Rígido 3 mm</option>
            </select>
          </label>
          <label className="field"><span>Cubrecanto para el resto del mueble</span>
            <select className="input" value={m.edgeBand.rest ?? 'flexible'} onChange={(e) => set({ edgeBand: { ...m.edgeBand, rest: e.target.value as EdgeType } })}>
              <option value="flexible">Flexible 1 mm</option><option value="rigido">Rígido 3 mm</option>
            </select>
          </label>
        </div>
      )}
      <label className="field">
        <span>Fondo (trasero)</span>
        <select className="input" value={m.backId} onChange={(e) => set({ backId: e.target.value })}>
          {catalog.backs.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          <option value={SAME_BOARD_BACK}>Misma melamina del cuerpo ({findBoard(catalog, m.boardId).thickness} mm)</option>
        </select>
      </label>

      {m.kind !== 'electro' && (<>
      <h3 style={{ marginTop: 6 }}>Columnas</h3>
      <div className="colpills" role="tablist" aria-label="Columnas del mueble">
        {m.columns.map((c, i) => (
          <button key={c.id} role="tab" aria-selected={i === ci} className={`colpill ${i === ci ? 'on' : ''}`} onClick={() => setColSel(i)} title={`Columna ${i + 1}`}>{i + 1}</button>
        ))}
        <button className="colpill add" onClick={() => { setCols([...m.columns, col([sec('puertas', 1)])]); setColSel(m.columns.length); }}>＋ Columna</button>
      </div>
      <p className="muted small" style={{ margin: 0 }}>De izquierda a derecha. Las partes de cada columna van de abajo hacia arriba. Deja el ancho o alto vacío para repartir automático.</p>

      {m.columns.map((c, i) => i !== ci ? null : (
        <div className="colbox" key={c.id}>
          <div className="row">
            <b className="grow">Columna {i + 1}</b>
            <span className="muted small">Ancho</span>
            <div style={{ width: 90 }}><NumField value={c.width} allowAuto min={100} max={4000} onChange={(v) => setCol(i, { ...c, width: v })} /></div>
            <button className="iconbtn" title="Quitar columna" disabled={m.columns.length === 1} onClick={() => { setCols(m.columns.filter((_, k) => k !== i)); setColSel(Math.max(0, i - 1)); }}>✕</button>
          </div>
          {kitchenBase && m.columns.length > 1 && (
            <div className="row wrap small" style={{ gap: 12 }}>
              <span className="muted">En esta columna va:</span>
              {(['lavaplatos', 'estufa', 'horno'] as const).map((a) => (
                <label key={a} className="check"><input type="checkbox" checked={a === 'horno' ? c.sections.some(isOven) : !!c.appliances?.includes(a)} onChange={(e) => toggleAppliance(i, a, e.target.checked)} /> {a === 'lavaplatos' ? 'Lavaplatos' : a === 'estufa' ? 'Estufa' : 'Horno'}</label>
              ))}
            </div>
          )}
          <div className="secrow muted small" style={{ fontWeight: 700 }}><span>Parte</span><span>Cant.</span><span>Alto</span><span /></div>
          {c.sections.map((s, j) => (
            <div key={s.id} className="secrow">
              <select className="input" value={s.kind} onChange={(e) => setSec(i, j, { ...s, kind: e.target.value as SectionKind, count: e.target.value === 'cajones' ? 2 : 1 })}>
                {SEC_KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}
              </select>
              {s.kind === 'abierto' || s.kind === 'hueco' ? <span /> : (
                <NumField value={s.count} min={s.kind === 'estantes' ? 0 : 1} max={s.kind === 'puertas' ? 2 : 12} onChange={(v) => setSec(i, j, { ...s, count: v as number })} />
              )}
              <NumField value={s.height} allowAuto min={80} max={3000} onChange={(v) => setSec(i, j, { ...s, height: v })} />
              <button className="iconbtn" title="Quitar" onClick={() => setCol(i, { ...c, sections: c.sections.filter((_, k) => k !== j) })}>✕</button>
              {(s.kind === 'puertas' || s.kind === 'abierto' || s.kind === 'cajones' || s.kind === 'estantes') && (
                <div className="row wrap small muted" style={{ gridColumn: '1 / -1', gap: 10 }}>
                  {s.kind === 'puertas' && (
                    <label className="row" style={{ gap: 6 }}>Abre:
                      <select className="input" style={{ width: 'auto', padding: '5px 8px' }} value={s.opening ?? 'lateral'} onChange={(e) => setSec(i, j, { ...s, opening: e.target.value as Section['opening'] })}>
                        <option value="lateral">A los lados (bisagras)</option><option value="arriba">Hacia arriba (pistón)</option>
                      </select>
                    </label>
                  )}
                  {s.kind === 'puertas' && (
                    <label className="row" style={{ gap: 6 }}>Estantes adentro:
                      <div style={{ width: 56 }}><NumField value={s.shelves ?? 0} min={0} max={10} onChange={(v) => setSec(i, j, { ...s, shelves: v as number })} /></div>
                    </label>
                  )}
                  {s.kind === 'puertas' && (
                    <label className="row" style={{ gap: 6 }}>Cajones internos:
                      <div style={{ width: 56 }}><NumField value={s.innerDrawers ?? 0} min={0} max={6} onChange={(v) => setSec(i, j, { ...s, innerDrawers: v as number })} /></div>
                    </label>
                  )}
                  {(s.kind === 'abierto' || s.kind === 'estantes') && m.back !== 'sin' && !m.corner && (
                    <label className="check"><input type="checkbox" checked={!!s.noBack} onChange={(e) => setSec(i, j, { ...s, noBack: e.target.checked || undefined })} /> Sin fondo (se ve de lado a lado)</label>
                  )}
                  {s.kind !== 'cajones' && s.kind !== 'estantes' && (
                    <label className="row" style={{ gap: 6 }}>Tubos de colgar:
                      <div style={{ width: 56 }}><NumField value={s.rails ?? 0} min={0} max={2} onChange={(v) => setSec(i, j, { ...s, rails: v as number })} /></div>
                    </label>
                  )}
                  {s.kind === 'puertas' && <label className="check"><input type="checkbox" checked={!!s.glass} onChange={(e) => setSec(i, j, { ...s, glass: e.target.checked })} /> Vidrio</label>}
                  {s.kind === 'cajones' && <label className="check"><input type="checkbox" checked={!!s.inner} onChange={(e) => setSec(i, j, { ...s, inner: e.target.checked, innerAt: undefined })} /> Bandeja interna (cajón dentro del cajón){s.count > 1 ? ' en todos' : ''}</label>}
                  {s.kind === 'cajones' && s.count > 1 && (
                    <div className="row wrap small" style={{ gap: 6 }}>
                      <span className="muted">O solo en:</span>
                      {Array.from({ length: s.count }, (_, k) => {
                        const on = !!s.inner && (!s.innerAt || s.innerAt.includes(k));
                        return (
                          <label key={k} className="check">
                            <input type="checkbox" checked={on} onChange={(e) => {
                              const cur = s.inner ? (s.innerAt ?? Array.from({ length: s.count }, (_, x) => x)) : [];
                              const next = (e.target.checked ? [...cur, k] : cur.filter((x) => x !== k)).filter((x) => x < s.count).sort((a, b) => a - b);
                              setSec(i, j, { ...s, inner: next.length > 0, innerAt: next.length === s.count || next.length === 0 ? undefined : next });
                            }} /> Cajón {k + 1}{k === 0 ? ' (abajo)' : k === s.count - 1 ? ' (arriba)' : ''}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setCol(i, { ...c, sections: [...c.sections, sec('estantes', 1)] })}>＋ Agregar parte arriba</button>
        </div>
      ))}

      <h3 style={{ marginTop: 6 }}>Frente con medidas</h3>
      <div style={{ color: 'var(--text)' }}>
        <FrontView module={m} parts={parts} color={board.color} frontColor={front.color} height={260} />
      </div>
      </>)}
    </div>
  );
}

/** Opciones del clóset empotrado: paredes, marcos, apoyo de entrepaños y cajones en la pared, y el maletero */
function BuiltInOptions({ m, set }: { m: CabinetModule; set: (patch: Partial<CabinetModule>) => void }) {
  const bi = m.builtIn ?? {};
  const tr = m.trunk;
  const setTr = (patch: Partial<NonNullable<CabinetModule['trunk']>>) => set({ trunk: { ...tr!, ...patch } });
  const wall = bi.left || bi.right;
  const doorType = tr?.open ? 'ninguna' : tr?.doorType ?? 'batiente';
  return (
    <details className="card pad" style={{ boxShadow: 'none' }} open={!!(wall || tr)}>
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Opciones del Empotrado</summary>
      <div className="stack" style={{ marginTop: 10, gap: 10 }}>
        <span className="small muted">Pared a los lados: en vez del lateral va un marco angosto al frente para las bisagras y la pared hace de costado.</span>
        <div className="row wrap" style={{ gap: 12 }}>
          <label className="check"><input type="checkbox" checked={!!bi.left} onChange={(e) => set({ builtIn: { ...bi, left: e.target.checked || undefined } })} /> Pared a la izquierda</label>
          <label className="check"><input type="checkbox" checked={!!bi.right} onChange={(e) => set({ builtIn: { ...bi, right: e.target.checked || undefined } })} /> Pared a la derecha</label>
        </div>
        {wall && (
          <div className="grid2">
            <NumField label="Fondo del marco" suffix={`mm · auto: ${BUILTIN_FRAME}`} value={bi.frame ?? 'auto'} allowAuto min={40} max={300} onChange={(v) => set({ builtIn: { ...bi, frame: v === 'auto' ? undefined : (v as number) } })} />
            <label className="field" title="Cuando la columna de la pared tiene entrepaños o cajones">
              <span>Entrepaños y cajones contra la pared</span>
              <select className="input" value={bi.support ?? 'lateral'} onChange={(e) => set({ builtIn: { ...bi, support: e.target.value === 'lateral' ? undefined : 'listones' } })}>
                <option value="lateral">Lateral completo</option>
                <option value="listones">Listones de carga y tabla para rieles en la pared</option>
              </select>
            </label>
          </div>
        )}
        {(m.sliding ?? 0) > 0 && (<>
          <NumField label="Retiro de lo de adentro" suffix="mm desde el frente (divisores, entrepaños, tubos, cajones internos)" value={bi.setback ?? 0} min={0} max={Math.max(0, m.depth - 250)}
            onChange={(v) => set({ builtIn: { ...bi, setback: (v as number) > 0 ? (v as number) : undefined } })} />
          {(bi.setback ?? 0) > 0 && <p className="small muted" style={{ margin: 0 }}>Las hojas corredizas, el piso, el techo, los laterales y el frente del maletero quedan en la línea del frente; todo lo de adentro va retirado.</p>}
          <label className="check" title="Se quita el piso del mueble; al frente va un travesaño del ancho del marco y ahí se ponen los rieles de abajo">
            <input type="checkbox" checked={!!bi.floorRail} onChange={(e) => set({ builtIn: { ...bi, floorRail: e.target.checked || undefined } })} /> Sin piso: solo un travesaño al frente para los rieles
          </label>
        </>)}
        {wall && bi.support === 'listones' && <p className="small muted" style={{ margin: 0 }}>Cada entrepaño llega a la pared y se apoya en un listón de carga atornillado al muro. Donde van cajones, una tabla del alto de los cajones va atornillada a la pared y ahí se instalan los rieles. Listones y tabla salen del mismo material del mueble.</p>}
        <label className="field" title="Corrido: los laterales suben hasta arriba. Partido: el techo del cuerpo es el piso del maletero de lado a lado y encima siguen los marcos. Aparte: caja independiente (techos altos). Solo frente: travesaño al frente arriba, marcos a los lados y travesaños del medio, sin puertas">
          <span>Maletero arriba</span>
          <select className="input" value={tr ? tr.mode ?? 'corrido' : 'no'} onChange={(e) => {
            const v = e.target.value;
            // el de solo frente empieza abierto (sin puertas), como el de la foto de referencia
            set({ trunk: v === 'no' ? undefined : { height: tr?.height ?? 450, ...tr, mode: v as NonNullable<CabinetModule['trunk']>['mode'], ...(v === 'frente' && tr?.mode !== 'frente' ? { open: true } : {}) } });
          }}>
            <option value="no">Sin maletero</option>
            <option value="corrido">Corrido (los laterales suben)</option>
            <option value="partido">Partido (el piso va de lado a lado y encima siguen los marcos)</option>
            <option value="aparte">Aparte (caja independiente encima)</option>
            <option value="caja">Caja completa (piso, techo y laterales de frente a fondo)</option>
            <option value="frente">Solo frente en travesaño (abierto)</option>
          </select>
        </label>
        {tr && (<>
          <div className="grid2">
            <NumField label="Alto del maletero" suffix="mm" value={tr.height} min={150} max={1000} onChange={(v) => setTr({ height: v as number })} />
            {tr.mode === 'frente'
              ? <NumField label="Travesaños del medio" suffix={`auto: ${Math.max(0, m.columns.length - 1)} · repartidos a la misma distancia`} value={tr.posts ?? 'auto'} allowAuto min={0} max={10}
                  onChange={(v) => setTr({ posts: v === 'auto' ? undefined : (v as number) })} />
              : <NumField label="Divisiones del maletero" suffix={`auto: ${m.columns.length || 1} (como abajo)`} value={tr.divisions ?? 'auto'} allowAuto min={1} max={10}
                  onChange={(v) => setTr({ divisions: v === 'auto' ? undefined : (v as number), doors: undefined, dividers: undefined })} />}
          </div>
          <label className="field">
            <span>Puertas del maletero</span>
            <select className="input" value={doorType} onChange={(e) => {
              const v = e.target.value;
              setTr(v === 'ninguna' ? { open: true } : { open: undefined, doorType: v === 'batiente' ? undefined : (v as 'corrediza' | 'abatible'), doors: undefined });
            }}>
              <option value="batiente">Normales (con bisagras)</option>
              <option value="corrediza">Corredizas</option>
              <option value="abatible">Abatibles hacia arriba (con pistón)</option>
              <option value="ninguna">Sin puertas</option>
            </select>
          </label>
          <div className="grid2">
            {doorType === 'batiente' && (
              <label className="field"><span>Puertas por división</span>
                <select className="input" value={tr.doorsPer ?? 'auto'} onChange={(e) => setTr({ doorsPer: e.target.value === 'auto' ? undefined : (Number(e.target.value) as 1 | 2), doors: undefined })}>
                  <option value="auto">Según el ancho</option>
                  <option value={1}>1 puerta</option>
                  <option value={2}>2 puertas</option>
                </select>
              </label>
            )}
            {doorType === 'corrediza' && (
              <NumField label="Hojas corredizas" suffix={`auto: ${Math.max(2, Math.ceil(m.width / 1000))}`} value={tr.leaves ?? 'auto'} allowAuto min={2} max={6} onChange={(v) => setTr({ leaves: v === 'auto' ? undefined : (v as number) })} />
            )}
            {tr.mode !== 'frente' && <label className="check"><input type="checkbox" checked={!!tr.shelf} onChange={(e) => setTr({ shelf: e.target.checked || undefined })} /> Entrepaño adentro del maletero</label>}
          </div>
        </>)}
      </div>
    </details>
  );
}
