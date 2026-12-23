// Optimizador de guillotina: planos que se cortan con cortes rectos de lado a lado (escuadradora, sierra vertical,
// centro de corte). Etapa 1: la hoja se corta en tiras. Etapa 2: cada tira se corta en columnas. Etapa 3 (opcional):
// en una columna se apilan piezas del mismo ancho y se separan con otro corte.
// Prioriza tiras de piezas con la misma medida, para no mover el tope a cada rato.

export interface GItem { key: string; name: string; length: number; width: number; orient: 'libre' | 'normal' | 'girada' }

export interface GPlaced { item: GItem; x: number; y: number; w: number; h: number; rotated: boolean }
export interface GCut { stage: 1 | 2 | 3; x1: number; y1: number; x2: number; y2: number; label: string }
export interface GSheet { placed: GPlaced[]; cuts: GCut[] }

type Dir = 'x' | 'y'; // x: las tiras van a lo largo de la hoja; y: a lo ancho
type Pref = 'alta' | 'baja'; // pieza libre: con su lado largo atravesando la tira, o a lo largo de ella

interface Opt { u: number; v: number; rot: boolean }
interface CItem { it: GItem; v0: number; vh: number; uw: number; rot: boolean }
interface Col { u0: number; uw: number; items: CItem[] }
interface Strip { v0: number; vh: number; cols: Col[] }

const SORTS: ((a: GItem, b: GItem) => number)[] = [
  (a, b) => Math.max(b.length, b.width) - Math.max(a.length, a.width) || b.length * b.width - a.length * a.width,
  (a, b) => b.length * b.width - a.length * a.width,
  (a, b) => b.width - a.width || b.length - a.length,
  (a, b) => b.length - a.length || b.width - a.width,
];

function run(items: GItem[], dir: Dir, pref: Pref, usableL: number, usableW: number, k: number, stages: 2 | 3, byStrips = false) {
  // con el truco del grosor: cada pieza ocupa su medida + el corte, y el área útil + un corte
  const Umax = (dir === 'x' ? usableL : usableW) + k;
  const Vmax = (dir === 'x' ? usableW : usableL) + k;
  const cache = new Map<GItem, Opt[]>();
  const opts = (it: GItem): Opt[] => {
    const c = cache.get(it);
    if (c) return c;
    const r = optsOf(it);
    cache.set(it, r);
    return r;
  };
  const optsOf = (it: GItem): Opt[] => {
    // en la hoja: normal = largo de la pieza a lo largo de la hoja (x)
    const xy: { w: number; h: number; rot: boolean }[] = [];
    if (it.orient !== 'girada') xy.push({ w: it.length, h: it.width, rot: false });
    if (it.orient !== 'normal' && (it.orient === 'girada' || it.length !== it.width)) xy.push({ w: it.width, h: it.length, rot: true });
    return xy.map((d) => (dir === 'x' ? { u: d.w + k, v: d.h + k, rot: d.rot } : { u: d.h + k, v: d.w + k, rot: d.rot }));
  };
  const rest = [...items];
  const sheets: Strip[][] = [];
  const unplaced: GItem[] = [];
  // byStrips: primero se arman todas las tiras y luego se reparten en las hojas (las más altas primero, en la hoja donde mejor quepan)
  const pending: Strip[] = [];
  while (rest.length) {
    const strips: Strip[] = [];
    let usedV = 0;
    for (;;) {
      const availV = byStrips ? Vmax : Vmax - usedV;
      // la tira la abre la primera pieza (la más grande) que quepa
      let idx = -1;
      let d: Opt | null = null;
      for (let i = 0; i < rest.length; i++) {
        const ds = opts(rest[i]).filter((o) => o.u <= Umax + 1e-6 && o.v <= availV + 1e-6);
        if (!ds.length) continue;
        ds.sort((a, b) => (pref === 'alta' ? b.v - a.v : a.v - b.v));
        idx = i; d = ds[0];
        break;
      }
      if (idx < 0 || !d) break;
      const first = rest.splice(idx, 1)[0];
      const strip: Strip = { v0: usedV, vh: d.v, cols: [] };
      let usedU = 0;
      const addCol = (it: GItem, o: Opt) => {
        const col: Col = { u0: usedU, uw: o.u, items: [{ it, v0: 0, vh: o.v, uw: o.u, rot: o.rot }] };
        usedU += o.u;
        if (stages === 3) {
          // se apilan piezas del mismo ancho en la columna (un corte más las separa)
          let usedCV = o.v;
          for (;;) {
            let bi = -1;
            let bo: Opt | null = null;
            for (let i = 0; i < rest.length; i++) {
              for (const q of opts(rest[i])) {
                // del mismo ancho (o más angosta: un recorte quita el sobrante); primero la que mejor llena el ancho
                if (q.u <= col.uw + 1e-6 && q.v <= strip.vh - usedCV + 1e-6 && (!bo || q.u > bo.u + 0.5 || (Math.abs(q.u - bo.u) < 0.5 && q.v > bo.v))) { bi = i; bo = q; }
              }
            }
            if (bi < 0 || !bo) break;
            const it2 = rest.splice(bi, 1)[0];
            col.items.push({ it: it2, v0: usedCV, vh: bo.v, uw: bo.u, rot: bo.rot });
            usedCV += bo.v;
          }
        }
        strip.cols.push(col);
      };
      addCol(first, d);
      // se llena la tira: primero las piezas que más se acercan al alto de la tira
      for (;;) {
        let bi = -1;
        let bo: Opt | null = null;
        let bs = Infinity;
        for (let i = 0; i < rest.length; i++) {
          for (const q of opts(rest[i])) {
            if (q.u > Umax - usedU + 1e-6 || q.v > strip.vh + 1e-6) continue;
            const s = (strip.vh - q.v) * 1e4 - q.u;
            if (s < bs) { bs = s; bi = i; bo = q; }
          }
        }
        if (bi < 0 || !bo) break;
        addCol(rest.splice(bi, 1)[0], bo);
      }
      strips.push(strip);
      usedV += strip.vh;
      if (byStrips) break;
    }
    if (!strips.length) { unplaced.push(rest.shift()!); continue; }
    if (byStrips) pending.push(...strips);
    else sheets.push(strips);
  }
  if (byStrips) {
    const free: number[] = [];
    for (const st of [...pending].sort((a, b) => b.vh - a.vh)) {
      let bi = -1;
      for (let i = 0; i < sheets.length; i++) if (st.vh <= free[i] + 1e-6 && (bi < 0 || free[i] < free[bi])) bi = i;
      if (bi < 0) { sheets.push([]); free.push(Vmax); bi = sheets.length - 1; }
      st.v0 = Vmax - free[bi];
      free[bi] -= st.vh;
      sheets[bi].push(st);
    }
  }
  return { sheets, unplaced, dir, Umax, Vmax };
}

