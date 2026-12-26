import { lazy, Suspense, useMemo, useState } from 'react';
import { ARViewer } from '../components/ARViewer';
import { Budget } from '../components/Budget';
import { ProjectorMode } from '../components/ProjectorMode';
import { TraceMode } from '../components/TraceMode';
import { CutList } from '../components/CutList';
import { CutPlan } from '../components/CutPlan';
import { Library } from '../components/Library';
import { RoomEditor } from '../components/RoomEditor';
import { ModuleEditor } from '../components/ModuleEditor';
import { Warnings } from '../components/Warnings';
import { COUNTERTOPS, computeProject, findBoard, formatSheets, sheetCount } from '../engine';
import type { LightMode } from '../components/Viewer3D';
import { useCatalog, useStore, type LibTab } from '../store';

// si el archivo del 3D no carga (versión vieja en caché), se recarga la página una vez
const Viewer3D = lazy(() => import('../components/Viewer3D').catch((e) => {
  const last = Number(sessionStorage.getItem('kanto-reload') ?? 0);
  if (Date.now() - last > 10_000) { sessionStorage.setItem('kanto-reload', String(Date.now())); window.location.reload(); }
  throw e;
}));

type RightTab = 'despiece' | 'corte' | 'presupuesto' | 'avisos';
type MobileTab = 'diseno' | 'vista' | 'datos';

/** Selector de luz Día / Tarde / Noche: oculto por ahora (cambiar a true para mostrarlo) */
const SHOW_LIGHT_MODES = false;

