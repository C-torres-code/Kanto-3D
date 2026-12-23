// Optimizador de corte 2D (MaxRects) con grosor de disco, refilado y respeto de veta.
import { guillotine, type GItem } from './guillotine';
import type { MaterialPlan, Placement, SheetLayout } from './types';

interface Rect { x: number; y: number; w: number; h: number }
type Heuristic = 'bssf' | 'baf' | 'bl' | 'blsf';
type Orient = 'libre' | 'normal' | 'girada';
interface Fit { x: number; y: number; w: number; h: number; rotated: boolean; s1: number; s2: number }

class Bin {
  free: Rect[];
  placed: (Rect & { item: Item; rotated: boolean })[] = [];
  constructor(public W: number, public H: number) {
    this.free = [{ x: 0, y: 0, w: W, h: H }];
  }

  /** orient: 'libre' = se puede girar; 'normal' = solo como viene; 'girada' = solo girada */
  find(w: number, h: number, orient: Orient, heur: Heuristic): Fit | null {
    let best: Fit | null = null as Fit | null;
    const tryFit = (fr: Rect, rw: number, rh: number, rotated: boolean) => {
      if (rw > fr.w || rh > fr.h) return;
      const lw = fr.w - rw;
      const lh = fr.h - rh;
      let s1: number;
      let s2: number;
      switch (heur) {
        case 'bssf': s1 = Math.min(lw, lh); s2 = Math.max(lw, lh); break;
        case 'blsf': s1 = Math.max(lw, lh); s2 = Math.min(lw, lh); break;
        case 'baf': s1 = fr.w * fr.h - rw * rh; s2 = Math.min(lw, lh); break;
        default: s1 = fr.y + rh; s2 = fr.x; break;
      }
      if (!best || s1 < best.s1 || (s1 === best.s1 && s2 < best.s2)) {
        best = { x: fr.x, y: fr.y, w: rw, h: rh, rotated, s1, s2 };
      }
    };
    for (const fr of this.free) {
      if (orient !== 'girada') tryFit(fr, w, h, false);
      if (orient === 'girada' || (orient === 'libre' && w !== h)) tryFit(fr, h, w, true);
    }
    return best;
  }

  /** parte libre del rectángulo de una pieza con forma (en la CNC se pueden meter otras piezas ahí) */
  addFree(r: Rect) {
    if (r.w <= 1 || r.h <= 1) return;
    if (this.free.some((b) => r.x >= b.x && r.y >= b.y && r.x + r.w <= b.x + b.w && r.y + r.h <= b.y + b.h)) return;
    this.free = this.free.filter((a) => !(a.x >= r.x && a.y >= r.y && a.x + a.w <= r.x + r.w && a.y + a.h <= r.y + r.h));
    this.free.push(r);
  }

  place(r: Rect, item: Item, rotated: boolean) {
    const next: Rect[] = [];
    for (const fr of this.free) {
      if (r.x >= fr.x + fr.w || r.x + r.w <= fr.x || r.y >= fr.y + fr.h || r.y + r.h <= fr.y) {
        next.push(fr);
        continue;
      }
      if (r.x > fr.x) next.push({ x: fr.x, y: fr.y, w: r.x - fr.x, h: fr.h });
      if (r.x + r.w < fr.x + fr.w) next.push({ x: r.x + r.w, y: fr.y, w: fr.x + fr.w - (r.x + r.w), h: fr.h });
      if (r.y > fr.y) next.push({ x: fr.x, y: fr.y, w: fr.w, h: r.y - fr.y });
      if (r.y + r.h < fr.y + fr.h) next.push({ x: fr.x, y: r.y + r.h, w: fr.w, h: fr.y + fr.h - (r.y + r.h) });
    }
    // eliminar rectángulos contenidos en otros
    this.free = next.filter((a, i) => !next.some((b, j) => j !== i && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h && (j < i || a.w !== b.w || a.h !== b.h || a.x !== b.x || a.y !== b.y)));
    this.placed.push({ ...r, item, rotated });
  }
}

export interface OptimizerPiece {
  key: string;
  name: string;
  length: number; // a lo largo de la veta
  width: number;
  qty: number;
  grain?: boolean; // esta pieza debe seguir la veta (si no se indica, se usa la opción de la hoja)
  hole?: { x: number; y: number; w: number; h: number }; // parte libre del rectángulo (x a lo largo de la pieza)
  shape?: [number, number][]; // contorno (largo, ancho)
}

