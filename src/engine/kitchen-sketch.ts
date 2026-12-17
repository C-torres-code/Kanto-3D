// Lectura de bocetos de COCINA (de frente o en perspectiva).
// En un dibujo en perspectiva las líneas horizontales se inclinan, pero las verticales
// siguen verticales: con ellas se encuentran las dos filas (alacenas y bajos), los
// frentes de cada fila y la nevera. Las caras laterales sombreadas se descartan y las
// flechas de colores y la cuadrícula del papel se ignoran (solo cuenta el trazo oscuro y gris).

export interface KFront {
  /** fracción del ancho de la fila */
  x0: number;
  x1: number;
  /** partes del frente, de abajo hacia arriba, en fracción del alto */
  cells: { h: number; kind: 'puerta' | 'cajon' | 'abierto' }[];
  /** el frente es más bajo que la fila (por ejemplo, el de encima de la nevera) */
  short: boolean;
}
export interface KRow { fronts: KFront[]; px: number; heightPx: number; x0px?: number; y0px?: number }
export interface KitchenSketch {
  /** separación entre alacenas y bajos (salpicadero), en fracción del alto del dibujo */
  gap: number;
  base: KRow | null;
  upper: KRow | null;
  fridge: { side: 'left' | 'right'; px: number } | null;
  confidence: number;
}

interface Seg { x: number; y0: number; y1: number }

/** Trazo: oscuro y sin color (lápiz o marcador negro). Si no hay color, se usa solo la luminosidad. */
export function inkMask(rgba: ArrayLike<number>, w: number, h: number): Uint8Array {
  const lum = new Float32Array(w * h);
  const sat = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    sat[i] = (mx - mn) / (mx + 1);
  }
  // fondo = mediana; trazo = bastante más oscuro que el fondo
  const sorted = Array.from(lum).filter((_, i) => i % 7 === 0).sort((a, b) => a - b);
  const bg = sorted[Math.floor(sorted.length * 0.5)] ?? 200;
  const th = Math.min(150, bg - 55);
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (lum[i] < th && sat[i] < 0.32) ink[i] = 1;
  return ink;
}

/** Tramos verticales de trazo (tolera un pulso algo torcido y cortes pequeños) */
export function verticalSegments(E: Uint8Array, w: number, h: number, minLen: number): Seg[] {
  const out: Seg[] = [];
  for (let x = 1; x < w - 1; x++) {
    let start = -1, miss = 0, last = -1;
    for (let y = 0; y <= h; y++) {
      const hit = y < h && (E[y * w + x] || E[y * w + x - 1] || E[y * w + x + 1]);
      if (hit) { if (start < 0) start = y; last = y; miss = 0; }
      else if (start >= 0 && ++miss > Math.max(3, Math.round(h * 0.018))) { // tolera cortes del trazo (lápiz suave, manijas)
        if (last - start >= minLen) out.push({ x, y0: start, y1: last });
        start = -1; miss = 0;
      }
    }
  }
  // una línea dibujada ocupa varias columnas: se juntan las vecinas que se solapan (sin pasar de 5 px de grosor,
  // para que una cara sombreada no arrastre la línea de al lado)
  out.sort((a, b) => a.x - b.x);
  const merged: (Seg & { x0: number; len: number })[] = [];
  for (const s of out) {
    const m = merged.find((q) => s.x - q.x0 <= 5 && Math.abs(q.x - s.x) <= 3 && Math.min(q.y1, s.y1) - Math.max(q.y0, s.y0) > 0.5 * Math.min(q.y1 - q.y0, s.y1 - s.y0));
    if (m) {
      if (s.y1 - s.y0 > m.len) { m.x = s.x; m.len = s.y1 - s.y0; }
      m.y0 = Math.min(m.y0, s.y0); m.y1 = Math.max(m.y1, s.y1);
    } else merged.push({ ...s, x0: s.x, len: s.y1 - s.y0 });
  }
  return merged;
}

/** Densidad de trazo en un rectángulo (las caras sombreadas tienen mucho trazo) */
function density(E: Uint8Array, w: number, x0: number, y0: number, x1: number, y1: number): number {
  let n = 0, t = 0;
  for (let y = Math.round(y0); y < Math.round(y1); y += 1) for (let x = Math.round(x0); x < Math.round(x1); x += 1) { t++; n += E[y * w + x]; }
  return t ? n / t : 0;
}

