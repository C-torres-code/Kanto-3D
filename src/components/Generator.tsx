import { useMemo, useState } from 'react';
import { COUNTERTOPS, SAME_BOARD_BACK, generateCloset, generateKitchen, type CabinetModule, type HandleStyle, type KitchenOptions, type LayoutResult, type RoomShape } from '../engine';
import { useStore } from '../store';
import { NumField } from './fields';
import { IsoPreview } from './IsoPreview';

const SHAPES: { v: RoomShape; l: string; icon: string }[] = [
  { v: 'lineal', l: 'Lineal', icon: '▬' },
  { v: 'L', l: 'En L', icon: '▙' },
  { v: 'U', l: 'En U', icon: '⊔' },
  { v: 'paralela', l: 'Paralela', icon: '═' },
  { v: 'isla', l: 'Con isla', icon: '▬▪' },
];

export function Generator({ onApply, initialType = 'cocina' }: { onApply: (r: LayoutResult & { countertop?: string; name: string }) => void; initialType?: 'cocina' | 'closet' }) {
  const boards = useStore((s) => s.boards);
  const backs = useStore((s) => s.backs);
  const [type, setType] = useState<'cocina' | 'closet'>(initialType);
  const rh = boards.find((b) => b.rh)?.id ?? boards[0].id;
  const [k, setK] = useState<Omit<KitchenOptions, 'backId'>>({
    shape: 'L', wallA: 3600, wallB: 2600, wallC: 2600, height: 2400, roomDepth: 3400, fridge: 700, tower: true,
    uppers: 'normal', uppersToCeiling: false, islandLength: 2000, handle: 'barra', led: true,
    boardId: rh, frontBoardId: boards.find((b) => b.id === 'tn-off-white')?.id, upperFrontBoardId: undefined,
  });
  const [countertop, setCountertop] = useState('cuarzo-blanco');
  const [c, setC] = useState({ length: 2400, height: 2400, depth: 600, doors: 'batientes' as 'batientes' | 'abierto' | 'corredizas', slidingMount: 'externa' as 'externa' | 'interna', slidingCenter: 'derecha' as 'derecha' | 'izquierda', drawers: true, empotrado: false, handle: 'barra' as HandleStyle, boardId: boards[0].id, frontBoardId: undefined as string | undefined });

  const [backId, setBackId] = useState(backs[0]?.id ?? '');
  const [support, setSupport] = useState<'patas' | 'losa'>('patas');
  const [plinthBoard, setPlinthBoard] = useState(true);
  const result = useMemo<LayoutResult>(() => {
    const r = type === 'cocina' ? generateKitchen({ ...k, backId }) : generateCloset({ ...c, backId });
    // base de los muebles de piso: patas niveladoras o losa, con o sin zócalo
    const floor = (m: CabinetModule) => m.position.y < 10 && (m.kind === 'bajo' || m.kind === 'torre' || m.kind === 'closet');
    return { ...r, modules: r.modules.map((m) => (floor(m) ? { ...m, support, plinthBoard } : m)) };
  }, [type, k, c, backId, support, plinthBoard]);
  const baseSelect = (
    <div className="grid2">
      <label className="field"><span>Los muebles de piso van sobre</span>
        <select className="input" value={support} onChange={(e) => setSupport(e.target.value as 'patas' | 'losa')}>
          <option value="patas">Patas niveladoras</option><option value="losa">Losa de cemento</option>
        </select>
      </label>
      <label className="check" style={{ alignSelf: 'end', paddingBottom: 10 }}><input type="checkbox" checked={plinthBoard} onChange={(e) => setPlinthBoard(e.target.checked)} /> Con zócalo al frente</label>
    </div>
  );
  const thick = (id: string) => boards.find((b) => b.id === id)?.thickness ?? 18;
  const backSelect = (bodyId: string) => (
    <label className="field"><span>Fondo (trasero)</span>
      <select className="input" value={backId} onChange={(e) => setBackId(e.target.value)}>
        {backs.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        <option value={SAME_BOARD_BACK}>Misma melamina del cuerpo ({thick(bodyId)} mm)</option>
      </select>
    </label>
  );

  const setKk = (patch: Partial<typeof k>) => setK((x) => ({ ...x, ...patch }));
  const setCc = (patch: Partial<typeof c>) => setC((x) => ({ ...x, ...patch }));
  const colorSelect = (value: string | undefined, onChange: (v: string | undefined) => void, allowSame = false) => (
    <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
      {allowSame && <option value="">Igual que el anterior</option>}
      {Array.from(new Set(boards.map((b) => b.brand))).map((br) => (
        <optgroup key={br} label={br}>{boards.filter((b) => b.brand === br).map((b) => <option key={b.id} value={b.id}>{b.name}{b.rh ? ' 💧' : ''}</option>)}</optgroup>
      ))}
    </select>
  );

  return (
    <div className="gen">
      <div className="stack">
        <div className="seg" style={{ alignSelf: 'flex-start', boxShadow: 'none' }}>
          <button className={type === 'cocina' ? 'on' : ''} onClick={() => setType('cocina')}>Cocina</button>
          <button className={type === 'closet' ? 'on' : ''} onClick={() => setType('closet')}>Clóset</button>
        </div>

        {type === 'cocina' ? (
          <>
            <div className="shapes">
              {SHAPES.map((s) => (
                <button key={s.v} className={`shape ${k.shape === s.v ? 'on' : ''}`} onClick={() => setKk({ shape: s.v })}>
                  <span style={{ fontSize: 20 }}>{s.icon}</span>{s.l}
                </button>
              ))}
            </div>
            <div className="grid3">
              <NumField label="Pared del fondo (A)" suffix="mm" value={k.wallA} min={1200} max={12000} onChange={(v) => setKk({ wallA: v as number })} />
              {(k.shape === 'L' || k.shape === 'U') && <NumField label="Pared derecha (B)" suffix="mm" value={k.wallB ?? 2400} min={1200} max={8000} onChange={(v) => setKk({ wallB: v as number })} />}
              {k.shape === 'U' && <NumField label="Pared izquierda (C)" suffix="mm" value={k.wallC ?? 2400} min={1200} max={8000} onChange={(v) => setKk({ wallC: v as number })} />}
              {k.shape === 'paralela' && <NumField label="Pared de enfrente" suffix="mm" value={k.wallC ?? k.wallA} min={1200} max={12000} onChange={(v) => setKk({ wallC: v as number })} />}
              {(k.shape === 'paralela' || k.shape === 'isla') && <NumField label="Fondo de la cocina" suffix="mm" value={k.roomDepth ?? 3000} min={1800} max={8000} onChange={(v) => setKk({ roomDepth: v as number })} />}
              {k.shape === 'isla' && <NumField label="Largo de la isla" suffix="mm" value={k.islandLength ?? 2000} min={900} max={4000} onChange={(v) => setKk({ islandLength: v as number })} />}
              <NumField label="Altura del techo" suffix="mm" value={k.height} min={2100} max={3500} onChange={(v) => setKk({ height: v as number })} />
            </div>
            <div className="grid3">
              <label className="field"><span>Nevera</span>
                <select className="input" value={k.fridge} onChange={(e) => setKk({ fridge: Number(e.target.value) })}>
                  <option value={0}>Sin espacio</option><option value={600}>60 cm</option><option value={700}>70 cm</option><option value={900}>90 cm (dúplex)</option>
                </select>
              </label>
              <label className="field"><span>Torre de horno</span>
                <select className="input" value={k.tower ? 'si' : 'no'} onChange={(e) => setKk({ tower: e.target.value === 'si' })}><option value="si">Sí</option><option value="no">No</option></select>
              </label>
              <label className="field"><span>Alacenas</span>
                <select className="input" value={k.uppers} onChange={(e) => setKk({ uppers: e.target.value as KitchenOptions['uppers'] })}>
                  <option value="normal">Puertas</option><option value="vidrio">Vidrio con marco negro</option><option value="ninguno">Sin alacenas</option>
                </select>
              </label>
              {(k.shape === 'L' || k.shape === 'U') && (
                <label className="field"><span>Esquina</span>
                  <select className="input" value={k.corner ?? 'L'} onChange={(e) => setKk({ corner: e.target.value as KitchenOptions['corner'] })}>
                    <option value="L">Mueble en L (una sola pieza)</option><option value="ciego">Esquinero ciego con relleno</option>
                  </select>
                </label>
              )}
            </div>
            <div className="row wrap">
              <label className="check"><input type="checkbox" checked={k.uppersToCeiling} onChange={(e) => setKk({ uppersToCeiling: e.target.checked })} /> Alacenas hasta el techo</label>
              <label className="check"><input type="checkbox" checked={k.led} onChange={(e) => setKk({ led: e.target.checked })} /> Luz LED bajo alacenas</label>
              <label className="check"><input type="checkbox" checked={k.handle === 'sin'} onChange={(e) => setKk({ handle: e.target.checked ? 'sin' : 'barra' })} /> Sin tiradores</label>
            </div>
            <div className="grid2">
              <label className="field"><span>Cuerpo (💧 = RH)</span>{colorSelect(k.boardId, (v) => setKk({ boardId: v ?? rh }))}</label>
              <label className="field"><span>Puertas de abajo</span>{colorSelect(k.frontBoardId, (v) => setKk({ frontBoardId: v }), true)}</label>
              <label className="field"><span>Puertas de alacenas</span>{colorSelect(k.upperFrontBoardId, (v) => setKk({ upperFrontBoardId: v }), true)}</label>
              <label className="field"><span>Mesón</span>
                <select className="input" value={countertop} onChange={(e) => setCountertop(e.target.value)}>{COUNTERTOPS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              </label>
              {backSelect(k.boardId)}
              {baseSelect}
            </div>
          </>
        ) : (
          <>
            <div className="grid3">
              <NumField label="Largo de la pared" suffix="mm" value={c.length} min={600} max={8000} onChange={(v) => setCc({ length: v as number })} />
              <NumField label="Alto" suffix="mm" value={c.height} min={1500} max={3000} onChange={(v) => setCc({ height: v as number })} />
              <NumField label="Fondo" suffix="mm" value={c.depth} min={350} max={700} onChange={(v) => setCc({ depth: v as number })} />
            </div>
            <div className="row wrap">
              <div className="seg" style={{ boxShadow: 'none' }}>
                <button className={c.doors === 'batientes' ? 'on' : ''} onClick={() => setCc({ doors: 'batientes' })}>Puertas batientes</button>
                <button className={c.doors === 'corredizas' ? 'on' : ''} onClick={() => setCc({ doors: 'corredizas' })}>Corredizas</button>
                <button className={c.doors === 'abierto' ? 'on' : ''} onClick={() => setCc({ doors: 'abierto' })}>Vestier abierto</button>
              </div>
              {c.doors === 'corredizas' && (<>
                <div className="seg" style={{ boxShadow: 'none' }}>
                  <button className={c.slidingMount === 'externa' ? 'on' : ''} onClick={() => setCc({ slidingMount: 'externa' })}>Rieles por fuera</button>
                  <button className={c.slidingMount === 'interna' ? 'on' : ''} onClick={() => setCc({ slidingMount: 'interna' })}>Rieles por dentro</button>
                </div>
                {Math.max(2, Math.ceil(c.length / 1000)) % 2 === 1 && (
                  <label className="field"><span>Hoja del centro corre hacia</span>
                    <select className="input" value={c.slidingCenter} onChange={(e) => setCc({ slidingCenter: e.target.value as 'derecha' | 'izquierda' })}>
                      <option value="derecha">La derecha</option><option value="izquierda">La izquierda</option>
                    </select>
                  </label>
                )}
              </>)}
              <label className="check"><input type="checkbox" checked={c.drawers} onChange={(e) => setCc({ drawers: e.target.checked })} /> Con cajonera</label>
              <label className="check" title="De pared a pared: sin fondo (la pared hace de fondo), marcos a la pared en vez de laterales y maletero arriba"><input type="checkbox" checked={c.empotrado} onChange={(e) => setCc({ empotrado: e.target.checked })} /> Empotrado (entre paredes, con maletero)</label>
              <label className="check"><input type="checkbox" checked={c.handle === 'sin'} onChange={(e) => setCc({ handle: e.target.checked ? 'sin' : 'barra' })} /> Sin tiradores</label>
            </div>
            <div className="grid2">
              <label className="field"><span>Cuerpo</span>{colorSelect(c.boardId, (v) => setCc({ boardId: v ?? boards[0].id }))}</label>
              <label className="field"><span>Puertas y frentes</span>{colorSelect(c.frontBoardId, (v) => setCc({ frontBoardId: v }), true)}</label>
              {backSelect(c.boardId)}
              {baseSelect}
            </div>
          </>
        )}
      </div>

      <div className="stack">
        <div className="card" style={{ boxShadow: 'none', background: 'var(--surface-2)', padding: 8 }}>
          <IsoPreview modules={result.modules} boards={boards} room={result.room} countertop={countertop} height={260} />
        </div>
        <div className="small muted">{result.modules.filter((m) => m.kind !== 'electro').length} muebles · se pueden editar uno por uno después</div>
        {result.warnings.map((w, i) => <div key={i} className="alert aviso">⚠️ {w}</div>)}
        <button className="btn primary block" disabled={!result.modules.length} onClick={() => onApply({ ...result, countertop: type === 'cocina' ? countertop : undefined, name: type === 'cocina' ? `Cocina ${SHAPES.find((s) => s.v === k.shape)?.l.toLowerCase()}` : 'Clóset' })}>
          Crear este diseño
        </button>
      </div>
    </div>
  );
}
