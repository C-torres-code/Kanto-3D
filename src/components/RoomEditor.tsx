import { uid, type Project, type Room, type WallColumn } from '../engine';
import { useStore } from '../store';
import { NumField } from './fields';

const SHAPE_WALLS: Record<string, ('A' | 'B' | 'C')[]> = { lineal: ['A'], L: ['A', 'B'], U: ['A', 'B', 'C'], paralela: ['A'], isla: ['A'] };

/** Paredes del lugar y columnas (pilares) pegadas a la pared: los muebles se arman alrededor de ellas */
export function RoomEditor({ project }: { project: Project }) {
  const update = useStore((s) => s.updateProject);
  const room = project.room;
  const setRoom = (r: Room) => update(project.id, { room: r });

  if (!room) {
    const w = Math.max(2000, Math.ceil(Math.max(0, ...project.modules.map((m) => m.position.x + m.width)) / 100) * 100);
    return (
      <button className="btn sm" onClick={() => setRoom({ shape: 'lineal', walls: [{ id: 'A', length: w }], height: 2400 })}>
        ＋ Paredes del lugar (para poner columnas)
      </button>
    );
  }
  const walls = SHAPE_WALLS[room.shape] ?? ['A'];
  const cols = room.columns ?? [];
  const setCols = (columns: WallColumn[]) => setRoom({ ...room, columns });
  const setCol = (i: number, patch: Partial<WallColumn>) => setCols(cols.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  const wallLen = (id: string) => room.walls.find((w) => w.id === id)?.length ?? 0;
  const setWall = (id: string, length: number) => setRoom({ ...room, walls: room.walls.map((w) => (w.id === id ? { ...w, length } : w)) });

  return (
    <details className="card pad" style={{ boxShadow: 'none' }} open={cols.length > 0}>
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Lugar y columnas</summary>
      <div className="stack" style={{ marginTop: 10 }}>
        <div className="grid3">
          {room.walls.filter((w) => w.id !== 'O').map((w) => (
            <NumField key={w.id} label={`Pared ${w.id}`} suffix="mm" value={w.length} min={300} max={20000} onChange={(v) => setWall(w.id, v as number)} />
          ))}
          <NumField label="Alto del techo" suffix="mm" value={room.height} min={1800} max={6000} onChange={(v) => setRoom({ ...room, height: v as number })} />
        </div>
        <p className="muted small" style={{ margin: 0 }}>Columnas o pilares pegados a la pared. Si un mueble pasa por una columna, el lateral llega hasta ella, se tapa por dentro y el piso, el techo y el fondo se recortan.</p>
        {cols.map((c, i) => (
          <div key={c.id} className="colbox">
            <div className="row">
              <b className="grow">Columna {i + 1}</b>
              <button className="iconbtn" title="Quitar columna" aria-label={`Quitar columna ${i + 1}`} onClick={() => setCols(cols.filter((_, k) => k !== i))}>✕</button>
            </div>
            <div className="grid2">
              <label className="field"><span>Pared</span>
                <select className="input" value={c.wall} onChange={(e) => setCol(i, { wall: e.target.value as WallColumn['wall'] })}>
                  {walls.map((w) => <option key={w} value={w}>Pared {w}</option>)}
                </select>
              </label>
              <NumField label="Desde la esquina" suffix={c.wall === 'A' ? 'izquierda' : 'con la pared A'} value={c.x} min={0} max={Math.max(0, wallLen(c.wall) - c.width)} onChange={(v) => setCol(i, { x: v as number })} />
              <NumField label="Ancho (de frente)" suffix="mm" value={c.width} min={50} max={2000} onChange={(v) => setCol(i, { width: v as number })} />
              <NumField label="Sale de la pared" suffix="mm" value={c.depth} min={20} max={1500} onChange={(v) => setCol(i, { depth: v as number })} />
              <NumField label="Alto" suffix="vacío = hasta el techo" value={c.height ?? 'auto'} allowAuto min={100} max={6000} onChange={(v) => setCol(i, { height: v === 'auto' ? undefined : (v as number) })} />
            </div>
            <label className="check" title="Las tapas por dentro del mueble cubren la columna. Sin ellas el mueble solo se recorta."><input type="checkbox" checked={c.cover !== false} onChange={(e) => setCol(i, { cover: e.target.checked ? undefined : false })} /> Con tapa columnas</label>
          </div>
        ))}
        <button className="btn sm" onClick={() => setCols([...cols, { id: uid('col'), wall: 'A', x: Math.max(0, wallLen('A') - 300), width: 300, depth: 200 }])}>＋ Columna</button>
      </div>
    </details>
  );
}