export function Editor({ projectId, open: openTab }: { projectId: string; open?: LibTab }) {
  const project = useStore((s) => s.projects.find((p) => p.id === projectId));
  const updateProject = useStore((s) => s.updateProject);
  const selectedId = useStore((s) => s.selectedModuleId);
  const select = useStore((s) => s.selectModule);
  const removeModule = useStore((s) => s.removeModule);
  const duplicateModule = useStore((s) => s.duplicateModule);
  const includeProject = useStore((s) => s.includeProject);
  const allProjects = useStore((s) => s.projects);
  const [incOpen, setIncOpen] = useState(false);
  // otros proyectos con muebles; primero los del mismo cliente
  const others = useMemo(() => {
    const me = allProjects.find((p) => p.id === projectId);
    const cn = me?.client?.name?.trim().toLowerCase();
    return allProjects.filter((p) => p.id !== projectId && p.modules.length > 0)
      .sort((a, b) => (+(b.client?.name?.trim().toLowerCase() === cn && !!cn)) - (+(a.client?.name?.trim().toLowerCase() === cn && !!cn)));
  }, [allProjects, projectId]);
  const go = useStore((s) => s.go);
  const catalog = useCatalog();
  const [libOpen, setLibOpen] = useState(() => !!openTab || (!!project && project.modules.length === 0));
  const [tab, setTab] = useState<RightTab>('presupuesto');
  const [mtab, setMtab] = useState<MobileTab>('vista');
  const [open, setOpen] = useState(false);
  const [openIds, setOpenIds] = useState<string[]>([]); // puertas abiertas una por una
  // al abrir una corrediza se cierran las que van por su mismo riel (no pueden quedar una encima de otra)
  const toggleGroup = (gid: string, close: string[] = []) => setOpenIds((ids) => (ids.includes(gid) ? ids.filter((x) => x !== gid && !close.includes(x)) : [...ids.filter((x) => !close.includes(x)), gid]));
  /** Medidas: 0 apagadas, 1 normales, 2 todas (con las internas) */
  const [dimsMode, setDimsMode] = useState<0 | 1 | 2>(1);
  const dims = dimsMode > 0;
  const moreDims = dimsMode === 2;
  const updateModule = useStore((s) => s.updateModule);
  const [ar, setAr] = useState(false);
  const [light, setLight] = useState<LightMode>('dia');
  const [xray, setXray] = useState(false);
  const [explode, setExplode] = useState(false);
  const [refBig, setRefBig] = useState(false);
  const [trace, setTrace] = useState(false);
  const [projector, setProjector] = useState(false);
  // paneles desplegables (se recuerda en este equipo)
  const [leftOpen, setLeftOpen] = useState(() => localStorage.getItem('kanto-left') !== '0');
  const [rightOpen, setRightOpen] = useState(() => localStorage.getItem('kanto-right') !== '0');
  const toggleLeft = () => setLeftOpen((v) => { try { localStorage.setItem('kanto-left', v ? '0' : '1'); } catch { /* */ } return !v; });
  const toggleRight = () => setRightOpen((v) => { try { localStorage.setItem('kanto-right', v ? '0' : '1'); } catch { /* */ } return !v; });

  const result = useMemo(
    () => (project ? computeProject(project, catalog) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project, catalog.boards, catalog.backs, catalog.prices, catalog.settings],
  );

  if (!project || !result) {
    return (
      <main className="page">
        <p>No encontramos este proyecto.</p>
        <button className="btn" onClick={() => go({ name: 'projects' })}>Volver</button>
      </main>
    );
  }

  const selected = project.modules.find((m) => m.id === selectedId) ?? null;
  const errors = result.warnings.filter((w) => w.level === 'error').length;
  const boardSheets = result.plans.filter((p) => p.kind === 'board').reduce((s, p) => s + sheetCount(p), 0);

  return (
    <>
      <div className={`editor ${leftOpen ? '' : 'hide-left'} ${rightOpen ? '' : 'hide-right'}`}>
        {/* Panel izquierdo: diseño */}
        <aside className={`panel ${mtab === 'diseno' ? 'show' : ''} ${leftOpen ? '' : 'collapsed'}`}>
          <div className="panel-h">
            <button className="iconbtn" onClick={() => go({ name: 'projects' })} title="Volver">←</button>
            <input className="input" value={project.name} onChange={(e) => updateProject(project.id, { name: e.target.value })} style={{ fontWeight: 700 }} />
          </div>
          <div className="pad stack">
            <div className="row">
              <h3 className="grow">Muebles</h3>
              <button className="btn sm" onClick={() => setIncOpen(!incOpen)} title="Trae los muebles de otro proyecto (del mismo cliente, por ejemplo) para cotizarlos y mandarlos a cortar juntos">⤵ Incluir proyecto</button>
              <button className="btn sm primary" onClick={() => setLibOpen(true)}>＋ Agregar</button>
            </div>
            {incOpen && (
              <div className="card pad stack" style={{ boxShadow: 'none', gap: 6 }}>
                <span className="small muted">Escoge el proyecto: sus muebles se copian a este, a la derecha de lo que ya hay. El otro proyecto queda igual.</span>
                {others.length === 0 && <span className="small muted">No hay otros proyectos con muebles.</span>}
                {others.map((o) => (
                  <button key={o.id} className="libitem" style={{ textAlign: 'left' }} onClick={() => {
                    if (!confirm(`¿Incluir los ${o.modules.length} muebles de "${o.name}" en este proyecto?`)) return;
                    includeProject(project.id, o.id);
                    setIncOpen(false);
                  }}>
                    <b>{o.name}</b>
                    <span className="muted small">{o.client?.name ? `${o.client.name} · ` : ''}{o.modules.length} mueble{o.modules.length === 1 ? '' : 's'}</span>
                  </button>
                ))}
              </div>
            )}
            {project.modules.length === 0 && (
              <button className="libitem" onClick={() => setLibOpen(true)} style={{ textAlign: 'left' }}>
                <b>Empieza tu diseño</b>
                <span className="muted small">Pon las medidas de las paredes y la app arma la cocina o el clóset, elige un diseño completo del catálogo o agrega muebles sueltos.</span>
              </button>
            )}
            <div className="mlist">
              {project.modules.map((m) => (
                <div key={m.id} className={`mitem ${m.id === selectedId ? 'sel' : ''}`} onClick={() => select(m.id === selectedId ? null : m.id)}>
                  <span className="swatch" style={{ background: findBoard(catalog, m.frontBoardId ?? m.boardId).color }} />
                  <div className="grow">
                    <div style={{ fontWeight: 700 }}>{m.name}</div>
                    <div className="muted small mono">{m.width} × {m.height} × {m.depth}</div>
                  </div>
                  <button className="iconbtn" title="Duplicar" onClick={(e) => { e.stopPropagation(); duplicateModule(project.id, m.id); }}>⧉</button>
                  <button className="iconbtn" title="Quitar" onClick={(e) => { e.stopPropagation(); removeModule(project.id, m.id); }}>✕</button>
                </div>
              ))}
            </div>
            {project.referenceImage && (
              <div className="card" style={{ boxShadow: 'none', padding: 8 }}>
                <div className="row small" style={{ marginBottom: 6 }}>
                  <b className="grow">Foto de referencia</b>
                  <button className="iconbtn" title="Ver grande" onClick={() => setRefBig(true)}>⤢</button>
                  <button className="iconbtn" title="Quitar" onClick={() => { if (confirm('¿Quitar la foto de referencia?')) updateProject(project.id, { referenceImage: undefined }); }}>✕</button>
                </div>
                <img src={project.referenceImage} alt="Referencia" style={{ width: '100%', borderRadius: 8, cursor: 'zoom-in' }} onClick={() => setRefBig(true)} />
              </div>
            )}
            {project.modules.some((m) => m.extras?.countertop) && (
              <label className="field">
                <span>Mesón</span>
                <select className="input" value={project.countertopColor ?? COUNTERTOPS[0].id} onChange={(e) => updateProject(project.id, { countertopColor: e.target.value })}>
                  {COUNTERTOPS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
            <RoomEditor project={project} />
            {selected && <ModuleEditor projectId={project.id} module={selected} />}
          </div>
        </aside>

        {/* Centro: 3D */}
        <section className={`viewer ${mtab === 'vista' ? 'show' : ''}`}>
          <button className="edge-toggle left" onClick={toggleLeft} title={leftOpen ? 'Ocultar el panel de diseño' : 'Mostrar el panel de diseño'}>{leftOpen ? '‹' : '›'}</button>
          <button className="edge-toggle right" onClick={toggleRight} title={rightOpen ? 'Ocultar presupuesto y cortes' : 'Mostrar presupuesto y cortes'}>{rightOpen ? '›' : '‹'}</button>
          <Suspense fallback={<div className="pad muted">Cargando 3D…</div>}>
            <Viewer3D
              modules={project.modules}
              partsByModule={result.partsByModule}
              boards={catalog.boards}
              backs={catalog.backs}
              selectedId={selectedId}
              onSelect={select}
              open={open}
              openIds={openIds}
              onToggleGroup={toggleGroup}
              showDims={dims && !explode}
              moreDims={moreDims && !explode}
              onEditModule={(id, patch) => updateModule(project.id, id, patch)}
              room={project.room}
              countertop={project.countertopColor}
              light={light}
              xray={xray}
              explode={explode}
            />
          </Suspense>
          {selectedId && !open && <div className="viewer-hint small">Toca una puerta o un cajón del mueble para abrirla</div>}
          <div className="toolbar">
            <button className={`chip ${open || openIds.length ? 'on' : ''}`} onClick={() => { if (open || openIds.length) { setOpen(false); setOpenIds([]); } else setOpen(true); }} title="Con un mueble seleccionado, toca una puerta o un cajón para abrir solo esa">{open || openIds.length ? 'Cerrar' : 'Abrir'} puertas</button>
            <button className={`chip ${dims ? 'on' : ''}`} onClick={() => setDimsMode(((dimsMode + 1) % 3) as 0 | 1 | 2)}
              title={dimsMode === 1 ? 'Oprime de nuevo para ver también las medidas internas. Doble clic en una medida para cambiarla' : dimsMode === 2 ? 'Oprime de nuevo para ocultar las medidas' : 'Mostrar medidas'}>
              {dimsMode === 2 ? 'Medidas: todas' : 'Medidas'}</button>
            <button className={`chip ${xray ? 'on' : ''}`} onClick={() => setXray(!xray)} title="Ver por dentro">Rayos X</button>
            <button className={`chip ${explode ? 'on' : ''}`} onClick={() => setExplode(!explode)} title="Separar las piezas">Despiezar</button>
            {SHOW_LIGHT_MODES && <div className="seg">
              {(['dia', 'tarde', 'noche'] as LightMode[]).map((l) => (
                <button key={l} className={light === l ? 'on' : ''} onClick={() => setLight(l)}>{l === 'dia' ? '☀︎ Día' : l === 'tarde' ? '◐ Tarde' : '☾ Noche'}</button>
              ))}
            </div>}
            {project.modules.length > 0 && <button className="chip" onClick={() => setAr(true)}>📱 Realidad aumentada</button>}
            {project.modules.length > 0 && <button className="chip" onClick={() => setTrace(true)}>🎯 Calco en pared</button>}
            {project.modules.length > 0 && <button className="chip" onClick={() => setProjector(true)}>📽 Proyector</button>}
          </div>
          {project.modules.length > 0 && (
            <div className="stats">
              <div className="stat"><span>Piezas</span><b className="mono">{result.pieceCount}</b></div>
              <div className="stat"><span>Hojas</span><b className="mono">{formatSheets(boardSheets)}</b></div>
              {result.edgeByType.flexible > 0 && result.edgeByType.rigido > 0 ? (<>
                <div className="stat" title="Cubrecanto flexible de 1 mm"><span>C. Flexible</span><b className="mono">{result.edgeByType.flexible} m</b></div>
                <div className="stat" title="Cubrecanto rígido de 3 mm"><span>C. Rígido</span><b className="mono">{result.edgeByType.rigido} m</b></div>
              </>) : (
                <div className="stat" title={result.edgeByType.rigido > 0 ? 'Cubrecanto rígido de 3 mm' : 'Cubrecanto flexible de 1 mm'}><span>{result.edgeByType.rigido > 0 ? 'C. Rígido' : 'C. Flexible'}</span><b className="mono">{result.edgeMeters} m</b></div>
              )}
              <div className="stat" title="Suma del ancho de todos los muebles (bajos, alacenas y torres; sin electrodomésticos). En un esquinero en L cuenta también el tramo que dobla."><span>Metros lineales</span><b className="mono">{result.finishes.linearMeters} m</b></div>
              {errors > 0 && <div className="stat" style={{ color: 'var(--err)' }}><span>Revisar</span><b>{errors} error{errors > 1 ? 'es' : ''}</b></div>}
            </div>
          )}
        </section>

        {/* Panel derecho: resultados */}
        <aside className={`panel right ${mtab === 'datos' ? 'show' : ''} ${rightOpen ? '' : 'collapsed'}`}>
          <div className="tabs">
            <button className={`tab ${tab === 'presupuesto' ? 'on' : ''}`} onClick={() => setTab('presupuesto')}>Presupuesto</button>
            <button className={`tab ${tab === 'despiece' ? 'on' : ''}`} onClick={() => setTab('despiece')}>Despiece</button>
            <button className={`tab ${tab === 'corte' ? 'on' : ''}`} onClick={() => setTab('corte')}>Plano de corte</button>
            <button className={`tab ${tab === 'avisos' ? 'on' : ''}`} onClick={() => setTab('avisos')}>
              Avisos{result.warnings.length > 0 && <span className={`badge count ${errors ? 'accent' : ''}`}>{result.warnings.length}</span>}
            </button>
          </div>
          <div className="tabbody">
            {project.modules.length === 0 ? (
              <p className="muted">Agrega un mueble para ver los resultados.</p>
            ) : (
              <>
                {tab === 'presupuesto' && <Budget project={project} result={result} />}
                {tab === 'despiece' && <CutList project={project} result={result} />}
                {tab === 'corte' && <CutPlan result={result} project={project} />}
                {tab === 'avisos' && <Warnings warnings={result.warnings} />}
              </>
            )}
          </div>
        </aside>
      </div>

      <nav className="mobile-tabs">
        <button className={mtab === 'diseno' ? 'on' : ''} onClick={() => setMtab('diseno')}>Diseño</button>
        <button className={mtab === 'vista' ? 'on' : ''} onClick={() => setMtab('vista')}>3D</button>
        <button className={mtab === 'datos' ? 'on' : ''} onClick={() => setMtab('datos')}>Cortes y precio</button>
      </nav>

      {ar && <ARViewer modules={project.modules} partsByModule={result.partsByModule} boards={catalog.boards} backs={catalog.backs} title={project.name} countertop={project.countertopColor} onClose={() => setAr(false)} />}
      {projector && <ProjectorMode modules={project.modules} partsByModule={result.partsByModule} boards={catalog.boards} selectedId={selectedId} title={project.name} onClose={() => setProjector(false)} />}
      {trace && <TraceMode modules={project.modules} partsByModule={result.partsByModule} boards={catalog.boards} selectedId={selectedId} title={project.name} onClose={() => setTrace(false)} />}
      {refBig && project.referenceImage && (
        <div className="modal-back" onClick={() => setRefBig(false)}>
          <img src={project.referenceImage} alt="Referencia" style={{ maxWidth: '95vw', maxHeight: '90vh', borderRadius: 12, background: '#fff' }} />
        </div>
      )}
      {libOpen && <Library projectId={project.id} initialTab={openTab} onClose={() => setLibOpen(false)} />}
    </>
  );
}
