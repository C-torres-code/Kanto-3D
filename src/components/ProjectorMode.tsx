import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Board, CabinetModule, Part } from '../engine';

/**
 * Modo proyector: pantalla negra con el mueble en líneas brillantes para proyectarlo
 * sobre la pared a tamaño real. Sirve con el proyector conectado al PC o al celular.
 * La calibración (tamaño y esquinas) se guarda en el equipo y se reutiliza en todos los proyectos:
 * se trabaja en milímetros, así que el mismo ajuste sirve para cualquier diseño.
 */
interface Props {
  modules: CabinetModule[];
  partsByModule: Record<string, Part[]>;
  boards: Board[];
  selectedId: string | null;
  title: string;
  onClose: () => void;
}

type Pt = [number, number];
type H = number[]; // homografía 3x3 (fila por fila), h[8] = 1
type Mode = 'mover' | 'esquinas' | 'bloqueado';

const STORE_KEY = 'kanto-proyector';
const COLORS = ['#ffffff', '#ffe14d', '#59ff8c', '#4dd2ff'];

/** Resuelve la homografía que lleva 4 puntos de origen a 4 de destino */
function homography(src: Pt[], dst: Pt[]): H {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // eliminación de Gauss
  const n = 8;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    [b[c], b[p]] = [b[p], b[c]];
    const d = A[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / d;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const h = b.map((v, i) => v / (A[i][i] || 1e-12));
  return [...h, 1];
}
const apply = (h: H, [x, y]: Pt): Pt => {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
};
/** matrix3d de CSS (por columnas) para una homografía 2D */
const toCss = (h: H) => `matrix3d(${h[0]},${h[3]},0,${h[6]},${h[1]},${h[4]},0,${h[7]},0,0,1,0,${h[2]},${h[5]},0,${h[8]})`;

/** Cuadrado de referencia de 1000 × 1000 mm: la calibración se guarda como dónde cae en pantalla */
const REF: Pt[] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]];

function loadCalibration(): Pt[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
    return Array.isArray(v?.ref) && v.ref.length === 4 ? v.ref : null;
  } catch { return null; }
}
function saveCalibration(ref: Pt[]) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ ref })); } catch { /* sin almacenamiento */ }
}