/** Líneas casi horizontales (inclinadas por la perspectiva) que cruzan un frente: devuelve su altura en el centro */
function crossLines(E: Uint8Array, w: number, x0: number, x1: number, y0: number, y1: number, need = 0.78): number[] {
  const found: number[] = [];
  const span = x1 - x0;
  if (span < 6) return found;
  const xa = Math.round(x0 + span * 0.12), xb = Math.round(x1 - span * 0.12);
  for (let yc = Math.round(y0 + 3); yc < y1 - 3; yc++) {
    let best = 0;
    for (let k = -0.4; k <= 0.4001; k += 0.05) {
      let hit = 0, tot = 0;
      for (let x = xa; x <= xb; x++) {
        const y = Math.round(yc + k * (x - (x0 + x1) / 2));
        if (y < y0 || y >= y1) continue;
        tot++;
        if (E[y * w + x] || E[(y - 1) * w + x] || E[(y + 1) * w + x]) hit++;
      }
      if (tot > 4) best = Math.max(best, hit / tot);
    }
    if (best >= need) found.push(yc);
  }
  // juntar las de la misma línea
  const out: number[] = [];
  for (const y of found) if (!out.length || y - out[out.length - 1] > Math.max(3, (y1 - y0) * 0.06)) out.push(y); else out[out.length - 1] = (out[out.length - 1] + y) / 2;
  return out;
}

/** Inclinación del borde de arriba de una zona: en perspectiva, los frentes y las caras laterales se inclinan al revés */
function edgeSlope(E: Uint8Array, w: number, a: number, b: number, y0: number, y1: number, anchor: 'top' | 'bottom'): number | null {
  const H = y1 - y0, span = b - a;
  if (span < 6) return null;
  let best = 0, slope: number | null = null;
  const xa = Math.round(a + span * 0.1), xb = Math.round(b - span * 0.1), xc = (a + b) / 2;
  const ys: number[] = [];
  if (anchor === 'top') for (let yc = Math.round(y0 - H * 0.2); yc < y0 + H * 0.35; yc++) ys.push(yc);
  else for (let yc = Math.round(y1 + H * 0.3); yc > y1 - H * 0.35; yc--) ys.push(yc);
  for (const yc of ys) {
    for (let k = -0.9; k <= 0.9001; k += 0.05) {
      let hit = 0, tot = 0;
      for (let x = xa; x <= xb; x++) {
        const y = Math.round(yc + k * (x - xc));
        if (y < 1 || y >= E.length / w - 1) continue;
        tot++;
        if (E[y * w + x] || E[(y - 1) * w + x] || E[(y + 1) * w + x]) hit++;
      }
      // la más externa con buena cobertura gana (es el borde, no un entrepaño)
      if (tot > 4 && hit / tot > 0.8 && hit / tot > best + 0.05) { best = hit / tot; slope = k; }
    }
    if (slope !== null && best > 0.9) break;
  }
  return slope;
}

const SHADE = 0.2;

/** Un frente con dos o más cajones dibujados es una cajonera: todo cajones */
function cajonera(cells: KFront['cells']): KFront['cells'] {
  const drawers = cells.filter((c) => c.kind === 'cajon').length >= 2 || (cells.length >= 3 && cells.every((c) => c.h < 0.42 && c.kind !== 'abierto'));
  return drawers ? cells.map((c) => ({ ...c, kind: 'cajon' as const })) : cells;
} // densidad a partir de la cual una zona está sombreada (cara lateral o hueco abierto)

