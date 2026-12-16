// Lectura de bocetos y fotos sin conexión: encuentra el marco del mueble y las líneas
// que lo dividen (columnas, entrepaños, puertas partidas). Trabaja sobre una imagen en
// escala de grises ya reducida (unos 400 px), así que es rápido incluso en el celular.

export interface SketchCell {
  /** fracción del alto del marco, 0 = arriba */
  y0: number;
  y1: number;
  /** hay una línea vertical en el medio: dos puertas */
  split: boolean;
}
export interface SketchColumn {
  /** fracción del ancho del marco */
  x0: number;
  x1: number;
  cells: SketchCell[];
}
export interface SketchGrid {
  /** alto / ancho del marco dibujado */
  aspect: number;
  columns: SketchColumn[];
  /** 0 a 1: qué tan claro se leyó el dibujo */
  confidence: number;
  frame: { x0: number; y0: number; x1: number; y1: number };
}

/** Umbral de Otsu sobre un histograma de 256 niveles */
function otsu(gray: ArrayLike<number>): number {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, th = 127;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += i * hist[i];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; th = i; }
  }
  return th;
}

/** Mapa de trazos: tinta (boceto en papel) o bordes (foto) */
function strokeMap(gray: ArrayLike<number>, w: number, h: number): Uint8Array {
  const th = otsu(gray);
  const ink = new Uint8Array(w * h);
  let n = 0;
  for (let i = 0; i < w * h; i++) if (gray[i] < th - 10) { ink[i] = 1; n++; }
  const frac = n / (w * h);
  if (frac > 0.004 && frac < 0.22) return ink; // dibujo de líneas sobre fondo claro
  // foto: bordes con Sobel, se queda con el 12 % más fuerte
  const mag = new Float32Array(w * h);
  const vals: number[] = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = -gray[i - w - 1] - 2 * gray[i - 1] - gray[i + w - 1] + gray[i - w + 1] + 2 * gray[i + 1] + gray[i + w + 1];
    const gy = -gray[i - w - 1] - 2 * gray[i - w] - gray[i - w + 1] + gray[i + w - 1] + 2 * gray[i + w] + gray[i + w + 1];
    mag[i] = Math.hypot(gx, gy);
    if ((x + y) % 3 === 0) vals.push(mag[i]);
  }
  vals.sort((a, b) => a - b);
  const t = Math.max(60, vals[Math.floor(vals.length * 0.88)] ?? 60);
  const edges = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (mag[i] >= t) edges[i] = 1;
  return edges;
}

/** Tramo más largo de trazo en una columna vertical (tolera pulso torcido y pequeños cortes) */
function vRun(E: Uint8Array, w: number, x: number, y0: number, y1: number, tol: number, gap: number): number {
  let best = 0, run = 0, miss = 0;
  for (let y = y0; y < y1; y++) {
    let hit = false;
    for (let dx = -tol; dx <= tol && !hit; dx++) { const xx = x + dx; if (xx >= 0 && xx < w && E[y * w + xx]) hit = true; }
    if (hit) { run += 1 + miss; miss = 0; best = Math.max(best, run); }
    else if (run > 0 && ++miss > gap) { run = 0; miss = 0; }
  }
  return best;
}
function hRun(E: Uint8Array, w: number, h: number, y: number, x0: number, x1: number, tol: number, gap: number): number {
  let best = 0, run = 0, miss = 0;
  for (let x = x0; x < x1; x++) {
    let hit = false;
    for (let dy = -tol; dy <= tol && !hit; dy++) { const yy = y + dy; if (yy >= 0 && yy < h && E[yy * w + x]) hit = true; }
    if (hit) { run += 1 + miss; miss = 0; best = Math.max(best, run); }
    else if (run > 0 && ++miss > gap) { run = 0; miss = 0; }
  }
  return best;
}

/** Junta posiciones cercanas (una línea dibujada ocupa varios píxeles) y devuelve el centro de cada grupo */
function cluster(xs: number[], dist: number): number[] {
  const out: number[][] = [];
  for (const x of [...xs].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && x - last[last.length - 1] <= dist) last.push(x); else out.push([x]);
  }
  return out.map((g) => g.reduce((s, v) => s + v, 0) / g.length);
}

