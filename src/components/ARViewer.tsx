import { createElement, useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { findCountertop, glassDoorPrims, handlePrim, moduleDecor, type BackBoard, type Board, type CabinetModule, type Part, type Prim } from '../engine';
import { marbleTexture, woodTexture } from '../lib/woodTexture';

interface Props {
  modules: CabinetModule[];
  partsByModule: Record<string, Part[]>;
  boards: Board[];
  backs: BackBoard[];
  title: string;
  countertop?: string;
  onClose: () => void;
}

// model-viewer (de Google) se carga desde su CDN oficial solo cuando se usa la realidad aumentada
const MODEL_VIEWER_SRC = 'https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js';
let mvPromise: Promise<void> | null = null;
function loadModelViewer(): Promise<void> {
  if (customElements.get('model-viewer')) return Promise.resolve();
  if (!mvPromise) {
    mvPromise = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.type = 'module';
      s.src = MODEL_VIEWER_SRC;
      s.onload = () => customElements.whenDefined('model-viewer').then(() => resolve());
      s.onerror = () => { mvPromise = null; reject(new Error('No se pudo cargar el visor de realidad aumentada')); };
      document.head.appendChild(s);
    });
  }
  return mvPromise;
}

/** Arma el modelo 3D en metros, con el piso en y = 0 y centrado, y lo exporta como GLB */
async function buildGlb({ modules, partsByModule, boards, backs, countertop }: Omit<Props, 'title' | 'onClose'>): Promise<Blob> {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  root.scale.setScalar(0.001);
  scene.add(root);
  const matCache = new Map<string, THREE.MeshStandardMaterial>();
  const material = (b: Board | BackBoard, isBack: boolean) => {
    const key = `${b.id}|${isBack}`;
    let m = matCache.get(key);
    if (!m) {
      const wood = !isBack && (b as Board).pattern === 'madera';
      m = new THREE.MeshStandardMaterial({ color: wood ? '#ffffff' : b.color, map: wood ? woodTexture(b.color) : null, roughness: 0.6, metalness: 0 });
      matCache.set(key, m);
    }
    return m;
  };
  const primMesh = (pr: Prim) => {
    const map = pr.texture === 'marmol' ? marbleTexture(pr.color) : pr.texture === 'madera' ? woodTexture(pr.color) : null;
    const mat = new THREE.MeshStandardMaterial({
      color: map ? '#ffffff' : pr.color, map, metalness: pr.metal ? 0.75 : 0, roughness: pr.metal ? 0.35 : 0.5,
      transparent: (pr.opacity ?? 1) < 1, opacity: pr.opacity ?? 1, emissive: new THREE.Color(pr.emissive ?? '#000000'), emissiveIntensity: pr.emissive ? 0.8 : 0,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...pr.size), mat);
    mesh.position.set(pr.pos[0] + pr.size[0] / 2, pr.pos[1] + pr.size[1] / 2, pr.pos[2] + pr.size[2] / 2);
    return mesh;
  };
  const ct = findCountertop(countertop);

  for (const m of modules) {
    const board = boards.find((b) => b.id === m.boardId) ?? boards[0];
    const front = boards.find((b) => b.id === (m.frontBoardId ?? m.boardId)) ?? board;
    const back = backs.find((b) => b.id === m.backId) ?? backs[0];
    const g = new THREE.Group();
    g.position.set(m.position.x, m.position.y, m.position.z);
    g.rotation.y = (m.position.rotY * Math.PI) / 180;
    for (const p of partsByModule[m.id] ?? []) {
      // en AR solo se ve lo de afuera: se omiten las cajas internas de los cajones
      if (p.role.startsWith('cajon_') || p.name.includes('interno')) continue;
      if (p.glass) { glassDoorPrims(p).forEach((pr) => g.add(primMesh(pr))); continue; }
      if (p.material === 'metal') { g.add(primMesh({ name: p.name, size: p.size, pos: p.pos, color: '#b8bec2', metal: true })); continue; }
      const mat = p.material === 'back' ? material(back, true) : material(p.material === 'front' ? front : board, false);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...p.size), mat);
      mesh.position.set(p.pos[0] + p.size[0] / 2, p.pos[1] + p.size[1] / 2, p.pos[2] + p.size[2] / 2);
      g.add(mesh);
      if ((p.role === 'puerta' || p.role === 'frente_cajon' || p.role === 'corrediza') && m.handle !== 'sin' && !p.name.includes('interno') && !p.noHandle) g.add(primMesh(handlePrim(p, m.kind === 'alto')));
    }
    for (const d of moduleDecor(m, ct)) g.add(primMesh(d));
    root.add(g);
  }
  // centrar en X y apoyar en el piso
  const box = new THREE.Box3().setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  root.position.x -= c.x;
  root.position.z -= c.z;
  root.position.y -= box.min.y;

  const result = await new GLTFExporter().parseAsync(scene, { binary: true });
  return new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
}