interface Item { key: string; name: string; length: number; width: number; grain?: boolean; hole?: OptimizerPiece['hole']; shape?: OptimizerPiece['shape'] }

export interface OptimizerOptions {
  sheetLength: number;
  sheetWidth: number;
  kerf: number;
  trim: number;
  grain: boolean;
  grainDir?: 'largo' | 'ancho'; // la veta corre a lo largo (por defecto) o a lo ancho de la hoja
  mode?: 'guillotina' | 'libre'; // guillotina: cortes de lado a lado (sierras); libre: CNC
  stages?: 2 | 3; // etapas de corte en guillotina
}

/** girar 90° un punto de la pieza (largo L): queda con el ancho a lo largo de la hoja */
const rot90 = (u: number, v: number, L: number): [number, number] => [v, L - u];

const SORTS: ((a: Item, b: Item) => number)[] = [
  (a, b) => b.length * b.width - a.length * a.width,
  (a, b) => Math.max(b.length, b.width) - Math.max(a.length, a.width),
  (a, b) => b.length - a.length || b.width - a.width,
  (a, b) => b.width - a.width || b.length - a.length,
  (a, b) => b.length + b.width - (a.length + a.width),
];
const HEURISTICS: Heuristic[] = ['bssf', 'baf', 'blsf', 'bl'];

