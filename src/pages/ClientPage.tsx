import { contactLine, idLines, termLines } from '../lib/workshop-info';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ARViewer } from '../components/ARViewer';
import { LogoMark } from '../components/Logo';
import type { LightMode } from '../components/Viewer3D';
import { computeParts, formatMoney, TIER_DESCRIPTIONS, TIER_LABELS, type Tier } from '../engine';
import { fetchShared, respondShared, type SharedPayload } from '../lib/share';
import { cloudEnabled } from '../lib/supabase';
import { normalizePhone } from '../lib/whatsapp';

const Viewer3D = lazy(() => import('../components/Viewer3D').catch((e) => {
  const last = Number(sessionStorage.getItem('kanto-reload') ?? 0);
  if (Date.now() - last > 10_000) { sessionStorage.setItem('kanto-reload', String(Date.now())); window.location.reload(); }
  throw e;
}));
const ALL_TIERS: Tier[] = ['sin_herrajes', 'basico', 'estandar', 'premium'];

export function ClientPage({ token }: { token: string }) {
  const [state, setState] = useState<'loading' | 'ok' | 'notfound' | 'error'>('loading');
  const [payload, setPayload] = useState<SharedPayload | null>(null);
  const [opt, setOpt] = useState(0);
  const [tier, setTier] = useState<Tier>('estandar');
  const [open, setOpen] = useState(false);
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [ar, setAr] = useState(false);
  const [light, setLight] = useState<LightMode>('dia');
  const [name, setName] = useState('');
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<'aprobar' | 'cambios' | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    document.documentElement.dataset.theme = 'light';
    if (!cloudEnabled) { setState('error'); return; }
    fetchShared(token)
      .then((p) => {
        if (!p) { setState('notfound'); return; }
        setPayload(p);
        setTier(p.snapshot.recommendedTier);
        setName(p.snapshot.clientName || '');
        if (p.response) {
          const i = p.snapshot.options.findIndex((o) => o.frontBoardId === p.response!.frontBoardId);
          if (i >= 0) setOpt(i);
          setTier(p.response.tier);
          if (p.approved_at) setSent('aprobar');
        }
        setState('ok');
        document.title = `${p.snapshot.projectName} · ${p.snapshot.workshop.name || 'Presupuesto'}`;
      })
      .catch(() => setState('error'));
  }, [token]);

  const snap = payload?.snapshot;
  const option = snap?.options[opt];
  const modules = useMemo(() => (snap && option ? snap.modules.map((m) => (option.frontBoardId ? { ...m, frontBoardId: option.frontBoardId } : m)) : []), [snap, option]);
  const settingsForGeometry = useMemo(() => (snap ? { kerf: 0, trim: 0, edgeExtraPercent: 0, ...snap.settings } : null), [snap]);
  const parts = useMemo(() => (snap && settingsForGeometry ? computeParts(modules, snap.boards, snap.backs, settingsForGeometry) : {}), [modules, snap, settingsForGeometry]);

  if (state === 'loading') return <Center><p className="muted">Cargando tu diseño…</p></Center>;
  if (state === 'notfound') return <Center><h2>Este enlace ya no está disponible</h2><p className="muted">Pídele al taller que te envíe uno nuevo.</p></Center>;
  if (state === 'error' || !snap || !option || !settingsForGeometry) return <Center><h2>No pudimos cargar el diseño</h2><p className="muted">Revisa tu conexión a internet e inténtalo de nuevo.</p></Center>;

  const cur = snap.settings.currency;
  const total = option.totals[tier];
  const deposit = option.deposits[tier];
  const boardName = (id: string | null) => {
    if (!id) {
      const first = snap.modules[0];
      const b = snap.boards.find((x) => x.id === (first?.frontBoardId ?? first?.boardId));
      return b ? b.name : 'Original';
    }
    return snap.boards.find((b) => b.id === id)?.name ?? '';
  };
  const swatch = (id: string | null) => {
    const fid = id ?? snap.modules[0]?.frontBoardId ?? snap.modules[0]?.boardId;
    return snap.boards.find((b) => b.id === fid)?.color ?? '#ccc';
  };

  const respond = async (action: 'aprobar' | 'cambios') => {
    if (action === 'cambios' && !comment.trim()) { setErr('Cuéntale al taller qué te gustaría cambiar.'); return; }
    setErr('');
    setSending(true);
    try {
      const ok = await respondShared(token, { action, name: name.trim(), comment: comment.trim(), tier, frontBoardId: option.frontBoardId, total });
      if (!ok) setErr('Este presupuesto ya fue aprobado o el enlace cambió. Comunícate con el taller.');
      else setSent(action);
    } catch {
      setErr('No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setSending(false);
    }
  };

  const ws = snap.workshop;
  const waText = sent === 'aprobar'
    ? `Hola, soy ${name || 'tu cliente'}. Aprobé el presupuesto de "${snap.projectName}" (${TIER_LABELS[tier]}, color ${boardName(option.frontBoardId)}) por ${formatMoney(total, cur)}. ¿Cómo hago el anticipo de ${formatMoney(deposit, cur)}?`
    : `Hola, soy ${name || 'tu cliente'}. Sobre "${snap.projectName}": ${comment}`;

  return (
    <div className="client">
      <header className="client-h">
        {ws.logoDataUrl ? <img src={ws.logoDataUrl} alt="" style={{ height: 38, borderRadius: 8 }} /> : <LogoMark size={34} />}
        <div className="grow">
          <b style={{ fontFamily: 'var(--display)', fontSize: 17 }}>{ws.name || 'Tu carpintero'}</b>
          <div className="small muted">{contactLine(ws)}</div>
        </div>
      </header>

      <main className="client-main">
        <div className="client-title">
          <span className="small muted" style={{ fontWeight: 700 }}>DISEÑO PARA {(snap.clientName || 'ti').toUpperCase()}</span>
          <h1>{snap.projectName}</h1>
        </div>

        <section className="client-viewer">
          <Suspense fallback={<div className="pad muted">Cargando 3D…</div>}>
            <Viewer3D modules={modules} partsByModule={parts} boards={snap.boards} backs={snap.backs} selectedId={null} onSelect={() => {}} open={open} openIds={openIds} toggleWithoutSelect onToggleGroup={(g, close = []) => setOpenIds((ids) => (ids.includes(g) ? ids.filter((x) => x !== g && !close.includes(x)) : [...ids.filter((x) => !close.includes(x)), g]))} showDims={false} room={snap.room} countertop={snap.countertop} light={light} />
          </Suspense>
          <div className="toolbar">
            <button className={`chip ${open ? 'on' : ''}`} onClick={() => setOpen(!open)}>{open ? 'Cerrar' : 'Abrir'} puertas</button>
            <div className="seg">
              {(['dia', 'tarde', 'noche'] as LightMode[]).map((l) => (
                <button key={l} className={light === l ? 'on' : ''} onClick={() => setLight(l)}>{l === 'dia' ? 'Día' : l === 'tarde' ? 'Tarde' : 'Noche'}</button>
              ))}
            </div>
            <button className="chip ar" onClick={() => setAr(true)}>📱 Verlo en mi espacio</button>
          </div>
          <div className="hint small">Gira con el dedo · pellizca para acercar</div>
        </section>

        <section className="card pad stack">
          <h3>1. Elige el color de puertas y frentes</h3>
          <div className="row wrap">
            {snap.options.map((o, i) => (
              <button key={i} className={`colorpick ${i === opt ? 'on' : ''}`} onClick={() => setOpt(i)} disabled={!!sent}>
                <span className="swatch" style={{ background: swatch(o.frontBoardId), width: 30, height: 30 }} />
                <span className="small"><b>{boardName(o.frontBoardId)}</b>{i === 0 && <span className="muted"> · propuesto</span>}</span>
              </button>
            ))}
          </div>

          <h3 style={{ marginTop: 8 }}>2. Elige la gama</h3>
          <div className="tiers">
            {ALL_TIERS.filter((t) => typeof option.totals[t] === 'number').map((t) => (
              <button key={t} className={`tier ${t === tier ? 'on' : ''}`} style={{ textAlign: 'left' }} onClick={() => setTier(t)} disabled={!!sent}>
                <span className="small muted" style={{ fontWeight: 700 }}>{TIER_LABELS[t]}{t === snap.recommendedTier && ' · recomendada'}</span>
                <b className="mono">{formatMoney(option.totals[t], cur)}</b>
                <span className="small muted">{TIER_DESCRIPTIONS[t]}</span>
              </button>
            ))}
          </div>

          <div className="total">
            <span className="muted" style={{ fontWeight: 700 }}>Total</span>
            <b className="mono">{formatMoney(total, cur)}</b>
          </div>
          <div className="small muted" style={{ marginTop: -8 }}>
            Anticipo para empezar ({snap.settings.depositPercent}%): <b className="mono">{formatMoney(deposit, cur)}</b> · Entrega en {snap.settings.deliveryDays} días hábiles · Precio válido por {snap.settings.validityDays} días
          </div>
        </section>

        <section className="card pad stack">
          {sent ? (
            <>
              <h2>{sent === 'aprobar' ? '¡Listo! Aprobaste tu presupuesto 🎉' : 'Enviamos tus comentarios'}</h2>
              <p className="muted" style={{ margin: 0 }}>{sent === 'aprobar' ? `${ws.name || 'El taller'} ya recibió tu aprobación. Escríbele para coordinar el anticipo y la fecha de instalación.` : `${ws.name || 'El taller'} revisará tus comentarios y te enviará el diseño actualizado.`}</p>
              {ws.phone && <a className="btn whatsapp block" href={`https://wa.me/${normalizePhone(ws.phone)}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer">Escribir por WhatsApp</a>}
            </>
          ) : (
            <>
              <h3>3. ¿Te gusta?</h3>
              <label className="field"><span>Tu nombre</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
              <label className="field"><span>Comentarios (opcional)</span><textarea className="input" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Ej.: ¿se puede agregar un cajón más?" /></label>
              {err && <div className="alert error">{err}</div>}
              <button className="btn primary block" style={{ padding: 14, fontSize: 16 }} disabled={sending} onClick={() => respond('aprobar')}>Aprobar presupuesto · {formatMoney(total, cur)}</button>
              <button className="btn block" disabled={sending} onClick={() => respond('cambios')}>Pedir cambios</button>
            </>
          )}
        </section>

        {(termLines(ws).length > 0 || idLines(ws).length > 0) && (
          <section className="card pad stack" style={{ gap: 6 }}>
            <h3>Datos de {ws.name || 'tu carpintero'}</h3>
            {[...termLines(ws), ...idLines(ws)].map((l) => <div key={l.label} className="small"><b>{l.label}:</b> {l.value}</div>)}
          </section>
        )}

        <footer className="small muted" style={{ textAlign: 'center', padding: '10px 0 30px' }}>
          Diseñado con <b>kanto<span style={{ color: 'var(--accent)' }}>3D</span></b>
        </footer>
      </main>

      {ar && <ARViewer modules={modules} partsByModule={parts} boards={snap.boards} backs={snap.backs} title={snap.projectName} countertop={snap.countertop} onClose={() => setAr(false)} />}
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}><LogoMark size={44} />{children}</div>;
}