function toSheet(strips: Strip[], dir: Dir, k: number, usableU: number, usableV: number): GSheet {
  const map = (u: number, v: number, uw: number, vh: number) => (dir === 'x' ? { x: u, y: v, w: uw, h: vh } : { x: v, y: u, w: vh, h: uw });
  const line = (u1: number, v1: number, u2: number, v2: number) => (dir === 'x' ? { x1: u1, y1: v1, x2: u2, y2: v2 } : { x1: v1, y1: u1, x2: v2, y2: u2 });
  const placed: GPlaced[] = [];
  const cuts: GCut[] = [];
  const along = dir === 'x' ? 'a lo largo de la hoja' : 'a lo ancho de la hoja';
  const r = Math.round;
  // etapa 1: tiras
  strips.forEach((s) => {
    const end = s.v0 + s.vh - k;
    if (end < usableV - 0.5) cuts.push({ stage: 1, ...line(0, end + k / 2, usableU, end + k / 2), label: `tira de ${r(s.vh - k)} mm (${along})` });
  });
  // etapa 2: columnas de cada tira
  strips.forEach((s, i) => {
    for (const c of s.cols) {
      const end = c.u0 + c.uw - k;
      if (end < usableU - 0.5) cuts.push({ stage: 2, ...line(end + k / 2, s.v0, end + k / 2, s.v0 + s.vh - k), label: `${r(c.uw - k)} mm en la tira ${i + 1}` });
    }
  });
  // etapa 3: piezas apiladas y recortes
  strips.forEach((s, i) => {
    for (const c of s.cols) {
      for (const ci of c.items) {
        placed.push({ item: ci.it, ...map(c.u0, s.v0 + ci.v0, ci.uw - k, ci.vh - k), rotated: ci.rot });
        const end = ci.v0 + ci.vh - k;
        if (end < s.vh - k - 0.5) cuts.push({ stage: 3, ...line(c.u0, s.v0 + end + k / 2, c.u0 + c.uw - k, s.v0 + end + k / 2), label: `${r(ci.vh - k)} mm (${ci.it.name}, tira ${i + 1})` });
      }
      // recortes: piezas más angostas que su columna
      for (const ci of c.items) {
        if (ci.uw < c.uw - 0.5) cuts.push({ stage: 3, ...line(c.u0 + ci.uw - k / 2, s.v0 + ci.v0, c.u0 + ci.uw - k / 2, s.v0 + ci.v0 + ci.vh - k), label: `recorte: ${r(ci.uw - k)} mm (${ci.it.name})` });
      }
    }
  });
  return { placed, cuts };
}

/** mejor plano de guillotina entre varias formas de ordenar las piezas y de sacar las tiras */
export function guillotine(items: GItem[], usableL: number, usableW: number, k: number, stages: 2 | 3): { sheets: GSheet[]; unplaced: GItem[] } {
  let best: { sheets: GSheet[]; unplaced: GItem[] } | null = null;
  let bestScore = Infinity;
  const area = usableL * usableW;
  for (const dir of ['x', 'y'] as Dir[]) {
    for (const pref of ['alta', 'baja'] as Pref[]) {
      const orders = SORTS.map((sort) => [...items].sort(sort));
      // más intentos: el orden por tamaño con pequeños cambios (siempre los mismos, para que el plano no cambie solo)
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let t = 0; t < 6; t++) {
        const o = [...orders[t % orders.length]];
        for (let s = 0; s < Math.max(2, o.length / 6); s++) { const i = Math.floor(rnd() * o.length), j = Math.min(o.length - 1, i + 1 + Math.floor(rnd() * 4)); [o[i], o[j]] = [o[j], o[i]]; }
        orders.push(o);
      }
      for (const [oi, order] of orders.entries()) for (const byStrips of oi < SORTS.length ? [false, true] : [false]) {
        const res = run(order, dir, pref, usableL, usableW, k, stages, byStrips);
        const sheets = res.sheets.map((st) => toSheet(st, dir, k, dir === 'x' ? usableL : usableW, dir === 'x' ? usableW : usableL));
        const util = sheets.map((s) => s.placed.reduce((a, p) => a + p.w * p.h, 0) / area);
        const nCuts = sheets.reduce((a, s) => a + s.cuts.length, 0);
        // menos hojas; luego el sobrante junto en la última hoja; luego menos cortes
        const score = res.unplaced.length * 1e6 + sheets.length * 1000 - util.reduce((a, u) => a + u * u, 0) + nCuts * 1e-4;
        if (score < bestScore) { bestScore = score; best = { sheets, unplaced: res.unplaced }; }
      }
    }
  }
  return best ?? { sheets: [], unplaced: [] };
}
