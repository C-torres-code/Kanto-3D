import { useState } from 'react';
import { assemblySteps, edgeLabel, type Project, type ProjectResult } from '../engine';
import { cutListText, materialName, openWhatsApp } from '../lib/whatsapp';
import { useCatalog, useStore } from '../store';

export function CutList({ project, result }: { project: Project; result: ProjectResult }) {
  const catalog = useCatalog();
  const workshop = useStore((s) => s.workshop);
  const [supplier, setSupplier] = useState(() => localStorage.getItem('kanto-supplier') ?? '');
  const [copied, setCopied] = useState(false);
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
        <button className="btn sm" onClick={() => window.print()}>🏷 Imprimir etiquetas</button>
      </div>
      <table className="tbl">
        <tbody>
          {hw.hinges > 0 && <tr><td>Bisagras de cazoleta 35 mm</td><td className="n">{hw.hinges}</td></tr>}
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

      <h3>Guía de armado</h3>
      {project.modules.filter((m) => m.kind !== 'electro').map((m) => (
        <details key={m.id} className="card pad" style={{ boxShadow: 'none' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{m.name} <span className="muted small mono">{m.width}×{m.height}×{m.depth}</span></summary>
          <ol className="steps">
            {assemblySteps(m, result.partsByModule[m.id] ?? []).map((st, i) => <li key={i}><b>{st.title}.</b> {st.detail}</li>)}
          </ol>
        </details>
      ))}

      <Labels project={project} result={result} />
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
    <div className="print-only labels">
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