export function analyzeSketch(gray: ArrayLike<number>, w: number, h: number): SketchGrid | null {
  if (w < 40 || h < 40) return null;
  const E = strokeMap(gray, w, h);
  const tol = Math.max(1, Math.round(Math.min(w, h) / 160));

  // 1) Marco: las líneas verticales y horizontales más largas en los extremos
  const vFull: number[] = [];
  for (let x = 0; x < w; x++) if (vRun(E, w, x, 0, h, tol, Math.round(h * 0.03)) >= h * 0.3) vFull.push(x);
  const hFull: number[] = [];
  for (let y = 0; y < h; y++) if (hRun(E, w, h, y, 0, w, tol, Math.round(w * 0.03)) >= w * 0.3) hFull.push(y);
  let confidence = 0.4;
  let L: number, R: number, T: number, B: number;
  const vc = cluster(vFull, Math.max(2, w * 0.015));
  const hc = cluster(hFull, Math.max(2, h * 0.015));
  if (vc.length >= 2 && hc.length >= 2 && vc[vc.length - 1] - vc[0] > w * 0.2 && hc[hc.length - 1] - hc[0] > h * 0.2) {
    [L, R, T, B] = [vc[0], vc[vc.length - 1], hc[0], hc[hc.length - 1]];
    confidence = 0.75;
  } else {
    // sin marco claro: caja que encierra los trazos
    const rows: number[] = [], cols: number[] = [];
    for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x++) n += E[y * w + x]; if (n > w * 0.02) rows.push(y); }
    for (let x = 0; x < w; x++) { let n = 0; for (let y = 0; y < h; y++) n += E[y * w + x]; if (n > h * 0.02) cols.push(x); }
    if (rows.length < 5 || cols.length < 5) return null;
    [L, R, T, B] = [cols[0], cols[cols.length - 1], rows[0], rows[rows.length - 1]];
    confidence = 0.25;
  }
  const FW = R - L, FH = B - T;
  if (FW < 20 || FH < 20) return null;
  const m = Math.max(3, Math.round(Math.min(FW, FH) * 0.04)); // margen para no confundir el marco con divisiones

  // 2) Divisiones verticales de todo el alto: columnas
  const vDiv: number[] = [];
  for (let x = Math.round(L + m); x < R - m; x++) if (vRun(E, w, x, Math.round(T), Math.round(B), tol, Math.round(FH * 0.04)) >= FH * 0.93) vDiv.push(x); // de lado a lado del marco (la línea entre dos puertas no llega a tocarlo)
  let cuts = [L, ...cluster(vDiv, Math.max(2, FW * 0.02)), R];
  // columnas muy angostas (menos del 6 %): son trazos dobles, se juntan
  cuts = cuts.filter((c, i) => i === 0 || i === cuts.length - 1 || (c - cuts[i - 1] > FW * 0.06 && cuts[cuts.length - 1] - c > FW * 0.06));

  const columns: SketchColumn[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const cx0 = cuts[i], cx1 = cuts[i + 1], cw = cx1 - cx0;
    // 3) Líneas horizontales que cruzan la columna: entrepaños / separación de partes
    const hDiv: number[] = [];
    const ix0 = Math.round(cx0 + Math.max(2, cw * 0.08)), ix1 = Math.round(cx1 - Math.max(2, cw * 0.08));
    for (let y = Math.round(T + m); y < B - m; y++) if (hRun(E, w, h, y, ix0, ix1, tol, Math.round(cw * 0.06)) >= (ix1 - ix0) * 0.8) hDiv.push(y);
    let ys = [T, ...cluster(hDiv, Math.max(2, FH * 0.015)), B];
    ys = ys.filter((v, k) => k === 0 || k === ys.length - 1 || (v - ys[k - 1] > FH * 0.035 && ys[ys.length - 1] - v > FH * 0.035));
    const cells: SketchCell[] = [];
    for (let k = 0; k < ys.length - 1; k++) {
      const y0 = ys[k], y1 = ys[k + 1], ch = y1 - y0;
      // 4) ¿línea vertical en el medio de la celda? = dos puertas
      let split = false;
      for (let x = Math.round(cx0 + cw * 0.3); x <= cx1 - cw * 0.3 && !split; x++) {
        if (vRun(E, w, x, Math.round(y0 + 2), Math.round(y1 - 2), tol, Math.round(ch * 0.06)) >= ch * 0.6) split = true;
      }
      cells.push({ y0: (y0 - T) / FH, y1: (y1 - T) / FH, split });
    }
    columns.push({ x0: (cx0 - L) / FW, x1: (cx1 - L) / FW, cells });
  }
  const lines = columns.length - 1 + columns.reduce((s, c) => s + c.cells.length - 1, 0);
  if (lines > 0) confidence = Math.min(0.95, confidence + 0.1);
  return { aspect: FH / FW, columns, confidence, frame: { x0: L, y0: T, x1: R, y1: B } };
}