export function ARViewer(props: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState('');
  // los muebles colgados (alacenas, repisas) se ubican mejor en la pared
  const [placement, setPlacement] = useState<'floor' | 'wall'>(() => (props.modules.length > 0 && props.modules.every((m) => m.kind === 'alto') ? 'wall' : 'floor'));

  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    Promise.all([loadModelViewer(), buildGlb(props)])
      .then(([, blob]) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((e) => { console.error(e); setErr('No se pudo preparar el modelo. Revisa tu conexión a internet.'); });
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="modal-back" onClick={props.onClose}>
      <div className="card" style={{ width: 'min(720px, 100%)', height: 'min(80vh, 680px)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div className="panel-h">
          <h3 className="grow">Ver {props.title} en tu espacio</h3>
          <button className="iconbtn" onClick={props.onClose}>✕</button>
        </div>
        <div style={{ flex: 1, position: 'relative', background: 'var(--viewer-bg)' }}>
          {err && <div className="pad alert error">{err}</div>}
          {!url && !err && <div className="pad muted">Preparando el modelo…</div>}
          {url && createElement(
            'model-viewer',
            {
              src: url,
              ar: true,
              'ar-modes': 'webxr quick-look',
              'ar-scale': 'fixed',
              'ar-placement': placement,
              key: placement,
              'camera-controls': true,
              'touch-action': 'pan-y',
              'shadow-intensity': '1',
              exposure: '1',
              alt: props.title,
              style: { width: '100%', height: '100%' },
            },
            createElement('button', { slot: 'ar-button', className: 'btn primary ar-btn' }, '📱 Abrir cámara y ubicar el mueble'),
          )}
        </div>
        <div className="pad stack" style={{ gap: 8 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <span className="small" style={{ fontWeight: 700 }}>Ubicar en:</span>
            <div className="seg" style={{ boxShadow: 'none' }}>
              <button className={placement === 'floor' ? 'on' : ''} onClick={() => setPlacement('floor')}>Piso</button>
              <button className={placement === 'wall' ? 'on' : ''} onClick={() => setPlacement('wall')}>Pared</button>
            </div>
          </div>
          <div className="small muted">
            {placement === 'floor'
              ? '1) Apunta al piso y mueve el celular despacio hasta que aparezca el mueble. 2) Arrástralo con un dedo hasta pegarlo a la pared. 3) Gíralo con dos dedos para que quede paralelo a la pared.'
              : '1) Apunta a la pared a 1 o 2 metros y muévete despacio de lado a lado (una pared lisa y bien iluminada se detecta mejor). 2) Toca la pared donde va el mueble. 3) Arrástralo con un dedo para subirlo, bajarlo o correrlo.'}
            {' '}El mueble se ve en su tamaño real. En iPhone se abre el visor de Apple: ahí también se arrastra y se gira con los dedos.
          </div>
        </div>
      </div>
    </div>
  );
}
