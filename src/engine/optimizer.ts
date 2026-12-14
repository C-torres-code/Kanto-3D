// Optimizador de corte 2D (MaxRects) con grosor de disco, refilado y respeto de veta.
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
}

interface Item { key: string; name: string; length: number; width: number; grain?: boolean }

export interface OptimizerOptions {
  sheetLength: number;
  sheetWidth: number;
  kerf: number;
  trim: number;
  grain: boolean;
  grainDir?: 'largo' | 'ancho'; // la veta corre a lo largo (por defecto) o a lo ancho de la hoja
}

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
  }
  return { bins, unplaced };
}

export function optimize(pieces: OptimizerPiece[], o: OptimizerOptions, materialId = '', materialName = '', kind: 'board' | 'back' = 'board'): MaterialPlan {
  const items: Item[] = [];
  for (const p of pieces) for (let i = 0; i < p.qty; i++) items.push({ key: p.key, name: p.name, length: p.length, width: p.width, grain: p.grain });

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
    }));
    const usedArea = placements.reduce((s, p) => s + p.w * p.h, 0);
    return { materialId, index, sheetLength: o.sheetLength, sheetWidth: o.sheetWidth, placements, usedArea, utilization: usedArea / sheetArea };
  });
  const totalUsed = sheets.reduce((s, sh) => s + sh.usedArea, 0);
  return {
    materialId,
    materialName,
    kind,
    sheets,
    unplaced: res.unplaced.map((u) => ({ pieceKey: u.key, name: u.name, length: u.length, width: u.width })),
    utilization: sheets.length ? totalUsed / (sheets.length * sheetArea) : 0,
  };
}
