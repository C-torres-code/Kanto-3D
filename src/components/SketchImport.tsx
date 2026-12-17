import { useState } from 'react';
import { col, sec, sketchOptions, uid, type CabinetModule, type DesignOption, type SpecBuild } from '../engine';
import { imageToBase64 } from '../lib/ai';
import { readSketch } from '../lib/sketchImage';
import { useStore } from '../store';
import { DesignPicker } from './DesignPicker';
import { NumField } from './fields';

type Kind = 'auto' | 'closet' | 'cocina' | 'mueble';

/** Foto o boceto → de 2 a 4 opciones de diseño editables, leídas aquí mismo (sin conexión) */
export function SketchImport({ onApply }: { onApply: (l: SpecBuild & { referenceImage?: string }) => void }) {
  const boards = useStore((s) => s.boards);
  const backs = useStore((s) => s.backs);
  const [image, setImage] = useState<{ mediaType: string; data: string; preview: string } | null>(null);
  const [kind, setKind] = useState<Kind>('auto');
  const [w, setW] = useState<number | 'auto'>('auto');
  const [h, setH] = useState<number | 'auto'>('auto');
  const [d, setD] = useState<number | 'auto'>('auto');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ options: DesignOption[]; chosen: number; notice?: string } | null>(null);

  const analyze = async () => {
    if (!image) return;
    setBusy(true);
    try {
      const { grid, kitchen } = await readSketch(image.preview);
      const r = sketchOptions(grid, { kind, width: w === 'auto' ? undefined : w, height: h === 'auto' ? undefined : h, depth: d === 'auto' ? undefined : d, notes }, boards, kitchen);
      setRes({ options: r.options, chosen: 0, notice: r.notice });
    } finally {
      setBusy(false);
    }
  };

  /** Sin IA: un mueble base con las medidas indicadas y la foto al lado para copiarla */
  const manual = () => {
    const W = w === 'auto' ? 1800 : w;
    const H = h === 'auto' ? (kind === 'cocina' ? 870 : 2400) : h;
    const D = d === 'auto' ? (kind === 'cocina' ? 560 : 580) : d;
    const k = kind === 'cocina' ? 'bajo' : kind === 'closet' ? 'closet' : 'libre';
    const n = Math.max(1, Math.round(W / 800));
    const m: CabinetModule = {
      id: uid('m'), name: kind === 'closet' ? 'Clóset del boceto' : 'Mueble del boceto', kind: k, width: W, height: H, depth: D,
      plinth: k === 'bajo' ? 100 : k === 'closet' ? 80 : 0, boardId: boards[0].id, backId: backs[0]?.id ?? '',
      columns: Array.from({ length: n }, () => col([sec('puertas', 2)])), position: { x: 0, y: 0, z: 0, rotY: 0 },
    };
    onApply({ modules: [m], room: { shape: 'lineal', walls: [{ id: 'A', length: W }], height: Math.max(2400, H) }, warnings: [], name: m.name, referenceImage: image?.preview });
  };

  return (
    <div className="gen">
      <div className="stack">
        <div>
          <h3>Sube una foto o un boceto a mano</h3>
          <p className="muted small" style={{ margin: '4px 0 0' }}>Funciona mejor con el mueble dibujado de frente y las medidas escritas. La foto queda guardada en el proyecto como referencia.</p>
        </div>
        <label className={`dropzone ${image ? 'has' : ''}`}>
          {image ? <img src={image.preview} alt="Boceto" /> : <span>📷 Toca para elegir una foto o tomarla con la cámara</span>}
          <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setImage(await imageToBase64(f)); setRes(null); } e.target.value = ''; }} />
        </label>
        <div className="grid2">
          <label className="field"><span>¿Qué es?</span>
            <select className="input" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
              <option value="auto">Que lo detecte la app</option><option value="closet">Clóset / vestier</option><option value="cocina">Cocina</option><option value="mueble">Otro mueble</option>
            </select>
          </label>
          <NumField label="Ancho total" suffix="mm, opcional" value={w} allowAuto min={200} max={12000} onChange={setW} />
          <NumField label="Alto total" suffix="mm, opcional" value={h} allowAuto min={150} max={3000} onChange={setH} />
          <NumField label="Fondo" suffix="mm, opcional" value={d} allowAuto min={100} max={1200} onChange={setD} />
        </div>
        <label className="field"><span>Notas (opcional)</span><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej.: las puertas de arriba abren hacia arriba, frentes en nogal" /></label>
        <div className="row wrap">
          <button className="btn primary" disabled={!image || busy} onClick={analyze}>{busy ? 'Leyendo el boceto…' : '✨ Convertir en diseño'}</button>
          <button className="btn" disabled={!image} onClick={manual}>Usar como referencia y dibujarlo yo</button>
        </div>
        <div className="alert sugerencia small">
          <span>💡</span>
          <div>Se lee aquí mismo, sin internet: busca el contorno del mueble y las líneas que lo dividen. Sale mejor con el dibujo de frente, en marcador oscuro y con buena luz. Si escribes el ancho o el alto, lo demás sale de la proporción del dibujo.</div>
        </div>
      </div>

      <div className="stack">
        {res
          ? <DesignPicker options={res.options} chosen={res.chosen} onChoose={(i) => setRes({ ...res, chosen: i })} notice={res.notice} applyLabel="Crear este diseño (queda editable)" onApply={(b) => onApply({ ...b, referenceImage: image?.preview })} />
          : <div className="card" style={{ boxShadow: 'none', background: 'var(--surface-2)', padding: 8, minHeight: 280, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span className="muted small">Aquí aparecen las opciones leídas del boceto</span></div>}
      </div>
    </div>
  );
}