function run(items: Item[], o: OptimizerOptions, heur: Heuristic) {
  const W = o.sheetLength - 2 * o.trim + o.kerf;
  const H = o.sheetWidth - 2 * o.trim + o.kerf;
  const bins: Bin[] = [];
  const unplaced: Item[] = [];
  for (const it of items) {
    const w = it.length + o.kerf;
    const h = it.width + o.kerf;
    const lock = it.grain ?? o.grain;
    // con veta, el largo de la pieza va en el sentido de la veta de la hoja
    const orient: Orient = !lock ? 'libre' : o.grainDir === 'ancho' ? 'girada' : 'normal';
    let best: { bin: Bin; fit: Fit } | null = null as { bin: Bin; fit: Fit } | null;
    for (const bin of bins) {
      const fit = bin.find(w, h, orient, heur);
      if (fit && (!best || fit.s1 < best.fit.s1 || (fit.s1 === best.fit.s1 && fit.s2 < best.fit.s2))) best = { bin, fit };
    }
    if (!best) {
      const bin = new Bin(W, H);
      const fit = bin.find(w, h, orient, heur);
      if (!fit) { unplaced.push(it); continue; }
      bins.push(bin);
      best = { bin, fit };
    }
    best.bin.place({ x: best.fit.x, y: best.fit.y, w: best.fit.w, h: best.fit.h }, it, best.fit.rotated);
    if (it.hole) {
      // la parte libre de la pieza: la fresa deja su grosor contra el material de la pieza
      const k = o.kerf;
      const { x: bx, y: by, rotated } = best.fit;
      const bw = best.fit.w - k, bh = best.fit.h - k;
      const hr = rotated ? (() => { const [x1, y1] = rot90(it.hole.x + it.hole.w, it.hole.y, it.length); return { x: x1, y: y1, w: it.hole.h, h: it.hole.w }; })() : it.hole;
      const x0 = bx + hr.x + (hr.x > 0.5 ? k : 0), x1 = bx + hr.x + hr.w + (hr.x + hr.w >= bw - 0.5 ? k : 0);
      const y0 = by + hr.y + (hr.y > 0.5 ? k : 0), y1 = by + hr.y + hr.h + (hr.y + hr.h >= bh - 0.5 ? k : 0);
      best.bin.addFree({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
  }
  return { bins, unplaced };
}

export function optimize(pieces: OptimizerPiece[], o: OptimizerOptions, materialId = '', materialName = '', kind: 'board' | 'back' = 'board'): MaterialPlan {
  const items: Item[] = [];
  for (const p of pieces) for (let i = 0; i < p.qty; i++) items.push({ key: p.key, name: p.name, length: p.length, width: p.width, grain: p.grain, hole: o.mode === 'libre' ? p.hole : undefined, shape: p.shape });
  if (o.mode === 'guillotina') return optimizeGuillotine(items, o, materialId, materialName, kind);

  let best: ReturnType<typeof run> | null = null;
  let bestScore = Infinity;
  for (const sort of SORTS) {
    const sorted = [...items].sort(sort);
    for (const h of HEURISTICS) {
      const r = run(sorted, o, h);
      const areas = r.bins.map((b) => b.placed.reduce((s, p) => s + p.w * p.h, 0) / (b.W * b.H));
      // menos hojas primero; luego concentrar el sobrante en la última hoja
      const score = r.unplaced.length * 1e6 + r.bins.length * 1000 - areas.reduce((s, a) => s + a * a, 0);
      if (score < bestScore) { bestScore = score; best = r; }
    }
  }
  const res = best ?? { bins: [], unplaced: [] };
  const sheetArea = o.sheetLength * o.sheetWidth;
  const sheets: SheetLayout[] = res.bins.map((bin, index) => {
    const placements: Placement[] = bin.placed.map((p) => ({
      pieceKey: p.item.key,
      name: p.item.name,
      x: o.trim + p.x,
      y: o.trim + p.y,
      w: p.w - o.kerf,
      h: p.h - o.kerf,
      // "girada" respecto al sentido de la veta: una pieza con veta que corre a lo ancho no cuenta como girada
      rotated: p.rotated !== (!!(p.item.grain ?? o.grain) && o.grainDir === 'ancho'),
      ...(p.item.shape ? { shape: p.item.shape.map(([u, v]) => { const [a, b] = p.rotated ? rot90(u, v, p.item.length) : [u, v]; return [o.trim + p.x + a, o.trim + p.y + b] as [number, number]; }) } : {}),
    }));
    const usedArea = placements.reduce((s, p) => s + p.w * p.h, 0);
    return { materialId, index, sheetLength: o.sheetLength, sheetWidth: o.sheetWidth, placements, usedArea, utilization: usedArea / sheetArea };
  });
  return finish(sheets, res.unplaced, o, materialId, materialName, kind);
}

function finish(sheets: SheetLayout[], unplaced: Item[], o: OptimizerOptions, materialId: string, materialName: string, kind: 'board' | 'back'): MaterialPlan {
  const sheetArea = o.sheetLength * o.sheetWidth;
  const totalUsed = sheets.reduce((s, sh) => s + sh.usedArea, 0);
  return {
    materialId,
    materialName,
    kind,
    sheets,
    unplaced: unplaced.map((u) => ({ pieceKey: u.key, name: u.name, length: u.length, width: u.width })),
    utilization: sheets.length ? totalUsed / (sheets.length * sheetArea) : 0,
  };
}

function optimizeGuillotine(items: Item[], o: OptimizerOptions, materialId: string, materialName: string, kind: 'board' | 'back'): MaterialPlan {
  const gi: (GItem & { src: Item })[] = items.map((it) => {
    const lock = it.grain ?? o.grain;
    return { key: it.key, name: it.name, length: it.length, width: it.width, orient: !lock ? 'libre' : o.grainDir === 'ancho' ? 'girada' : 'normal', src: it };
  });
  const uL = o.sheetLength - 2 * o.trim, uW = o.sheetWidth - 2 * o.trim;
  const res = guillotine(gi, uL, uW, o.kerf, o.stages ?? 3);
  const sheetArea = o.sheetLength * o.sheetWidth;
  const sheets: SheetLayout[] = res.sheets.map((sh, index) => {
    const placements: Placement[] = sh.placed.map((p) => {
      const src = (p.item as GItem & { src: Item }).src;
      return {
        pieceKey: p.item.key, name: p.item.name, x: o.trim + p.x, y: o.trim + p.y, w: p.w, h: p.h,
        rotated: p.rotated !== (!!(src.grain ?? o.grain) && o.grainDir === 'ancho'),
      };
    });
    const cuts = sh.cuts.map((c, i) => ({ ...c, n: i + 1, x1: o.trim + c.x1, y1: o.trim + c.y1, x2: o.trim + c.x2, y2: o.trim + c.y2 }));
    const usedArea = placements.reduce((s, p) => s + p.w * p.h, 0);
    return { materialId, index, sheetLength: o.sheetLength, sheetWidth: o.sheetWidth, placements, cuts, usedArea, utilization: usedArea / sheetArea };
  });
  return finish(sheets, res.unplaced.map((u) => (u as GItem & { src: Item }).src), o, materialId, materialName, kind);
}
