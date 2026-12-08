import { useState } from 'react';
import { formatMoney, type Project } from '../engine';
import { pushProject } from '../lib/cloud';
import { buildSnapshot, newToken, publishShare, shareUrl } from '../lib/share';
import { cloudEnabled } from '../lib/supabase';
import { openWhatsApp } from '../lib/whatsapp';
import { useCatalog, useStore } from '../store';

export function ShareDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const catalog = useCatalog();
  const workshop = useStore((s) => s.workshop);
  const user = useStore((s) => s.user);
  const setAuthOpen = useStore((s) => s.setAuthOpen);
  const update = useStore((s) => s.updateProject);
  const [colors, setColors] = useState<string[]>(project.share?.colorIds ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [link, setLink] = useState(project.share ? shareUrl(project.share.token) : '');
  const [copied, setCopied] = useState(false);
  const approved = project.clientResponse?.action === 'aprobar';

  const toggle = (id: string) => setColors((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 5 ? c : [...c, id]));
  const currentFronts = new Set(project.modules.map((m) => m.frontBoardId ?? m.boardId));

  const create = async () => {
    if (!user) { setAuthOpen(true); return; }
    setBusy(true);
    setError('');
    try {
      const token = project.share?.token ?? newToken();
      const now = new Date().toISOString();
      const next: Project = { ...project, share: { token, sharedAt: now, colorIds: colors }, clientResponse: null, status: project.status === 'borrador' || approved ? 'enviado' : project.status, updatedAt: now };
      await pushProject(next);
      await publishShare(next, buildSnapshot(next, catalog, workshop, colors), token);
      update(project.id, { share: next.share, clientResponse: null, status: next.status });
      setLink(shareUrl(token));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const message = `Hola${project.client.name ? ` ${project.client.name.split(' ')[0]}` : ''}, te comparto el diseño de tu ${project.name.toLowerCase()} en 3D. Puedes girarlo, abrir las puertas, cambiar el color, ver el precio y aprobarlo aquí:\n${link}\n\n${workshop.name || ''}`.trim();

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="card pad stack" style={{ width: 'min(560px, 100%)', maxHeight: '88vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div className="row"><h2 className="grow">Enlace 3D para el cliente</h2><button className="iconbtn" onClick={onClose}>✕</button></div>
        {!cloudEnabled ? (
          <div className="alert aviso">Para crear enlaces hay que conectar la nube (Supabase). Sigue los pasos del archivo LEEME.md.</div>
        ) : (
          <>
            <p className="muted" style={{ margin: 0 }}>Tu cliente abre el enlace en el celular, gira el mueble, lo ve en su espacio con la cámara, elige color y gama, y lo aprueba. <b>Nunca ve tus costos ni tu ganancia.</b></p>
            <div>
              <div className="small muted" style={{ fontWeight: 700, marginBottom: 6 }}>Colores alternativos que le quieres ofrecer (hasta 5)</div>
              <div className="colorgrid">
                {catalog.boards.filter((b) => !currentFronts.has(b.id)).map((b) => (
                  <button key={b.id} className={`colorpick ${colors.includes(b.id) ? 'on' : ''}`} onClick={() => toggle(b.id)} title={`${b.brand} ${b.name}`}>
                    <span className="swatch" style={{ background: b.color }} />
                    <span className="small">{b.name}<span className="muted"> · {b.brand}</span></span>
                  </button>
                ))}
              </div>
            </div>
            {approved && <div className="alert aviso">El cliente ya aprobó este proyecto. Si actualizas el enlace, tendrá que aprobarlo de nuevo.</div>}
            {error && <div className="alert error">{error}</div>}
            <button className="btn primary block" disabled={busy} onClick={create}>
              {!user ? 'Inicia sesión para crear el enlace' : busy ? 'Publicando…' : link ? 'Actualizar enlace con los cambios' : 'Crear enlace'}
            </button>
            {link && (
              <div className="card pad stack" style={{ boxShadow: 'none', background: 'var(--surface-2)' }}>
                <div className="row">
                  <input className="input grow mono small" readOnly value={link} onFocus={(e) => e.target.select()} />
                  <button className="btn" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? '¡Copiado!' : 'Copiar'}</button>
                </div>
                <div className="row">
                  <button className="btn whatsapp grow" disabled={!project.client.phone} onClick={() => openWhatsApp(project.client.phone, message)}>Enviar al cliente por WhatsApp</button>
                  <a className="btn" href={link} target="_blank" rel="noreferrer">Ver como cliente</a>
                </div>
                {!project.client.phone && <span className="small muted">Escribe el WhatsApp del cliente en la pestaña Presupuesto para enviarlo directo.</span>}
              </div>
            )}
            <p className="small muted" style={{ margin: 0 }}>Precio que verá hoy en la gama recomendada: <b>{formatMoney(buildSnapshot(project, catalog, workshop, []).options[0].totals[project.tier], catalog.settings.currency)}</b></p>
          </>
        )}
      </div>
    </div>
  );
}
