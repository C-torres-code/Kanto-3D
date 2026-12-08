import { useMemo, useRef, useState } from 'react';
import { buildFromSpec, type DesignSpec, type SpecBuild } from '../engine';
import { designFromText, imageToBase64, type AiAnswer } from '../lib/ai';
import { cloudEnabled } from '../lib/supabase';
import { useStore } from '../store';
import { IsoPreview } from './IsoPreview';

const EXAMPLES = [
  'Cocina en L de 3,20 por 2,40 con nevera de 70, alacenas con vidrio, frentes verde oliva y mesón de mármol',
  'Clóset de 2,40 de largo y 2,40 de alto, con cajonera y puertas en roble, sin tiradores',
  'Cocina con isla de 4,80 de pared, techo de 2,60, alacenas hasta el techo en gris grafito',
  'Centro de TV de 1,80 en nogal oscuro con bibliotecas a los lados',
  'Vestier abierto de 3 metros en freijó',
];

interface Turn { text: string; answer: AiAnswer; build: SpecBuild }

// Dictado por voz del navegador (Chrome / Android)
type SR = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void };
const SpeechRecognition = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;

export function AIAssistant({ onApply }: { onApply: (l: SpecBuild) => void }) {
  const boards = useStore((s) => s.boards);
  const backs = useStore((s) => s.backs);
  const user = useStore((s) => s.user);
  const setAuthOpen = useStore((s) => s.setAuthOpen);
  const [text, setText] = useState('');
  const [image, setImage] = useState<{ mediaType: string; data: string; preview: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [listening, setListening] = useState(false);
  const rec = useRef<SR | null>(null);
  const last = turns[turns.length - 1];
  const aiReady = cloudEnabled && !!user;

  const run = async () => {
    const t = text.trim();
    if (!t && !image) return;
    setBusy(true);
    try {
      const prev: DesignSpec | undefined = last?.answer.spec;
      const answer = await designFromText(t, boards, { previous: prev, previousText: turns.map((x) => x.text).join('. '), image: image ? { mediaType: image.mediaType, data: image.data } : undefined, loggedIn: !!user });
      const build = buildFromSpec(answer.spec, boards, backs);
      setTurns((x) => [...x, { text: t || '(foto)', answer, build }]);
      setText('');
      setImage(null);
    } finally {
      setBusy(false);
    }
  };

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

  const stats = useMemo(() => (last ? last.build.modules.filter((m) => m.kind !== 'electro').length : 0), [last]);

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
                <div className="bot">{t.answer.spec.resumen}</div>
              </div>
            ))}
            <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setTurns([])}>Empezar de nuevo</button>
          </div>
        )}

        {!aiReady && (
          <div className="alert sugerencia">
            <span>💡</span>
            <div>
              Ahora funciona en <b>modo básico</b>: entiende descripciones sencillas.
              {cloudEnabled && !user ? <> <button className="btn sm ghost" style={{ padding: '0 4px' }} onClick={() => setAuthOpen(true)}>Inicia sesión</button> para usar la IA completa (también entiende fotos y bocetos).</> : ' Conecta la IA (ver LEEME) para descripciones libres, cambios y fotos de bocetos.'}
            </div>
          </div>
        )}
      </div>

      <div className="stack">
        <div className="card" style={{ boxShadow: 'none', background: 'var(--surface-2)', padding: 8, minHeight: 280, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {last ? <IsoPreview modules={last.build.modules} boards={boards} room={last.build.room} countertop={last.build.countertop} height={260} /> : <span className="muted small">Aquí aparece tu diseño</span>}
        </div>
        {last && (
          <>
            <div className="row">
              <b className="grow">{last.build.name}</b>
              <span className={`badge ${last.answer.source === 'ia' ? 'accent' : ''}`}>{last.answer.source === 'ia' ? '✨ IA' : 'Modo básico'}</span>
            </div>
            <div className="small muted">{stats} muebles{last.answer.remaining !== undefined ? ` · te quedan ${last.answer.remaining} diseños con IA hoy` : ''}</div>
            {last.answer.notice && <div className="alert sugerencia small">{last.answer.notice}</div>}
            {last.answer.spec.supuestos?.length > 0 && (
              <div className="small">
                <b>Supuse esto (revísalo):</b>
                <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{last.answer.spec.supuestos.map((s, i) => <li key={i}>{s}</li>)}</ul>
              </div>
            )}
            {last.build.warnings.map((w, i) => <div key={i} className="alert aviso">⚠️ {w}</div>)}
            <button className="btn primary block" disabled={!last.build.modules.length} onClick={() => onApply(last.build)}>Crear este diseño</button>
            <p className="small muted" style={{ margin: 0 }}>Después puedes ajustar cada mueble, cambiar colores y ver el despiece.</p>
          </>
        )}
      </div>
    </div>
  );
}
