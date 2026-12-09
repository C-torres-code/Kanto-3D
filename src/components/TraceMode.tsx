import { useEffect, useMemo, useRef, useState } from 'react';
import type { Board, CabinetModule, Part } from '../engine';

/**
 * Modo calco: la cámara muestra la pared y encima va el diseño transparente.
 * Se mueve con un dedo, se agranda/gira con dos, y se puede bloquear para marcar en la pared.
 */
interface Props {
  modules: CabinetModule[];
  partsByModule: Record<string, Part[]>;
  boards: Board[];
  selectedId: string | null;
  title: string;
  onClose: () => void;
}

const LINE_COLORS = ['#ffffff', '#111111', '#F26B1D', '#25d366'];

export function TraceMode({ modules, partsByModule, boards, selectedId, title, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [camError, setCamError] = useState('');
  const [opacity, setOpacity] = useState(0.75);
  const [color, setColor] = useState(0);
  const [filled, setFilled] = useState(false);
  const [dims, setDims] = useState(true);
  const [locked, setLocked] = useState(false);
  const [onlySelected, setOnlySelected] = useState(!!selectedId);
  const [tf, setTf] = useState({ x: 0, y: 0, s: 1, r: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ tf: typeof tf; d: number; a: number; cx: number; cy: number } | null>(null);

  // Cámara trasera
  useEffect(() => {
    let stream: MediaStream | null = null;
    if (!navigator.mediaDevices?.getUserMedia) { setCamError('Este navegador no permite usar la cámara. Abre la app desde el celular (Chrome o Safari).'); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((s) => { stream = s; if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play().catch(() => {}); } })
      .catch(() => setCamError('No se pudo abrir la cámara. Revisa que le diste permiso al navegador.'));
    return () => { stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  // Qué se dibuja: el mueble seleccionado o los muebles de la pared del fondo
  const shown = useMemo(() => {
    if (onlySelected && selectedId) return modules.filter((m) => m.id === selectedId).map((m) => ({ ...m, position: { ...m.position, x: 0 } }));
    return modules.filter((m) => m.position.rotY === 0);
  }, [modules, selectedId, onlySelected]);

  const box = useMemo(() => {
    const x0 = Math.min(0, ...shown.map((m) => m.position.x));
    const x1 = Math.max(...shown.map((m) => m.position.x + m.width), 100);
    const y1 = Math.max(...shown.map((m) => m.position.y + m.height), 100);
    const y0 = Math.min(...shown.map((m) => m.position.y), 0);
    return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0 };
  }, [shown]);

  // Ajusta el diseño al 80% de la pantalla al abrir o al cambiar lo que se muestra
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const s = Math.min((el.clientWidth * 0.8) / box.w, (el.clientHeight * 0.6) / box.h);
    setTf({ x: el.clientWidth / 2, y: el.clientHeight / 2, s, r: 0 });
  }, [box.w, box.h]);

  const lc = LINE_COLORS[color];
  const sw = 2 / tf.s; // grosor de línea constante en pantalla
  const fs = 14 / tf.s;

  // Gestos: 1 dedo mueve; 2 dedos agrandan y giran
  const onDown = (e: React.PointerEvent) => {
    if (locked) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    startGesture();
  };
  const startGesture = () => {
    const pts = [...pointers.current.values()];
    if (!pts.length) { gesture.current = null; return; }
    const [a, b] = pts;
    const cx = b ? (a.x + b.x) / 2 : a.x;
    const cy = b ? (a.y + b.y) / 2 : a.y;
    gesture.current = { tf, d: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0, a: b ? Math.atan2(b.y - a.y, b.x - a.x) : 0, cx, cy };
  };
  const onMove = (e: React.PointerEvent) => {
    if (locked || !pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const g = gesture.current;
    const [a, b] = pts;
    const cx = b ? (a.x + b.x) / 2 : a.x;
    const cy = b ? (a.y + b.y) / 2 : a.y;
    const k = b && g.d ? Math.hypot(b.x - a.x, b.y - a.y) / g.d : 1;
    const dr = b ? ((Math.atan2(b.y - a.y, b.x - a.x) - g.a) * 180) / Math.PI : 0;
    setTf({ x: g.tf.x + (cx - g.cx), y: g.tf.y + (cy - g.cy), s: Math.max(0.01, g.tf.s * k), r: g.tf.r + dr });
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    startGesture();
  };
  const onWheel = (e: React.WheelEvent) => {
    if (locked) return;
    setTf((t) => ({ ...t, s: Math.max(0.01, t.s * (e.deltaY < 0 ? 1.06 : 0.94)) }));
  };

  // Foto: cámara + diseño encima, para enviar al cliente
  const snapshot = async () => {
    const video = videoRef.current;
    const svg = svgRef.current;
    const stage = stageRef.current;
    if (!video || !svg || !stage) return;
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const cv = document.createElement('canvas');
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * ratio;
    cv.height = H * ratio;
    const ctx = cv.getContext('2d')!;
    ctx.scale(ratio, ratio);
    // la imagen de la cámara cubre la pantalla (igual que object-fit: cover)
    if (video.videoWidth) {
      const k = Math.max(W / video.videoWidth, H / video.videoHeight);
      const vw = video.videoWidth * k;
      const vh = video.videoHeight * k;
      ctx.drawImage(video, (W - vw) / 2, (H - vh) / 2, vw, vh);
    } else {
      ctx.fillStyle = '#333';
      ctx.fillRect(0, 0, W, H);
    }
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('width', String(W));
    clone.setAttribute('height', String(H));
    clone.removeAttribute('style'); // la transparencia se aplica al dibujar
    const xml = new XMLSerializer().serializeToString(clone);
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    await img.decode();
    ctx.globalAlpha = opacity;
    ctx.drawImage(img, 0, 0, W, H);
    cv.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `${title.replace(/[^\w\- ]+/g, '') || 'kanto3d'}-calco.png`, { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title }); return; } catch { /* cancelado */ }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };

  const y = (v: number) => box.y1 - v; // SVG va hacia abajo

  return (
    <div className="trace">
      <video ref={videoRef} className="trace-video" playsInline muted autoPlay />
      {camError && <div className="trace-msg">{camError}</div>}
      <div ref={stageRef} className="trace-stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
        <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" style={{ opacity }}>
          <g transform={`translate(${tf.x} ${tf.y}) rotate(${tf.r}) scale(${tf.s}) translate(${-(box.x0 + box.w / 2)} ${-box.h / 2})`}>
            {shown.map((m) => {
              const parts = partsByModule[m.id] ?? [];
              const front = boards.find((b) => b.id === (m.frontBoardId ?? m.boardId))?.color ?? '#ccc';
              const ox = m.position.x;
              const oy = m.position.y;
              const isFront = (p: Part) => ['puerta', 'frente_cajon', 'tapa_ciega', 'corrediza'].includes(p.role) && !p.name.includes('interno');
              return (
                <g key={m.id}>
                  <rect x={ox} y={y(oy + m.height)} width={m.width} height={m.height} fill="none" stroke={lc} strokeWidth={sw * 1.5} />
                  {parts.filter(isFront).map((p) => (
                    <rect key={p.id} x={ox + p.pos[0]} y={y(oy + p.pos[1] + p.size[1])} width={p.size[0]} height={p.size[1]} fill={filled ? front : 'none'} fillOpacity={filled ? 0.85 : 0} stroke={lc} strokeWidth={sw} />
                  ))}
                  {m.extras?.countertop && <rect x={ox} y={y(oy + m.height + 30)} width={m.width} height={30} fill="none" stroke={lc} strokeWidth={sw} strokeDasharray={`${8 / tf.s} ${5 / tf.s}`} />}
                  {dims && (
                    <>
                      <text x={ox + m.width / 2} y={y(oy + m.height) - 8 / tf.s} textAnchor="middle" fontSize={fs} fontWeight={700} fill={lc} stroke={color === 1 ? '#fff' : '#000'} strokeWidth={fs / 6} paintOrder="stroke">{m.width}</text>
                      <text x={ox + 6 / tf.s} y={y(oy + m.height / 2)} fontSize={fs} fontWeight={700} fill={lc} stroke={color === 1 ? '#fff' : '#000'} strokeWidth={fs / 6} paintOrder="stroke">{m.height}</text>
                    </>
                  )}
                </g>
              );
            })}
            {/* línea de piso */}
            <line x1={box.x0 - 200} y1={y(0)} x2={box.x1 + 200} y2={y(0)} stroke={lc} strokeWidth={sw} strokeDasharray={`${12 / tf.s} ${8 / tf.s}`} />
          </g>
        </svg>
      </div>

      <div className="trace-top">
        <b className="grow" style={{ textShadow: '0 1px 3px rgba(0,0,0,.6)' }}>Calco en pared</b>
        <button className="chip" onClick={onClose}>✕ Cerrar</button>
      </div>

      <div className="trace-bar">
        <div className="row" style={{ gap: 8 }}>
          <span className="small">Transparencia</span>
          <input type="range" min={0.15} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="grow" />
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          <button className={`chip ${locked ? 'on' : ''}`} onClick={() => setLocked(!locked)}>{locked ? '🔒 Bloqueado' : '🔓 Bloquear'}</button>
          <button className="chip" onClick={() => setColor((c) => (c + 1) % LINE_COLORS.length)}><span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 6, background: lc, border: '1px solid #888', verticalAlign: -1 }} /> Color</button>
          <button className={`chip ${filled ? 'on' : ''}`} onClick={() => setFilled(!filled)}>Relleno</button>
          <button className={`chip ${dims ? 'on' : ''}`} onClick={() => setDims(!dims)}>Medidas</button>
          {selectedId && <button className={`chip ${onlySelected ? 'on' : ''}`} onClick={() => setOnlySelected(!onlySelected)}>{onlySelected ? 'Solo este mueble' : 'Toda la pared'}</button>}
          <button className="chip" disabled={locked} onClick={() => setTf((t) => ({ ...t, r: 0 }))}>Enderezar</button>
          <button className="chip ar" onClick={snapshot}>📸 Foto</button>
        </div>
        <div className="small" style={{ opacity: 0.85 }}>Un dedo: mover · Dos dedos: agrandar y girar · Ajusta las medidas a marcas reales en la pared y bloquea para calcar.</div>
      </div>
    </div>
  );
}
