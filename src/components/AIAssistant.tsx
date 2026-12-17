import { useRef, useState } from 'react';
import { designOptions, sketchOptions, type DesignOption, type DesignSpec, type SpecBuild } from '../engine';
import { imageToBase64 } from '../lib/ai';
import { readSketch } from '../lib/sketchImage';
import { useStore } from '../store';
import { DesignPicker } from './DesignPicker';

const EXAMPLES = [
  'Cocina en L de 3,20 por 2,40 con nevera de 70, alacenas con vidrio, frentes verde oliva y mesón de mármol',
  'Clóset de 2,40 de largo y 2,40 de alto, con cajonera y puertas en roble, sin tiradores',
  'Cocina con isla de 4,80 de pared, techo de 2,60, alacenas hasta el techo en gris grafito',
  'Centro de TV de 1,80 en nogal oscuro con bibliotecas a los lados',
  'Vestier abierto de 3 metros en freijó',
];

interface Turn { text: string; options: DesignOption[]; chosen: number; notice?: string }

// Dictado por voz del navegador (Chrome / Android)
type SR = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void };
const SpeechRecognition = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;

export function AIAssistant({ onApply }: { onApply: (l: SpecBuild) => void }) {
  const boards = useStore((s) => s.boards);
  const [text, setText] = useState('');
  const [image, setImage] = useState<{ mediaType: string; data: string; preview: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [listening, setListening] = useState(false);
  const rec = useRef<SR | null>(null);
  const last = turns[turns.length - 1];

  // Todo se diseña aquí mismo, sin conexión: de 2 a 4 opciones por pedido
  const run = async () => {
    const t = text.trim();
    if (!t && !image) return;
    setBusy(true);
    try {
      let options: DesignOption[];
      let notice: string | undefined;
      if (image) {
        const { grid, kitchen } = await readSketch(image.preview);
        const r = sketchOptions(grid, { kind: 'auto', notes: t }, boards, kitchen);
        options = r.options;
        notice = r.notice;
      } else {
        const prev: DesignSpec | undefined = last ? last.options[last.chosen].spec : undefined;
        options = designOptions(t, boards, prev);
      }
      setTurns((x) => [...x, { text: t || '(foto o boceto)', options, chosen: 0, notice }]);
      setText('');
      setImage(null);
    } finally {
      setBusy(false);
    }
  };
  const choose = (i: number) => setTurns((x) => x.map((tt, k) => (k === x.length - 1 ? { ...tt, chosen: i } : tt)));

  const toggleMic = () => {
    if (!SpeechRecognition) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new SpeechRecognition();
    r.lang = 'es-CO';
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => {
      const said = Array.from(e.results).map((x) => x[0].transcript).join(' ');
      setText((t) => (t ? `${t} ${said}` : said));
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  return (
    <div className="gen">
      <div className="stack">
        <div>
          <h3>Describe el mueble como se lo contarías a un colega</h3>
          <p className="muted small" style={{ margin: '4px 0 0' }}>Medidas, forma, colores, nevera, alacenas, tiradores… Lo que no digas, lo completo con medidas estándar y te lo aviso.</p>
        </div>
        <div className="aibox">
          <textarea
            className="input"
            rows={4}
            value={text}
            placeholder={last ? 'Pide un cambio: "agrégale una isla", "hazla en blanco", "sin alacenas"…' : 'Ej.: cocina en L de 3,20 por 2,40 con nevera de 70 y frentes en nogal'}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) run(); }}
          />
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div className="row">
              {SpeechRecognition && <button className={`btn sm ${listening ? 'primary' : ''}`} onClick={toggleMic} title="Dictar por voz">{listening ? '● Escuchando…' : '🎤 Dictar'}</button>}
              <label className="btn sm" title="Foto del espacio o boceto con medidas">📷 Foto o boceto<input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setImage(await imageToBase64(f)); e.target.value = ''; }} /></label>
              {image && <span className="row small"><img src={image.preview} alt="" style={{ height: 32, borderRadius: 6 }} /><button className="iconbtn" onClick={() => setImage(null)}>✕</button></span>}
            </div>
            <button className="btn primary" disabled={busy || (!text.trim() && !image)} onClick={run}>{busy ? 'Diseñando…' : last ? '✨ Aplicar cambio' : '✨ Diseñar'}</button>
          </div>
        </div>

        {!turns.length && (
          <div className="stack" style={{ gap: 6 }}>
            <span className="small muted" style={{ fontWeight: 700 }}>Prueba con un ejemplo</span>
            {EXAMPLES.map((ex) => <button key={ex} className="example" onClick={() => setText(ex)}>{ex}</button>)}
          </div>
        )}

        {turns.length > 0 && (
          <div className="stack" style={{ gap: 6 }}>
            {turns.map((t, i) => (
              <div key={i} className="turn">
                <div className="you">{t.text}</div>
                <div className="bot">{t.options.length} opciones. {t.options[t.chosen].spec.resumen}</div>
              </div>
            ))}
            <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setTurns([])}>Empezar de nuevo</button>
          </div>
        )}

        <div className="alert sugerencia">
          <span>💡</span>
          <div>El diseñador funciona aquí mismo, sin internet: te propongo de 2 a 4 opciones. Con una foto o boceto, lee las divisiones del dibujo; escribe al lado las medidas (ej.: "1,80 de ancho") para que salga a escala.</div>
        </div>
      </div>

      <div className="stack">
        {last
          ? <DesignPicker options={last.options} chosen={last.chosen} onChoose={choose} onApply={onApply} notice={last.notice} />
          : <div className="card" style={{ boxShadow: 'none', background: 'var(--surface-2)', padding: 8, minHeight: 280, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span className="muted small">Aquí aparecen las opciones de tu diseño</span></div>}
      </div>
    </div>
  );
}