let debugRow: ((v: unknown) => void) | undefined;
function readRow(E: Uint8Array, w: number, segs: Seg[], y0: number, y1: number, exclude: [number, number][], anchor: 'top' | 'bottom', over?: [number, number]): KRow | null {
  const H = y1 - y0;
  // bordes de frentes: verticales que cubren buena parte de la fila
  // Borde de la fila (arriba en alacenas, abajo en bajos): en perspectiva es una recta inclinada.
  // Se ajusta con las verticales largas (Theil-Sen, resistente a trazos sueltos) y un borde de frente
  // es una vertical que llega a esa recta: así no cuentan la estufa, la grifería, el texto ni las líneas de un nicho.
  const long = segs.filter((s) => Math.min(s.y1, y1) - Math.max(s.y0, y0) >= H * 0.6);
  const yAt = (s: Seg) => (anchor === 'top' ? s.y0 : s.y1);
  let k = 0;
  if (long.length >= 2) {
    const ks: number[] = [];
    for (let i2 = 0; i2 < long.length; i2++) for (let j2 = i2 + 1; j2 < long.length; j2++) if (Math.abs(long[j2].x - long[i2].x) > 4) ks.push((yAt(long[j2]) - yAt(long[i2])) / (long[j2].x - long[i2].x));
    ks.sort((a, b) => a - b);
    k = ks.length ? Math.max(-0.6, Math.min(0.6, ks[Math.floor(ks.length / 2)])) : 0;
  }
  const cs = long.map((s) => yAt(s) - k * s.x).sort((a, b) => a - b);
  const c = cs.length ? cs[Math.floor(cs.length / 2)] : anchor === 'top' ? y0 : y1;
  const edges = segs.filter((s) => {
    const cov = Math.min(s.y1, y1) - Math.max(s.y0, y0);
    return cov >= H * 0.25 && Math.abs(yAt(s) - (c + k * s.x)) < H * 0.2;
  }).map((s) => s.x)
    .filter((x) => !exclude.some(([a, b]) => x > a + 2 && x < b - 2));
  // donde empieza la nevera también termina un frente
  for (const [a, b] of exclude) { if (a > 0) edges.push(a + 2); if (b < w) edges.push(b - 2); }
  edges.sort((a, b) => a - b);
  const xs: number[] = [];
  for (const x of edges) if (!xs.length || x - xs[xs.length - 1] > Math.max(4, w * 0.012)) xs.push(x); else xs[xs.length - 1] = (xs[xs.length - 1] + x) / 2;
  if (xs.length < 2) return null;
  // zonas entre bordes; las sombreadas de las puntas son caras laterales
  let regions = xs.slice(0, -1).map((a, i) => ({ a, b: xs[i + 1] }))
    .filter((r) => r.b - r.a > w * 0.025 && !exclude.some(([a, b]) => r.a >= a - 2 && r.b <= b + 2));
  // caras laterales en las puntas: sombreadas, o con el borde de arriba inclinado al revés que los frentes
  const slopes = regions.map((r) => edgeSlope(E, w, r.a, r.b, y0, y1, anchor));
  const sl = slopes.filter((x): x is number => x !== null).sort((a, b) => a - b);
  const main = sl.length ? sl[Math.floor(sl.length / 2)] : 0;
  const side = (i: number) => {
    const r = regions[i], k = slopes[i];
    // sombreada y sin líneas de cajones adentro (una cajonera también tiene mucho trazo)
    if (density(E, w, r.a + 2, y0 + H * 0.3, r.b - 2, y1 - H * 0.15) > SHADE && crossLines(E, w, r.a, r.b, y0 + H * 0.1, y1 - H * 0.05).length < 2) return true;
    return k !== null && Math.abs(k - main) > 0.3 && Math.sign(k) !== Math.sign(main);
  };
  debugRow?.({ slopes, main });
  let lo = 0, hi = regions.length;
  while (lo < hi && side(lo)) lo++;
  while (hi > lo && side(hi - 1)) hi--;
  regions = regions.slice(lo, hi);
  debugRow?.(regions.map((r) => ({ a: Math.round(r.a), b: Math.round(r.b), d: Math.round(density(E, w, r.a + 2, y0 + H * 0.3, r.b - 2, y1 - H * 0.15) * 100) })));
  if (!regions.length) return null;
  const X0 = regions[0].a, X1 = regions[regions.length - 1].b, RW = X1 - X0;
  // frente "corto" (como la alacena sobre la nevera): su borde mide menos de la mitad del borde más largo de la fila
  const maxEdge = Math.max(...regions.flatMap((r) => [r.a, r.b]).map((x) => {
    const own = segs.filter((q) => Math.abs(q.x - x) < 4 && Math.min(q.y1, y1) - Math.max(q.y0, y0) > H * 0.2);
    return own.length ? Math.max(...own.map((q) => Math.min(q.y1, y1 + H * 0.1) - Math.max(q.y0, y0))) : 0;
  }), 1);
  const rawFronts = regions.map((r) => {
    // alto propio del frente: el de sus dos bordes
    // alto propio del frente: el de su borde más corto (el de encima de la nevera es más bajo que la fila)
    const edgeLen = (x: number) => {
      const own = segs.filter((s) => Math.abs(s.x - x) < 4 && Math.min(s.y1, y1) - Math.max(s.y0, y0) > H * 0.2);
      return own.length ? { a: Math.max(y0, Math.min(...own.map((s) => s.y0))), b: Math.min(y1 + H * 0.1, Math.max(...own.map((s) => s.y1))) } : { a: y0, b: y1 };
    };
    const la = edgeLen(r.a), lb = edgeLen(r.b);
    const ownEdge = la.b - la.a < lb.b - lb.a ? la : lb;
    const fy0 = ownEdge.a, fy1 = ownEdge.b;
    // encima de la nevera (o con un borde mucho más corto que el resto) = alacena baja
    const cx = (r.a + r.b) / 2;
    const short = over ? cx > over[0] && cx < over[1] : fy1 - fy0 < Math.min(H, maxEdge) * 0.4;
    // líneas que cruzan el frente; en una columna angosta pegada a una cara sombreada se buscan en cada mitad
    const span = r.b - r.a, ly0 = fy0 + (fy1 - fy0) * 0.06, ly1 = fy1 - (fy1 - fy0) * 0.06;
    let lines = short ? [] : crossLines(E, w, r.a, r.b, ly0, ly1);
    if (!short && lines.length < 2) {
      for (const [a, b] of [[r.a, r.a + span * 0.6], [r.b - span * 0.6, r.b]]) {
        const l = crossLines(E, w, a, b, ly0, ly1, 0.6);
        if (l.length >= 2 && l.length > lines.length) lines = l;
      }
    }
    const ys = [fy0, ...lines, fy1];
    const cellsTopDown = ys.slice(0, -1).map((ya, i) => {
      const yb = ys[i + 1];
      // se mide por dentro, lejos de los bordes (los bordes dibujados no cuentan como sombreado)
      const d = density(E, w, r.a + span * 0.12, ya + (yb - ya) * 0.18, r.b - span * 0.12, yb - (yb - ya) * 0.18);
      return { h: (yb - ya) / (fy1 - fy0), d, rel: 0 };
    });
    // en los bajos, lo "abierto" que queda arriba es el mesón con la estufa o el lavaplatos y abajo el zócalo: no es parte del frente
    if (anchor === 'bottom') {
      while (cellsTopDown.length > 1 && cellsTopDown[0].d > SHADE && cellsTopDown[0].h < 0.35) cellsTopDown.shift();
      while (cellsTopDown.length > 1 && cellsTopDown[cellsTopDown.length - 1].d > SHADE && cellsTopDown[cellsTopDown.length - 1].h < 0.3) cellsTopDown.pop();
      const tot = cellsTopDown.reduce((t, c) => t + c.h, 0);
      for (const c of cellsTopDown) c.h /= tot;
    }
    return { x0: (r.a - X0) / RW, x1: (r.b - X0) / RW, raw: cellsTopDown.reverse(), short: anchor === 'top' && short };
  });
  // hueco abierto: bastante más sombreado que las puertas de la misma fila (en un boceto el sombreado es suave)
  const ds = rawFronts.flatMap((f) => f.raw.map((c) => c.d)).sort((a, b) => a - b);
  const med = ds[Math.floor(ds.length / 2)] ?? 0;
  debugRow?.({ med, raw: rawFronts.map((f) => f.raw.map((c) => [Math.round(c.h * 100), Math.round(c.d * 1000)])) });
  const fronts: KFront[] = rawFronts.map((f) => ({
    x0: f.x0, x1: f.x1, short: f.short,
    cells: f.short ? [{ h: 1, kind: 'puerta' as const }] : cajonera(f.raw.map((c, i, arr) => {
      const small = c.h < 0.3;
      const neighbourSmall = (arr[i - 1]?.h ?? 1) < 0.3 || (arr[i + 1]?.h ?? 1) < 0.3;
      const open = arr.length > 1 && c.d > Math.max(0.045, med * 3) && !(small && neighbourSmall);
      const kind: 'puerta' | 'cajon' | 'abierto' = open ? 'abierto' : small && neighbourSmall ? 'cajon' : 'puerta';
      return { h: c.h, kind };
    })),
  }));
  return { fronts, px: RW, heightPx: H, x0px: X0, y0px: y0 } as KRow;
}