export function ProjectorMode({ modules, partsByModule, boards, selectedId, title, onClose }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [onlySelected, setOnlySelected] = useState(!!selectedId);
  const [mode, setMode] = useState<Mode>('mover');
  const [colorIdx, setColorIdx] = useState(0);
  const [filled, setFilled] = useState(false);
  const [dims, setDims] = useState(true);
  const [ruler, setRuler] = useState(true);
  const [thick, setThick] = useState(3);
  const [panel, setPanel] = useState(true);
  const [help, setHelp] = useState(false);
  const drag = useRef<{ kind: 'move' | number; start: Pt; ref0: Pt[]; corners0: Pt[] } | null>(null);

  // Lo que se proyecta: muebles de la pared del fondo, o solo el seleccionado
  const shown = useMemo(() => {
    if (onlySelected && selectedId) return modules.filter((m) => m.id === selectedId).map((m) => ({ ...m, position: { ...m.position, x: 0 } }));
    return modules.filter((m) => m.position.rotY === 0 && m.kind !== 'electro');
  }, [modules, selectedId, onlySelected]);

  // Espacio del dibujo en mm: x hacia la derecha, y hacia abajo desde el punto más alto. Siempre incluye el piso.
  const box = useMemo(() => {
    const x0 = Math.min(...shown.map((m) => m.position.x), 0);
    const x1 = Math.max(...shown.map((m) => m.position.x + m.width), 1000);
    const top = Math.max(...shown.map((m) => m.position.y + m.height + (m.extras?.countertop ? 30 : 0)), 1000);
    return { x0, x1, top, w: x1 - x0, h: top };
  }, [shown]);

  const fit = useCallback((): Pt[] => {
    const el = rootRef.current;
    const W = el?.clientWidth ?? window.innerWidth;
    const Hh = el?.clientHeight ?? window.innerHeight;
    const s = Math.min((W * 0.85) / box.w, (Hh * 0.85) / box.h);
    const ox = (W - box.w * s) / 2;
    const oy = (Hh - box.h * s) / 2;
    return REF.map(([x, y]) => [ox + x * s, oy + y * s] as Pt);
  }, [box.w, box.h]);

  const [ref, setRef] = useState<Pt[]>(() => loadCalibration() ?? REF.map(([x, y]) => [100 + x * 0.3, 100 + y * 0.3] as Pt));
  useEffect(() => { if (!loadCalibration()) setRef(fit()); }, [fit]);
  useEffect(() => { saveCalibration(ref); }, [ref]);

  const H = useMemo(() => homography(REF, ref), [ref]);
  // esquinas del dibujo en pantalla
  const designCorners: Pt[] = useMemo(() => [[0, 0], [box.w, 0], [box.w, box.h], [0, box.h]].map((p) => apply(H, p as Pt)), [H, box.w, box.h]);

  // Pantalla completa al abrir (en el proyector se ve sin barras)
  const fullscreen = () => { rootRef.current?.requestFullscreen?.().catch(() => {}); };
  useEffect(() => {
    fullscreen();
    return () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, []);

  // Teclado (PC): flechas mueven, + y − cambian tamaño, H oculta controles, L bloquea, Esc sale
  const transform = useCallback((fn: (p: Pt) => Pt) => setRef((r) => r.map(fn)), []);
  const scaleBy = useCallback((k: number) => {
    const [cx, cy] = designCorners.reduce<Pt>((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
    transform(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
  }, [designCorners, transform]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) { onClose(); return; }
      if (e.key.toLowerCase() === 'h') { setPanel((p) => !p); return; }
      if (e.key.toLowerCase() === 'l') { setMode((m) => (m === 'bloqueado' ? 'mover' : 'bloqueado')); return; }
      if (mode === 'bloqueado') return;
      const step = e.shiftKey ? 20 : 2;
      if (e.key === 'ArrowLeft') transform(([x, y]) => [x - step, y]);
      else if (e.key === 'ArrowRight') transform(([x, y]) => [x + step, y]);
      else if (e.key === 'ArrowUp') transform(([x, y]) => [x, y - step]);
      else if (e.key === 'ArrowDown') transform(([x, y]) => [x, y + step]);
      else if (e.key === '+' || e.key === '=') scaleBy(e.shiftKey ? 1.05 : 1.005);
      else if (e.key === '-' || e.key === '_') scaleBy(e.shiftKey ? 1 / 1.05 : 1 / 1.005);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onClose, scaleBy, transform]);

  // Arrastrar: en "mover" todo el dibujo; en "esquinas" cada esquina (corrige la inclinación del proyector)
  const onDown = (e: React.PointerEvent, kind: 'move' | number) => {
    if (mode === 'bloqueado') { setPanel(true); return; }
    if (kind === 'move' && mode !== 'mover') return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drag.current = { kind, start: [e.clientX, e.clientY], ref0: ref, corners0: designCorners };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.start[0];
    const dy = e.clientY - d.start[1];
    if (d.kind === 'move') {
      setRef(d.ref0.map(([x, y]) => [x + dx, y + dy] as Pt));
    } else {
      const corners = d.corners0.map((p, i) => (i === d.kind ? [p[0] + dx, p[1] + dy] : p) as Pt);
      const h = homography([[0, 0], [box.w, 0], [box.w, box.h], [0, box.h]], corners);
      setRef(REF.map((p) => apply(h, p)));
    }
  };
  const onUp = () => { drag.current = null; };

  const lc = COLORS[colorIdx];
  const isFront = (p: Part) => ['puerta', 'frente_cajon', 'tapa_ciega', 'corrediza'].includes(p.role) && !p.name.includes('interno');
  const Y = (v: number) => box.top - v; // altura desde el piso → y del dibujo
  const fs = 60;

  return (
    <div ref={rootRef} className="projector" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      {/* el dibujo: 1 px = 1 mm, deformado con la calibración */}
      <div
        className="projector-art"
        style={{ width: box.w, height: box.h, transform: toCss(H), cursor: mode === 'mover' ? 'move' : 'default' }}
        onPointerDown={(e) => onDown(e, 'move')}
      >
        <svg width={box.w} height={box.h} viewBox={`${box.x0} 0 ${box.w} ${box.h}`} style={{ display: 'block', overflow: 'visible' }}>
          {shown.map((m) => {
            const parts = partsByModule[m.id] ?? [];
            const front = boards.find((b) => b.id === (m.frontBoardId ?? m.boardId))?.color ?? '#ccc';
            const body = boards.find((b) => b.id === m.boardId)?.color ?? '#ddd';
            const ox = m.position.x;
            const oy = m.position.y;
            return (
              <g key={m.id}>
                <rect x={ox} y={Y(oy + m.height)} width={m.width} height={m.height} fill={filled ? body : 'none'} stroke={lc} strokeWidth={thick * 2} />
                {parts.filter(isFront).map((p) => (
                  <rect key={p.id} x={ox + p.pos[0]} y={Y(oy + p.pos[1] + p.size[1])} width={p.size[0]} height={p.size[1]} fill={filled ? front : 'none'} stroke={lc} strokeWidth={thick} />
                ))}
                {m.extras?.countertop && <rect x={ox} y={Y(oy + m.height + 30)} width={m.width} height={30} fill={filled ? '#e8e4dc' : 'none'} stroke={lc} strokeWidth={thick} />}
                {dims && (
                  <>
                    <text x={ox + m.width / 2} y={Y(oy + m.height) - 20} textAnchor="middle" fontSize={fs} fontWeight={800} fill={lc}>{m.width}</text>
                    <text x={ox + 20} y={Y(oy + m.height / 2)} fontSize={fs} fontWeight={800} fill={lc}>{m.height}</text>
                    {oy > 0 && <text x={ox + 20} y={Y(oy) + fs + 10} fontSize={fs * 0.8} fontWeight={700} fill={lc}>↑ {oy} del piso</text>}
                  </>
                )}
              </g>
            );
          })}
          {/* línea de piso */}
          <line x1={box.x0 - 300} y1={Y(0)} x2={box.x1 + 300} y2={Y(0)} stroke={lc} strokeWidth={thick} strokeDasharray="40 25" />
          <text x={box.x0} y={Y(0) - 15} fontSize={fs * 0.7} fill={lc}>PISO</text>
          {/* regla de 1 metro para calibrar el tamaño real */}
          {ruler && (
            <g>
              <line x1={box.x0} y1={Y(0) + 120} x2={box.x0 + 1000} y2={Y(0) + 120} stroke={lc} strokeWidth={thick * 2} />
              {Array.from({ length: 11 }, (_, i) => <line key={i} x1={box.x0 + i * 100} y1={Y(0) + (i % 5 === 0 ? 80 : 100)} x2={box.x0 + i * 100} y2={Y(0) + 140} stroke={lc} strokeWidth={thick} />)}
              <text x={box.x0 + 500} y={Y(0) + 210} textAnchor="middle" fontSize={fs} fontWeight={800} fill={lc}>1 METRO</text>
            </g>
          )}
        </svg>
      </div>

      {/* esquinas para corregir la inclinación del proyector */}
      {mode === 'esquinas' && designCorners.map(([x, y], i) => (
        <div key={i} className="projector-handle" style={{ left: x, top: y }} onPointerDown={(e) => onDown(e, i)} />
      ))}

      {panel ? (
        <div className="projector-panel" onPointerDown={(e) => e.stopPropagation()}>
          <div className="row" style={{ gap: 6 }}>
            <b className="grow">📽 Proyector · {title}</b>
            <button className="chip" onClick={() => setHelp(!help)}>?</button>
            <button className="chip" onClick={onClose}>✕ Salir</button>
          </div>
          <div className="seg">
            {(['mover', 'esquinas', 'bloqueado'] as Mode[]).map((m) => (
              <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m === 'mover' ? '✥ Mover' : m === 'esquinas' ? '◰ Esquinas' : '🔒 Bloquear'}</button>
            ))}
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="small">Tamaño:</span>
            <button className="chip" disabled={mode === 'bloqueado'} onClick={() => scaleBy(1 / 1.05)}>−−</button>
            <button className="chip" disabled={mode === 'bloqueado'} onClick={() => scaleBy(1 / 1.005)}>−</button>
            <button className="chip" disabled={mode === 'bloqueado'} onClick={() => scaleBy(1.005)}>+</button>
            <button className="chip" disabled={mode === 'bloqueado'} onClick={() => scaleBy(1.05)}>++</button>
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className={`chip ${ruler ? 'on' : ''}`} onClick={() => setRuler(!ruler)}>Regla 1 m</button>
            <button className={`chip ${dims ? 'on' : ''}`} onClick={() => setDims(!dims)}>Medidas</button>
            <button className={`chip ${filled ? 'on' : ''}`} onClick={() => setFilled(!filled)}>{filled ? 'Colores' : 'Líneas'}</button>
            <button className="chip" onClick={() => setColorIdx((c) => (c + 1) % COLORS.length)}><span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 6, background: lc, verticalAlign: -1 }} /> Color</button>
            <button className="chip" onClick={() => setThick((t) => (t >= 8 ? 2 : t + 2))}>Grosor {thick}</button>
            {selectedId && <button className={`chip ${onlySelected ? 'on' : ''}`} onClick={() => setOnlySelected(!onlySelected)}>{onlySelected ? 'Solo este mueble' : 'Toda la pared'}</button>}
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className="chip" onClick={fullscreen}>⛶ Pantalla completa</button>
            <button className="chip" disabled={mode === 'bloqueado'} onClick={() => setRef(fit())}>Reiniciar</button>
            <button className="chip ar" onClick={() => setPanel(false)}>Ocultar controles (H)</button>
          </div>
          {help && (
            <div className="small projector-help">
              <b>Conectar:</b> PC → cable HDMI al proyector y en Windows presiona <b>Win + P</b> → "Duplicar". Celular → adaptador USB-C a HDMI, o "Transmitir / Smart View / Chromecast".<br />
              <b>Calibrar el tamaño:</b> mide con el metro la regla proyectada y usa + / − hasta que mida exactamente 1 m. Esto se guarda en este equipo para todos los proyectos.<br />
              <b>Ubicar:</b> en "Mover" arrastra el dibujo hasta que la línea de PISO coincida con el piso real.<br />
              <b>Si se ve torcido</b> (proyector de lado o inclinado): en "Esquinas" arrastra cada esquina hasta que el mueble quede recto (puedes medir los dos lados con el metro).<br />
              <b>Teclado (PC):</b> flechas mueven (Shift = rápido), + y − cambian el tamaño, L bloquea, H oculta los controles.<br />
              Para que se vea mejor: apaga la luz del cuarto y usa líneas blancas o amarillas.
            </div>
          )}
        </div>
      ) : (
        <button className="projector-show" onClick={() => setPanel(true)} title="Mostrar controles (H)">⚙︎</button>
      )}
    </div>
  );
}
