import { useState } from 'react';
import { buildFromSpec, col, sec, uid, type CabinetModule, type SpecBuild } from '../engine';
import { designFromText, imageToBase64, type AiAnswer } from '../lib/ai';
import { cloudEnabled } from '../lib/supabase';
import { useStore } from '../store';
import { NumField } from './fields';
import { IsoPreview } from './IsoPreview';

type Kind = 'auto' | 'closet' | 'cocina' | 'mueble';

/** Foto o boceto → diseño editable. Sin IA, deja la foto como referencia y un mueble base para dibujar encima. */
export function SketchImport({ onApply }: { onApply: (l: SpecBuild & { referenceImage?: string }) => void }) {
  const boards = useStore((s) => s.boards);
  const backs = useStore((s) => s.backs);
  const user = useStore((s) => s.user);
  const setAuthOpen = useStore((s) => s.setAuthOpen);
  const [image, setImage] = useState<{ mediaType: string; data: string; preview: string } | null>(null);
  const [kind, setKind] = useState<Kind>('auto');
  const [w, setW] = useState<number | 'auto'>('auto');
  const [h, setH] = useState<number | 'auto'>('auto');
  const [d, setD] = useState<number | 'auto'>('auto');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ answer: AiAnswer; build: SpecBuild } | null>(null);
  const aiReady = cloudEnabled && !!user;

  const hints = () => {
    const parts: string[] = [];
    parts.push(kind === 'closet' ? 'Es un clóset.' : kind === 'cocina' ? 'Es una cocina.' : kind === 'mueble' ? 'Es un mueble (no cocina completa).' : '');
    if (w !== 'auto') parts.push(`Ancho total: ${w} mm.`);
    if (h !== 'auto') parts.push(`Alto total: ${h} mm.`);
    if (d !== 'auto') parts.push(`Fondo: ${d} mm.`);
    if (notes.trim()) parts.push(notes.trim());
    return `Convierte este boceto o foto en un diseño. ${parts.filter(Boolean).join(' ')}`;
  };

  const analyze = async () => {
    if (!image) return;
    setBusy(true);
    try {
      const answer = await designFromText(hints(), boards, { image: { mediaType: image.mediaType, data: image.data }, loggedIn: !!user });
      setRes({ answer, build: buildFromSpec(answer.spec, boards, backs) });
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
              <option value="auto">Que lo detecte la IA</option><option value="closet">Clóset / vestier</option><option value="cocina">Cocina</option><option value="mueble">Otro mueble</option>
            </select>
          </label>
          <NumField label="Ancho total" suffix="mm, opcional" value={w} allowAuto min={200} max={12000} onChange={setW} />
          <NumField label="Alto total" suffix="mm, opcional" value={h} allowAuto min={150} max={3000} onChange={setH} />
          <NumField label="Fondo" suffix="mm, opcional" value={d} allowAuto min={100} max={1200} onChange={setD} />
        </div>
        <label className="field"><span>Notas (opcional)</span><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej.: las puertas de arriba abren hacia arriba, frentes en nogal" /></label>
        <div className="row wrap">
          <button className="btn primary" disabled={!image || busy || !aiReady} onClick={analyze}>{busy ? 'Leyendo el boceto…' : '✨ Convertir con IA'}</button>
          <button className="btn" disabled={!image} onClick={manual}>Usar como referencia y dibujarlo yo</button>
        </div>
        {!aiReady && (
          <div className="alert aviso">
            <span>⚠️</span>
            <div>
              <b>Para leer fotos y bocetos se necesita la IA conectada.</b> {cloudEnabled && !user
                ? <><button className="btn sm ghost" style={{ padding: '0 4px' }} onClick={() => setAuthOpen(true)}>Inicia sesión</button> y revisa que la función <code>disenar-ia</code> esté publicada (LEEME, sección 4).</>
                : 'Sigue la sección 4 del LEEME.'} Mientras tanto, usa "Usar como referencia y dibujarlo yo": la foto queda al lado del editor para que copies el diseño.
            </div>
          </div>
        )}
      </div>

      <div className="stack">
        <div className="card" style={{ boxShadow: 'none', background: 'var(--surface-2)', padding: 8, minHeight: 280, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {res ? <IsoPreview modules={res.build.modules} boards={boards} room={res.build.room} countertop={res.build.countertop} height={260} /> : <span className="muted small">Aquí aparece el diseño leído del boceto</span>}
        </div>
        {res && (
          <>
            <div className="row"><b className="grow">{res.build.name}</b><span className={`badge ${res.answer.source === 'ia' ? 'accent' : ''}`}>{res.answer.source === 'ia' ? '✨ IA' : 'Modo básico'}</span></div>
            <div className="small">{res.answer.spec.resumen}</div>
            {res.answer.notice && <div className="alert aviso small">{res.answer.notice}</div>}
            {res.answer.spec.supuestos?.length > 0 && (
              <div className="small"><b>Supuse esto (revísalo):</b><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{res.answer.spec.supuestos.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
            )}
            {res.build.warnings.map((x, i) => <div key={i} className="alert aviso">⚠️ {x}</div>)}
            <button className="btn primary block" disabled={!res.build.modules.length} onClick={() => onApply({ ...res.build, referenceImage: image?.preview })}>Crear este diseño (queda editable)</button>
          </>
        )}
      </div>
    </div>
  );
}
