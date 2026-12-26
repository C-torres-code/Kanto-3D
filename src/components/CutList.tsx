import { useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { assemblySteps, edgeLabel, machineParams, sheetCount, sheetsLabel, smallPieces, type Project, type ProjectResult } from '../engine';
import { centerCsv, downloadText } from '../lib/cutExport';
import { cutListText, materialName, openWhatsApp } from '../lib/whatsapp';
import { useCatalog, useStore } from '../store';

export function CutList({ project, result }: { project: Project; result: ProjectResult }) {
  const catalog = useCatalog();
  const workshop = useStore((s) => s.workshop);
  const [supplier, setSupplier] = useState(() => localStorage.getItem('kanto-supplier') ?? '');
  const [copied, setCopied] = useState(false);
  const [printing, setPrinting] = useState<'etiquetas' | 'guia' | 'proveedor'>('etiquetas');
  const print = (what: 'etiquetas' | 'guia' | 'proveedor') => {
    flushSync(() => setPrinting(what));
    // se imprime solo la hoja (fuera de los paneles con scroll, para que salgan todas las páginas)
    document.body.classList.add('print-portal-on');
    window.print();
    document.body.classList.remove('print-portal-on');
  };
  const text = cutListText(project, result, catalog, workshop);
  const small = smallPieces(result.cutPieces, catalog.settings);
  const mpc = machineParams(catalog.settings, 'centro');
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
        <button className="btn" onClick={() => print('proveedor')}>🖨 Imprimir lista de cortes para el proveedor</button>
        <button className="btn" title="Lista de piezas para el centro de corte del distribuidor: se abre en Excel. Trae medidas terminadas y de corte, veta y cantos"
          onClick={() => downloadText(`Despiece ${project.name.replace(/[^\p{L}\p{N} _.-]/gu, '')}.csv`, centerCsv(result, catalog))}>⬇ Exportar para centro de corte (Excel)</button>
        {catalog.settings.machine === 'centro' && small.length > 0 && <p className="small muted" style={{ margin: 0 }}>⚠ {small.length} pieza{small.length > 1 ? 's' : ''} por debajo de la medida mínima del centro de corte ({mpc.minLength}×{mpc.minWidth} mm): {small.slice(0, 4).map((c) => `${c.name} ${c.length}×${c.width}`).join(', ')}{small.length > 4 ? '…' : ''}. Pregunta si te las cortan.</p>}
      </div>

      <table className="tbl">
        <thead><tr><th>Pieza</th><th>Cant</th><th>Largo</th><th>Ancho</th><th>Canto</th></tr></thead>
        <tbody>
          {[...byMat.entries()].map(([matId, pieces]) => (
            <Group key={matId} title={materialName(catalog, matId)} pieces={pieces} />
          ))}
        </tbody>
      </table>
      <p className="muted small">Largo = sentido de la veta. Canto: L = lados largos, A = lados anchos; en mm = canto de una pieza en L o con forma.</p>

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
          {edgeRows(result).map(([label, v]) => <tr key={label}><td>{label} (incluye {catalog.settings.edgeExtraPercent}% extra)</td><td className="n">{v} m</td></tr>)}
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

      {createPortal(printing === 'etiquetas' ? <Labels project={project} result={result} /> : printing === 'proveedor' ? <SupplierPrint project={project} result={result} /> : <GuidePrint project={project} result={result} />, document.body)}
    </div>
  );
}

