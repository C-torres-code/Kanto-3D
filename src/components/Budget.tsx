import { contactLine, idLines, termLines } from '../lib/workshop-info';
import { findBoard, formatMoney, TIERS, TIER_DESCRIPTIONS, TIER_LABELS, type Project, type ProjectResult, type ProjectStatus, type Tier } from '../engine';
import { useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { budgetText, openWhatsApp } from '../lib/whatsapp';
import { NumField } from './fields';
import { ShareDialog } from './ShareDialog';
import { GrainOptions } from './GrainOptions';
import { STATUS_LABEL } from '../pages/Projects';
import { useCatalog, useStore } from '../store';

export function Budget({ project, result }: { project: Project; result: ProjectResult }) {
  const update = useStore((s) => s.updateProject);
  const workshop = useStore((s) => s.workshop);
  const catalog = useCatalog();
  const cur = catalog.settings.currency;
  const tier = project.tier;
  const b = result.budgets[tier];
  const [shareOpen, setShareOpen] = useState(false);
  const [printing, setPrinting] = useState(false);
  const printBudget = () => {
    // la cotización se imprime fuera de los paneles con scroll (si no, sale la hoja en blanco)
    flushSync(() => setPrinting(true));
    document.body.classList.add('print-portal-on');
    window.print();
    document.body.classList.remove('print-portal-on');
    setPrinting(false);
  };
  const cr = project.clientResponse;
  const setClient = (patch: Partial<Project['client']>) => update(project.id, { client: { ...project.client, ...patch } });

  const send = () => {
    openWhatsApp(project.client.phone, budgetText(project, result, tier, workshop, catalog));
    if (project.status === 'borrador') update(project.id, { status: 'enviado' });
  };

  return (
    <div className="stack">
      {cr && (
        <div className={`alert ${cr.action === 'aprobar' ? 'ok' : 'aviso'}`}>
          <span>{cr.action === 'aprobar' ? '✅' : '✏️'}</span>
          <div>
            <b>{cr.action === 'aprobar' ? `${cr.name || 'El cliente'} aprobó el presupuesto` : `${cr.name || 'El cliente'} pidió cambios`}</b>
            <div className="small">
              {TIER_LABELS[cr.tier]} · {cr.frontBoardId ? `color ${findBoard(catalog, cr.frontBoardId).name}` : 'color como lo diseñaste'} · {formatMoney(cr.total, cur)}
              {cr.at && ` · ${new Date(cr.at).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}`}
            </div>
            {cr.comment && <div style={{ marginTop: 4 }}>“{cr.comment}”</div>}
          </div>
        </div>
      )}
      <div className="grid2">
        <label className="field"><span>Cliente</span><input className="input" value={project.client.name} onChange={(e) => setClient({ name: e.target.value })} placeholder="Nombre" /></label>
        <label className="field"><span>WhatsApp del cliente</span><input className="input" inputMode="tel" value={project.client.phone} onChange={(e) => setClient({ phone: e.target.value })} placeholder="300 123 4567" /></label>
      </div>

      <div>
        <div className="muted small" style={{ fontWeight: 700, marginBottom: 6 }}>Ofrece 4 opciones al cliente</div>
        <div className="tiers">
          {TIERS.map((t) => (
            <button key={t} className={`tier ${t === tier ? 'on' : ''}`} style={{ textAlign: 'left' }} onClick={() => update(project.id, { tier: t })}>
              <span className="small muted" style={{ fontWeight: 700 }}>{TIER_LABELS[t]}</span>
              <b className="mono">{formatMoney(result.budgets[t].total, cur)}</b>
              <span className="small muted">{TIER_DESCRIPTIONS[t]}</span>
            </button>
          ))}
        </div>
      </div>

      <GrainOptions project={project} result={result} />

      <div className="stack" style={{ gap: 6 }}>
        <label className="field"><span>Mano de obra de este proyecto</span>
          <select className="input" value={project.laborMode ?? 'porcentaje'} onChange={(e) => update(project.id, { laborMode: e.target.value as Project['laborMode'] })}>
            <option value="porcentaje">% sobre materiales ({catalog.prices.laborPercent}%)</option>
            <option value="metro">Por metro lineal ({formatMoney(catalog.prices.laborPerMeter ?? 0, cur)}/m)</option>
            <option value="fijo">Valor fijo que yo escribo</option>
          </select>
        </label>
        {project.laborMode === 'fijo'
          ? <NumField label="Valor de la mano de obra" value={project.laborValue ?? 0} max={1000000000} onChange={(v) => update(project.id, { laborValue: v as number })} />
          : project.laborMode === 'metro'
            ? <span className="small muted">{result.finishes.linearMeters} m lineales (suma el ancho de todos los muebles: bajos, aéreos y torres)</span>
            : null}
      </div>

      <div className="total">
        <span className="muted" style={{ fontWeight: 700 }}>Precio al cliente</span>
        <b className="mono">{formatMoney(b.total, cur)}</b>
      </div>
      <div className="row small muted" style={{ marginTop: -8 }}>
        <span className="grow">Anticipo {catalog.settings.depositPercent}%: <b className="mono">{formatMoney(b.deposit, cur)}</b></span>
        <span>Entrega {catalog.settings.deliveryDays} días</span>
      </div>

      <button className="btn whatsapp block" disabled={!project.client.phone} onClick={send}>Enviar presupuesto por WhatsApp</button>
      <div className="row">
        <button className="btn grow" onClick={printBudget}>Descargar PDF / imprimir</button>
        <button className="btn grow" onClick={() => setShareOpen(true)}>{project.share ? 'Enlace 3D cliente ✓' : 'Enlace 3D cliente'} <span className="badge accent">Pro</span></button>
      </div>

      <label className="field">
        <span>Estado del proyecto</span>
        <select className="input" value={project.status} onChange={(e) => update(project.id, { status: e.target.value as ProjectStatus })}>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>

      <details className="card pad" style={{ boxShadow: 'none' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Tus costos y tu ganancia <span className="muted small">(el cliente no lo ve)</span></summary>
        <table className="tbl" style={{ marginTop: 10 }}>
          <tbody>
            {b.lines.map((l) => (
              <tr key={l.label}><td>{l.label}<div className="muted small mono">{l.qty} {l.unit} × {formatMoney(l.unitPrice, cur)}</div></td><td className="n">{formatMoney(l.total, cur)}</td></tr>
            ))}
            <tr><td><b>Materiales</b></td><td className="n"><b>{formatMoney(b.materials, cur)}</b></td></tr>
            <tr><td>Mano de obra y ganancia</td><td className="n">{formatMoney(b.labor, cur)}</td></tr>
            {b.extras > 0 && <tr><td>Extras (transporte, instalación)</td><td className="n">{formatMoney(b.extras, cur)}</td></tr>}
          </tbody>
        </table>
      </details>

      {printing && createPortal(<PrintDoc project={project} result={result} tier={tier} />, document.body)}
      {shareOpen && <ShareDialog project={project} onClose={() => setShareOpen(false)} />}
    </div>
  );
}

function PrintDoc({ project, result, tier }: { project: Project; result: ProjectResult; tier: Tier }) {
  const workshop = useStore((s) => s.workshop);
  const catalog = useCatalog();
  const s = catalog.settings;
  const b = result.budgets[tier];
  const today = new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' });
  return (
    <div className="print-only print-portal doc">
      <div className="doc-h">
        <div>
          {workshop.logoDataUrl && <img src={workshop.logoDataUrl} alt="" style={{ height: 48, marginBottom: 6 }} />}
          <h1>{workshop.name || 'Carpintería'}</h1>
          <div>{contactLine(workshop)}</div>
          {idLines(workshop).length > 0 && <div style={{ fontSize: 12 }}>{idLines(workshop).map((l) => `${l.label}: ${l.value}`).join(' · ')}</div>}
        </div>
        <div style={{ textAlign: 'right' }}>
          <b>PRESUPUESTO</b>
          <div>{today}</div>
          <div>Válido por {s.validityDays} días</div>
        </div>
      </div>
      <p><b>Cliente:</b> {project.client.name || '—'} &nbsp; <b>Proyecto:</b> {project.name}</p>
      <table>
        <thead><tr><th>#</th><th>Mueble</th><th>Medidas (mm)</th><th>Color</th></tr></thead>
        <tbody>
          {project.modules.map((m, i) => (
            <tr key={m.id}><td>{i + 1}</td><td>{m.name}</td><td>{m.width} × {m.height} × {m.depth}</td><td>{findBoard(catalog, m.frontBoardId ?? m.boardId).name}</td></tr>
          ))}
        </tbody>
      </table>
      <p>Gama <b>{TIER_LABELS[tier]}</b>: {TIER_DESCRIPTIONS[tier]}. Incluye melamina con cubrecanto, herrajes, fabricación e instalación.</p>
      <h1 style={{ textAlign: 'right' }}>Total: {formatMoney(b.total, s.currency)}</h1>
      <p style={{ textAlign: 'right' }}>Anticipo ({s.depositPercent}%): {formatMoney(b.deposit, s.currency)} · Entrega: {s.deliveryDays} días hábiles desde el anticipo</p>
      {termLines(workshop).map((l) => <p key={l.label} style={{ margin: '6px 0' }}><b>{l.label}:</b> {l.value}</p>)}
    </div>
  );
}