export function analyzeKitchenSketch(rgba: ArrayLike<number>, w: number, h: number, debug?: (k: string, v: unknown) => void): KitchenSketch | null {
  if (w < 60 || h < 60) return null;
  const E = inkMask(rgba, w, h);
  const segs = verticalSegments(E, w, h, h * 0.05);
  if (segs.length < 4) return null;

  const top = Math.min(...segs.map((s) => s.y0)), bottom = Math.max(...segs.map((s) => s.y1));
  const drawH = bottom - top;

  // Filas: cuántas verticales cubren cada altura; el valle del medio es el salpicadero
  const cover = new Array<number>(h + 2).fill(0);
  for (const s of segs) for (let y = s.y0; y <= s.y1; y++) cover[y]++;
  let split = -1, low = Infinity;
  for (let y = Math.round(top + drawH * 0.25); y < top + drawH * 0.7; y++) {
    const v = cover[y] + (cover[y - 1] ?? 0) + (cover[y + 1] ?? 0);
    if (v < low) { low = v; split = y; }
  }
  // lo que cruza el salpicadero de arriba a abajo es la nevera (o una torre)
  const crossing = segs.filter((s) => s.y1 - s.y0 > drawH * 0.35 && s.y0 < split - drawH * 0.06 && s.y1 > split + drawH * 0.12);
  const upperSegs = segs.filter((s) => (s.y0 + s.y1) / 2 < split && !crossing.includes(s));
  const baseSegs = segs.filter((s) => (s.y0 + s.y1) / 2 > split && !crossing.includes(s));
  const band = (all: Seg[], qTop: number, qBottom: number) => {
    if (all.length < 2) return null;
    // solo las verticales más largas (bordes de frentes); las cortas son estufa, grifería, texto o sombreado
    const maxLen = Math.max(...all.map((s) => s.y1 - s.y0));
    let ss = all.filter((s) => s.y1 - s.y0 >= maxLen * 0.55);
    if (ss.length < 3) ss = [...all].sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0)).slice(0, 3);
    const t = ss.map((s) => s.y0).sort((a, b) => a - b), b = ss.map((s) => s.y1).sort((a, b) => a - b);
    return { y0: t[Math.floor((t.length - 1) * qTop)], y1: b[Math.floor((b.length - 1) * qBottom)] };
  };
  // en los bajos, arriba están el mesón, la estufa y la grifería: el borde de los frentes es la mediana
  const ub = band(upperSegs, 0.3, 0.7), bb = band(baseSegs, 0.6, 0.6);
  debug?.('bands', { top, bottom, split, ub, bb, crossing });
  debugRow = debug ? (v) => debug('row', v) : undefined;

  let fridge: KitchenSketch['fridge'] = null;
  const exclude: [number, number][] = [];
  if (crossing.length && bb) {
    const xs = crossing.map((s) => s.x).sort((a, b) => a - b);
    const minX = Math.min(...segs.map((s) => s.x)), maxX = Math.max(...segs.map((s) => s.x));
    const side = (xs[0] + xs[xs.length - 1]) / 2 > (minX + maxX) / 2 ? 'right' : 'left';
    const a = side === 'right' ? xs[0] : minX, b = side === 'right' ? maxX : xs[xs.length - 1];
    if (b - a > (maxX - minX) * 0.08) {
      fridge = { side, px: b - a };
      exclude.push(side === 'right' ? [a - 2, w] : [0, b + 2]);
    }
  }
  const rowSegs = segs.filter((s) => !crossing.includes(s));
  const upper = ub ? readRow(E, w, rowSegs, ub.y0, ub.y1, [], 'top', exclude[0]) : null;
  const base = bb ? readRow(E, w, rowSegs, bb.y0, bb.y1, exclude, 'bottom') : null;
  if (!base && !upper) return null;
  let confidence = 0.3;
  if (base) confidence += 0.3;
  if (upper) confidence += 0.2;
  if (fridge) confidence += 0.1;
  const gap = ub && bb ? Math.max(0, (bb.y0 - ub.y1) / Math.max(1, drawH)) : 0;
  return { gap, base, upper, fridge, confidence: Math.min(0.9, confidence) };
}