/** Lista de cortes para el proveedor: una tabla por material con medidas, cantos y veta */
function SupplierPrint({ project, result }: { project: Project; result: ProjectResult }) {
  const catalog = useCatalog();
  const workshop = useStore((s) => s.workshop);
  const s = catalog.settings;
  const byMat = new Map<string, typeof result.cutPieces>();
  for (const cp of result.cutPieces) byMat.set(cp.materialId, [...(byMat.get(cp.materialId) ?? []), cp]);
  const mark = (on: boolean) => (on ? '■' : '');
  let n = 0;
  return (
    <div className="print-only print-portal doc supplier-print">
      <div className="doc-h">
        <div>
          <h1 style={{ margin: 0 }}>Pedido de corte</h1>
          <div>{project.name}{project.client?.name ? ` · ${project.client.name}` : ''}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <b>{workshop.name || 'Kanto 3D'}</b>
          {workshop.phone && <div>Tel. {workshop.phone}</div>}
          {workshop.city && <div>{workshop.city}</div>}
          <div>{new Date().toLocaleDateString('es-CO')}</div>
        </div>
      </div>
      <p style={{ fontSize: 12, margin: '6px 0 10px' }}>
        Medidas en milímetros, ya descontado el canto. Largo = sentido de la veta. {(s.machine ?? 'escuadradora') === 'cnc' ? `Fresa de ${machineParams(s).kerf} mm` : `Disco de ${machineParams(s).kerf} mm`}.
        Canto: ■ en el lado que lleva (L1 y L2 = lados largos, A1 y A2 = lados anchos).
      </p>
      {[...byMat.entries()].map(([matId, pieces]) => {
        const board = catalog.boards.find((b) => b.id === matId);
        const plan = result.plans.find((p) => p.materialId === matId);
        const isBack = pieces[0]?.materialKind === 'back';
        const grain = !!board?.grain;
        const locked = (front?: boolean) => grain && ((project.grainMode ?? 'todo') === 'todo' || !!front);
        const total = pieces.reduce((t, p) => t + p.qty, 0);
        return (
          <section key={matId} className="sup-mat">
            <h2>{materialName(catalog, matId)}</h2>
            <div style={{ fontSize: 12, marginBottom: 4 }}>
              {plan ? sheetsLabel(sheetCount(plan)) : ''}{board ? ` de ${board.sheetLength} × ${board.sheetWidth} mm` : ''}{plan?.sheets.some((x) => x.half) ? (() => { const h = plan.sheets.find((x) => x.half)!; return ` (la media hoja de ${h.sheetLength} × ${h.sheetWidth} mm)`; })() : ''}
              {grain ? ` · con veta ${(board!.grainDir ?? 'largo') === 'largo' ? 'a lo largo' : 'a lo ancho'} de la hoja` : isBack ? '' : ' · sin veta (se pueden girar)'}
              {` · ${total} piezas`}
            </div>
            <table>
              <thead><tr><th>#</th><th>Mueble</th><th>Pieza</th><th>Cant</th><th>Largo</th><th>Ancho</th><th>L1</th><th>L2</th><th>A1</th><th>A2</th>{grain && <th>Veta</th>}</tr></thead>
              <tbody>
                {pieces.map((p) => (
                  <tr key={p.key}>
                    <td>{++n}</td><td>{p.moduleName}</td><td>{p.name}</td><td style={{ textAlign: 'center' }}>{p.qty}</td>
                    <td style={{ textAlign: 'right' }}><b>{p.length}</b></td><td style={{ textAlign: 'right' }}><b>{p.width}</b></td>
                    <td style={{ textAlign: 'center' }}>{mark(p.edges.l1)}</td><td style={{ textAlign: 'center' }}>{mark(p.edges.l2)}</td>
                    <td style={{ textAlign: 'center' }}>{mark(p.edges.a1)}</td><td style={{ textAlign: 'center' }}>{mark(p.edges.a2)}</td>
                    {grain && <td style={{ textAlign: 'center' }}>{locked(p.front) ? 'Respetar' : 'Libre'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
      <table style={{ marginTop: 10 }}>
        <tbody>
          <tr><td>Total de piezas</td><td style={{ textAlign: 'right' }}>{result.pieceCount}</td></tr>
          {edgeRows(result).map(([label, v]) => <tr key={label}><td>{label} (incluye {s.edgeExtraPercent}% extra)</td><td style={{ textAlign: 'right' }}>{v} m</td></tr>)}
        </tbody>
      </table>
      <p style={{ fontSize: 11, color: '#555', marginTop: 16 }}>Recibido por: ______________________ &nbsp;&nbsp; Fecha de entrega: ______________</p>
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
    ...edgeRows(result).map(([label, v]) => [`${label} (m)`, v] as [string, number]),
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
              <tbody>{pieces.map((p) => <tr key={p.key}><td>{p.name}</td><td>{p.qty}</td><td>{p.length}</td><td>{p.width}</td><td>{edgeLabel(p.edges, p.edgeMm, p.edgeType)}</td><td>{materialName(catalog, p.materialId)}</td></tr>)}</tbody>
            </table>
            <ol className="steps">{assemblySteps(m, result.partsByModule[m.id] ?? []).map((st, i) => <li key={i}><b>{st.title}.</b> {st.detail}</li>)}</ol>
          </section>
        );
      })}
      <p style={{ fontSize: 11, color: '#555' }}>Largo = sentido de la veta. Canto: L = lados largos, A = lados anchos; en mm = canto de una pieza en L o con forma. Medidas en milímetros.</p>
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
      labels.push({ code: String(n++).padStart(3, '0'), name: p.name, module: p.moduleName, size: `${p.length} × ${p.width}`, edge: edgeLabel(p.edges, p.edgeMm, p.edgeType), mat: materialName(catalog, p.materialId) });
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

/** filas de cubrecanto: una por tipo que se usa */
function edgeRows(result: ProjectResult): [string, number][] {
  const e = result.edgeByType;
  if (e.flexible > 0 && e.rigido > 0) return [['Cubrecanto flexible 1 mm', e.flexible], ['Cubrecanto rígido 3 mm', e.rigido]];
  return [[e.rigido > 0 ? 'Cubrecanto rígido 3 mm' : 'Cubrecanto flexible 1 mm', result.edgeMeters]];
}
