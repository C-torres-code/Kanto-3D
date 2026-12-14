import { useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { assemblySteps, edgeLabel, findBoard, type Project, type ProjectResult } from '../engine';
import { cutListText, materialName, openWhatsApp } from '../lib/whatsapp';
import { useCatalog, useStore } from '../store';

export function CutList({ project, result }: { project: Project; result: ProjectResult }) {
  const catalog = useCatalog();
  const workshop = useStore((s) => s.workshop);
  const [supplier, setSupplier] = useState(() => localStorage.getItem('kanto-supplier') ?? '');
  const [copied, setCopied] = useState(false);
  const [printing, setPrinting] = useState<'etiquetas' | 'guia'>('etiquetas');
  const update = useStore((s) => s.updateProject);
  const print = (what: 'etiquetas' | 'guia') => {
    flushSync(() => setPrinting(what));
    // se imprime solo la hoja (fuera de los paneles con scroll, para que salgan todas las páginas)
    document.body.classList.add('print-portal-on');
    window.print();
    document.body.classList.remove('print-portal-on');
  };
  // ¿alguna melamina del proyecto tiene veta?
  const grainBoards = [...new Set(result.cutPieces.filter((c) => c.materialKind === 'board').map((c) => c.materialId))]
    .map((id) => findBoard(catalog, id)).filter((b) => b.grain);
  const text = cutListText(project, result, catalog, workshop);
  const hw = result.hardware;

  const byMat = new Map<string, typeof result.cutPieces>();
  for (const cp of result.cutPieces) byMat.set(cp.materialId, [...(byMat.get(cp.materialId) ?? []), cp]);

  return (
    <div className="stack">
      <div className="card pad stack" style={{ boxShadow: 'none' }}>
        <b>Enviar lista de cortes a tu proveedor</b>
        <div className="row">
          <input className="input" placeholder="WhatsApp del proveedor" value={supplier} onChange={(e) => { setSupplier(e.target.value); localStorage.setItem('kanto-supplier', e.target.value); }} />
        </div>
        <div className="row">
          <button className="btn whatsapp grow" disabled={!supplier} onClick={() => openWhatsApp(supplier, text)}>Enviar por WhatsApp</button>
          <button className="btn" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? '¡Copiada!' : 'Copiar'}</button>
        </div>
      </div>

      {grainBoards.length > 0 && (
        <div className="card pad stack" style={{ boxShadow: 'none', gap: 6 }}>
          <b>Sentido de la veta</b>
          <div className="seg" style={{ alignSelf: 'flex-start' }}>
            <button className={(project.grainMode ?? 'todo') === 'todo' ? 'on' : ''} onClick={() => update(project.id, { grainMode: 'todo' })}>Todo el mueble</button>
            <button className={project.grainMode === 'frentes' ? 'on' : ''} onClick={() => update(project.id, { grainMode: 'frentes' })}>Solo los frentes</button>
          </div>
          <span className="muted small">
            {project.grainMode === 'frentes'
              ? 'Puertas y frentes de cajón siguen la veta; las piezas de adentro se pueden girar para aprovechar mejor la hoja.'
              : 'Todas las piezas siguen la veta: el mueble se ve parejo, pero se aprovecha menos la hoja.'}
            {' '}Veta de la hoja: {grainBoards.map((b) => `${b.name} (${(b.grainDir ?? 'largo') === 'largo' ? 'a lo largo' : 'a lo ancho'})`).join(', ')}.
          </span>
        </div>
      )}

      <table className="tbl">
        <thead><tr><th>Pieza</th><th>Cant</th><th>Largo</th><th>Ancho</th><th>Canto</th></tr></thead>
        <tbody>
          {[...byMat.entries()].map(([matId, pieces]) => (
            <Group key={matId} title={materialName(catalog, matId)} pieces={pieces} />
          ))}
        </tbody>
      </table>
      <p className="muted small">Largo = sentido de la veta. Canto: L = lados largos, A = lados anchos.</p>

      <div className="row">
        <h3 className="grow">Lista de compras de herrajes</h3>
        <button className="btn sm" onClick={() => print('etiquetas')}>🏷 Imprimir etiquetas</button>
      </div>
      <table className="tbl">
        <tbody>
          {hw.hinges > 0 && <tr><td>Bisagras de cazoleta 35 mm</td><td className="n">{hw.hinges}</td></tr>}
          {hw.cornerHinges > 0 && <tr><td>Bisagras esquineras (puertas del esquinero en L)</td><td className="n">{hw.cornerHinges}</td></tr>}
          {Object.entries(hw.slideLengths).map(([len, n]) => <tr key={len}><td>Correderas {len} mm (pares)</td><td className="n">{n}</td></tr>)}
          {hw.gasPistons > 0 && <tr><td>Gatos hidráulicos (pistones)</td><td className="n">{hw.gasPistons}</td></tr>}
          {hw.slidingDoors > 0 && <tr><td>Kits de puerta corrediza (ruedas y guías)</td><td className="n">{hw.slidingDoors}</td></tr>}
          {hw.slidingRail > 0 && <tr><td>Riel de corrediza</td><td className="n">{Math.ceil(hw.slidingRail * 10) / 10} m</td></tr>}
          {hw.handles > 0 && <tr><td>Tiradores</td><td className="n">{hw.handles}</td></tr>}
          {hw.shelfSupports > 0 && <tr><td>Soportes de estante</td><td className="n">{hw.shelfSupports}</td></tr>}
          {hw.legs > 0 && <tr><td>Patas niveladoras</td><td className="n">{hw.legs}</td></tr>}
          {hw.rails > 0 && <tr><td>Tubo de colgar con soportes</td><td className="n">{Math.ceil(hw.rails * 10) / 10} m</td></tr>}
          {hw.glassArea > 0 && <tr><td>Puertas de vidrio con marco de aluminio</td><td className="n">{Math.ceil(hw.glassArea * 100) / 100} m²</td></tr>}
          {result.finishes.ledMeters > 0 && <tr><td>Cinta LED + fuente</td><td className="n">{result.finishes.ledMeters} m</td></tr>}
          {result.finishes.countertopMeters > 0 && <tr><td>Mesón (metro lineal)</td><td className="n">{result.finishes.countertopMeters} m</td></tr>}
          <tr><td>Tornillos 4×50 y 4×16 (aprox.)</td><td className="n">{hw.screws}</td></tr>
          <tr><td>Cubrecanto (incluye {catalog.settings.edgeExtraPercent}% extra)</td><td className="n">{result.edgeMeters} m</td></tr>
        </tbody>
      </table>

      <div className="row">
        <h3 className="grow">Guía de armado</h3>
        <button className="btn sm" onClick={() => print('guia')}>🖨 Imprimir guía de armado</button>
      </div>
      {project.modules.filter((m) => m.kind !== 'electro').map((m) => (
        <details key={m.id} className="card pad" style={{ boxShadow: 'none' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{m.name} <span className="muted small mono">{m.width}×{m.height}×{m.depth}</span></summary>
          <ol className="steps">
            {assemblySteps(m, result.partsByModule[m.id] ?? []).map((st, i) => <li key={i}><b>{st.title}.</b> {st.detail}</li>)}
          </ol>
        </details>
      ))}

      {createPortal(printing === 'etiquetas' ? <Labels project={project} result={result} /> : <GuidePrint project={project} result={result} />, document.body)}
    </div>
  );
}

/** Guía de armado completa para imprimir: herrajes y, por cada mueble, sus piezas y pasos */
function GuidePrint({ project, result }: { project: Project; result: ProjectResult }) {
  const catalog = useCatalog();
  const workshop = useStore((s) => s.workshop);
  const hw = result.hardware;
  const mods = project.modules.filter((m) => m.kind !== 'electro');
  const hwRows: [string, string | number][] = [
    ['Bisagras de cazoleta 35 mm', hw.hinges],
    ['Bisagras esquineras', hw.cornerHinges],
    ...Object.entries(hw.slideLengths).map(([len, n]) => [`Correderas ${len} mm (pares)`, n] as [string, number]),
    ['Gatos hidráulicos (pistones)', hw.gasPistons],
    ['Kits de puerta corrediza', hw.slidingDoors],
    ['Riel de corrediza (m)', hw.slidingRail > 0 ? Math.ceil(hw.slidingRail * 10) / 10 : 0],
    ['Tiradores', hw.handles],
    ['Soportes de estante', hw.shelfSupports],
    ['Patas niveladoras', hw.legs],
    ['Tubo de colgar (m)', hw.rails > 0 ? Math.ceil(hw.rails * 10) / 10 : 0],
    ['Tornillos (aprox.)', hw.screws],
    ['Cubrecanto (m)', result.edgeMeters],
  ];
  return (
    <div className="print-only print-portal doc guide-print">
      <div className="doc-h">
        <div><h1 style={{ margin: 0 }}>Guía de armado</h1><div>{project.name}{project.client?.name ? ` · ${project.client.name}` : ''}</div></div>
        <div style={{ textAlign: 'right' }}><b>{workshop.name || 'Kanto 3D'}</b><div>{new Date().toLocaleDateString('es-CO')}</div><div>{mods.length} mueble(s) · {result.pieceCount} piezas</div></div>
      </div>
      <h2>Herrajes que necesitas</h2>
      <table><tbody>{hwRows.filter(([, v]) => Number(v) > 0).map(([k, v]) => <tr key={k}><td>{k}</td><td style={{ textAlign: 'right' }}>{v}</td></tr>)}</tbody></table>
      {mods.map((m, idx) => {
        const pieces = result.cutPieces.filter((c) => c.key.startsWith(`${m.id}|`));
        return (
          <section key={m.id} className="guide-mod">
            <h2>{idx + 1}. {m.name} <span style={{ fontWeight: 400, fontSize: 13 }}>{m.width} × {m.height} × {m.depth} mm{m.corner ? ` · en L, ${m.corner.length} mm en la otra pared` : ''}</span></h2>
            <table>
              <thead><tr><th>Pieza</th><th>Cant</th><th>Largo</th><th>Ancho</th><th>Canto</th><th>Material</th></tr></thead>
              <tbody>{pieces.map((p) => <tr key={p.key}><td>{p.name}</td><td>{p.qty}</td><td>{p.length}</td><td>{p.width}</td><td>{edgeLabel(p.edges)}</td><td>{materialName(catalog, p.materialId)}</td></tr>)}</tbody>
            </table>
            <ol className="steps">{assemblySteps(m, result.partsByModule[m.id] ?? []).map((st, i) => <li key={i}><b>{st.title}.</b> {st.detail}</li>)}</ol>
          </section>
        );
      })}
      <p style={{ fontSize: 11, color: '#555' }}>Largo = sentido de la veta. Canto: L = lados largos, A = lados anchos. Medidas en milímetros.</p>
    </div>
  );
}

/** Etiquetas para pegar en cada pieza (hoja A4, 3 × 8) */
function Labels({ project, result }: { project: Project; result: ProjectResult }) {
  const catalog = useCatalog();
  const labels: { code: string; name: string; module: string; size: string; edge: string; mat: string }[] = [];
  let n = 1;
  for (const p of result.cutPieces) {
    for (let i = 0; i < p.qty; i++) {
      labels.push({ code: String(n++).padStart(3, '0'), name: p.name, module: p.moduleName, size: `${p.length} × ${p.width}`, edge: edgeLabel(p.edges), mat: materialName(catalog, p.materialId) });
    }
  }
  return (
    <div className="print-only print-portal labels">
      {labels.map((l) => (
        <div key={l.code} className="label">
          <div className="label-h"><b>#{l.code}</b><span>{project.name}</span></div>
          <div className="label-name">{l.name}</div>
          <div className="label-size">{l.size} mm</div>
          <div className="label-f">{l.module} · canto {l.edge}</div>
          <div className="label-f">{l.mat}</div>
        </div>
      ))}
    </div>
  );
}

function Group({ title, pieces }: { title: string; pieces: ProjectResult['cutPieces'] }) {
  let lastModule = '';
  return (
    <>
      <tr className="group"><td colSpan={5}>{title}</td></tr>
      {pieces.map((p) => {
        const showModule = p.moduleName !== lastModule;
        lastModule = p.moduleName;
        return (
          <tr key={p.key}>
            <td>{p.name}{showModule && <div className="muted small">{p.moduleName}</div>}</td>
            <td className="n">{p.qty}</td>
            <td className="n">{p.length}</td>
            <td className="n">{p.width}</td>
            <td className="small">{edgeLabel(p.edges)}</td>
          </tr>
        );
      })}
    </>
  );
}
