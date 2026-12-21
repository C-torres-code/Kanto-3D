import type { BackBoard, Board, CabinetModule, Edges, HardwareCount, Part, PartRole, Settings, Warning } from './types';
import { DEFAULT_SETTINGS } from './catalog';

export const SLIDE_LENGTHS = [250, 300, 350, 400, 450, 500, 550];
export const SLIDE_CLEARANCE = 13; // por lado
const SHELF_SETBACK = 20; // estantes móviles retirados del frente
const TRAVESANO = 100; // ancho de travesaños
const INNER_DRAWER_SLOT = 180; // alto de cada cajón interno detrás de puertas
/** la ranura del piso del cajón va a esta distancia del borde de abajo */
export const DRAWER_GROOVE_FROM_EDGE = 15;
const INNER_DRAWER_SETBACK = 25; // cajones internos retirados para que cierre la puerta
const INNER_FRONT_GAP = 3; // luz entre el frente del cajón interno (con reborde) y los laterales
const SLIDING_OVERLAP = 30; // traslape entre hojas corredizas
export const SLIDE_IN_ZONE = 60; // espacio que ocupan las corredizas por dentro (dos rieles)

const E = (l1 = false, l2 = false, a1 = false, a2 = false): Edges => ({ l1, l2, a1, a2 });
const ALL = E(true, true, true, true);

export function hingesForDoor(height: number): number {
  if (height <= 900) return 2;
  if (height <= 1600) return 3;
  if (height <= 2000) return 4;
  return 5;
}

/** Pistones (gatos hidráulicos) para una puerta que abre hacia arriba */
export function pistonsForDoor(width: number): number {
  return width > 450 ? 2 : 1;
}

/** Reparte un espacio entre valores fijos y 'auto'. */
export function distribute(values: (number | 'auto')[], available: number): number[] {
  const fixed = values.reduce<number>((s, v) => s + (v === 'auto' ? 0 : v), 0);
  const autos = values.filter((v) => v === 'auto').length;
  if (autos === 0) {
    // sin 'auto': el último absorbe la diferencia
    const out = values.map((v) => v as number);
    if (out.length) out[out.length - 1] += available - fixed;
    return out;
  }
  const each = (available - fixed) / autos;
  return values.map((v) => (v === 'auto' ? each : v));
}

/** Corta un tramo largo en piezas que quepan en la hoja, uniendo de preferencia en los puntos dados (divisores) */
export function splitSpan(start: number, end: number, joints: number[], maxLen: number): [number, number][] {
  const out: [number, number][] = [];
  let s = start;
  const pts = joints.filter((j) => j > start && j < end).sort((a, b) => a - b);
  while (end - s > maxLen + 0.01) {
    const fit = pts.filter((j) => j > s + 1 && j - s <= maxLen);
    const cut = fit.length ? fit[fit.length - 1] : s + maxLen;
    out.push([s, cut]);
    s = cut;
  }
  out.push([s, end]);
  return out;
}

export interface ModuleBuild {
  parts: Part[];
  hardware: HardwareCount;
  warnings: Warning[];
}

export function emptyHardware(): HardwareCount {
  return { hinges: 0, cornerHinges: 0, slidePairs: 0, slideLengths: {}, handles: 0, shelfSupports: 0, screws: 0, legs: 0, glassArea: 0, rails: 0, gasPistons: 0, slidingDoors: 0, slidingRail: 0 };
}

/** ¿Lleva travesaño delantero arriba? Por defecto sí en los muebles con mesón */
export function hasFrontRail(m: CabinetModule): boolean {
  return !!m.frontRailFull || (m.frontRail ?? !!m.extras?.countertop);
}

/** Alto del travesaño delantero (si lo lleva): el que se escoja, o la luz de los frentes (mínimo 40 mm) */
export function frontRailHeight(m: CabinetModule, topGap: number): number {
  return typeof m.frontRailHeight === 'number' && m.frontRailHeight > 0 ? m.frontRailHeight : Math.max(40, topGap);
}

/** Cajas que forman una pieza en 3D: una sola, o dos si lleva destaje (la parte de abajo entera y la de arriba sin el destaje) */
export function partBoxes(p: Part): { size: [number, number, number]; pos: [number, number, number] }[] {
  if (!p.notch) return [{ size: p.size, pos: p.pos }];
  const [sx, sy, sz] = p.size;
  const [x, y, z] = p.pos;
  const h = Math.min(p.notch.h, sy - 1), d = Math.min(p.notch.d, sz - 1);
  return [
    { size: [sx, sy - h, sz], pos: [x, y, z] },
    { size: [sx, h, sz - d], pos: [x, y + sy - h, z] },
  ];
}

/** Luz entre el borde superior del mueble y los frentes.
 *  Con travesaño delantero los frentes bajan (50 mm por defecto); sin él llegan hasta el borde. */
export function frontTopGap(m: CabinetModule, settings: Settings): number {
  if (typeof m.topGap === 'number') return Math.max(0, m.topGap);
  if (!hasFrontRail(m)) return 0;
  return typeof m.frontRailHeight === 'number' && m.frontRailHeight > 0 ? m.frontRailHeight : (settings.counterTopGap ?? 50);
}

/** Fondo hecho de la misma melamina del mueble (mismo calibre, p. ej. 18 mm) */
export const SAME_BOARD_BACK = 'misma-melamina';

export function buildModule(m: CabinetModule, board: Board, back: BackBoard, settings: Settings): ModuleBuild {
  if (m.backId !== SAME_BOARD_BACK) return buildModuleRaw(m, board, back, settings, back.thickness);
  // fondo de melamina: se arma con el espesor de la hoja y sus piezas salen de las mismas hojas del mueble
  const sameBack: BackBoard = { ...back, id: board.id, name: `${board.name} ${board.thickness} mm`, color: board.color, thickness: board.thickness, sheetLength: board.sheetLength, sheetWidth: board.sheetWidth };
  const b = buildModuleRaw(m, board, sameBack, settings, back.thickness);
  for (const p of b.parts) {
    if (p.role !== 'fondo') continue;
    p.material = 'board';
    p.name = p.name.replace('Fondo', 'Fondo en melamina');
  }
  return b;
}

function buildModuleRaw(m: CabinetModule, board: Board, back: BackBoard, settings: Settings, drawerBottomT: number): ModuleBuild {
  const parts: Part[] = [];
  const hw = emptyHardware();
  const warnings: Warning[] = [];
  const warn = (level: Warning['level'], message: string) => warnings.push({ level, moduleName: m.name, message });

  if (m.kind === 'electro') return { parts, hardware: hw, warnings }; // nevera / lavadora: solo se dibuja
  if (m.corner) return buildCornerL(m, board, back, settings);

  const handles = m.handle !== 'sin';
  const t = board.thickness;
  const hasBack = m.back !== 'sin';
  // fondo en ranura (alacenas): laterales, piso y techo van hasta la pared y el fondo entra en una ranura;
  // con colgador de chaflán, la ranura se corre el grosor del tablero para que el colgador quepa detrás del fondo
  const groove = hasBack && !!m.backGroove && m.kind !== 'bajo';
  const cleat = groove && !!m.cleat;
  const grooveIn = cleat ? t : 10; // de la cara de atrás del mueble a la cara de atrás del fondo
  const gd = Math.min(8, Math.floor(t / 2)); // hondo de la ranura
  const bt = groove ? grooveIn + back.thickness : hasBack ? back.thickness : 0; // donde empieza el espacio de adentro
  const bc = groove ? 0 : bt; // donde empiezan laterales, piso y techo
  const g = settings.doorGap;
  const { width: W, height: H, depth: D } = m;
  const p = Math.max(0, m.plinth);
  const yb = p;
  const Hc = H - p;
  const Dc = D - bc;
  const Wi = W - 2 * t;
  const Hi = Hc - 2 * t;
  const y0 = yb + t;
  const topGap = frontTopGap(m, settings);
  const sliding = Math.max(0, Math.round(m.sliding ?? 0));
  const rails = m.backRails ?? 'ninguno';
  const hasRails = rails !== 'ninguno';
  // con travesaños traseros, divisores y estantes van por delante de ellos
  // corredizas por dentro: divisores, entrepaños y cajones se corren hacia atrás para que pasen las hojas
  const slidingIn = sliding > 0 && m.slidingMount === 'interna';
  const zIn = bt + (hasRails ? t : 0);
  const DcIn = D - bt - (hasRails ? t : 0) - (slidingIn ? SLIDE_IN_ZONE : 0);

  let n = 0;
  const add = (
    role: PartRole,
    name: string,
    size: [number, number, number],
    pos: [number, number, number],
    material: Part['material'],
    cut: Part['cut'],
    group?: Part['group'],
  ): Part => {
    const part: Part = { id: `${m.id}-${n++}`, moduleId: m.id, role, name, size, pos, material, cut, group };
    parts.push(part);
    return part;
  };

  if (Wi <= 0 || Hi <= 0 || Dc <= 0) {
    warn('error', 'Las medidas del mueble son demasiado pequeñas.');
    return { parts, hardware: hw, warnings };
  }

  // Columnas (se calculan antes para saber dónde están los divisores)
  const cols = m.columns.length ? m.columns : [{ id: 'c', width: 'auto' as const, sections: [] }];
  const nc = cols.length;
  const colWidths = distribute(cols.map((c) => c.width), Wi - (nc - 1) * t);
  const joints: number[] = [];
  { let jx = t; for (let i = 0; i < nc - 1; i++) { jx += colWidths[i]; joints.push(jx + t / 2); jx += t; } }

  // piezas horizontales largas: si no caben en la hoja se parten en los divisores
  const maxLen = Math.max(board.sheetLength, board.sheetWidth) - 2 * settings.trim;
  // Piso, techo y travesaños de arriba van de lado a lado (por fuera de los laterales):
  // sus puntas se ven por los costados y llevan canto.
  const horizontal = (role: PartRole, name: string, y: number, z: number, depth: number, edges: Edges) => {
    for (const [a, b] of splitSpan(0, W, joints, maxLen)) {
      add(role, name, [b - a, t, depth], [a, y, z], 'board', { length: b - a, width: depth, edges: { ...edges, a1: edges.a1 || a <= 0.5, a2: edges.a2 || b >= W - 0.5 } });
    }
  };

  // Estructura: los laterales van entre el piso y el techo, del mismo alto que los divisores
  const gName = (n: string) => (groove ? `${n} (con ranura para el fondo)` : n);
  add('lateral', gName('Lateral'), [t, Hi, Dc], [0, y0, bc], 'board', { length: Hi, width: Dc, edges: E(true) });
  add('lateral', gName('Lateral'), [t, Hi, Dc], [W - t, y0, bc], 'board', { length: Hi, width: Dc, edges: E(true) });
  horizontal('piso', gName('Piso'), yb, bc, Dc, E(true));
  if (m.kind === 'bajo') {
    const tw = Math.min(TRAVESANO, Dc / 2);
    horizontal('travesano', 'Travesaño', H - t, D - tw, tw, E(true));
    horizontal('travesano', 'Travesaño', H - t, bt, tw, { l1: false, l2: false, a1: false, a2: false });
  } else {
    horizontal('techo', gName('Techo'), H - t, bc, Dc, E(true));
  }
  // Travesaño delantero arriba: tapa la luz que queda sobre puertas y cajones
  const fullRail = hasFrontRail(m) && topGap > 0 && !!m.frontRailFull;
  const railH = hasFrontRail(m) && topGap > 0 ? frontRailHeight(m, topGap) : 0;
  if (hasFrontRail(m) && topGap > 0) {
    const rh = railH;
    // completo: una sola pieza de lateral a lateral (solo se parte si no cabe en la hoja);
    // normal: una pieza por columna, entre laterales y divisores
    const spans: [number, number][] = [];
    if (fullRail) spans.push(...splitSpan(t, W - t, [], maxLen));
    else { let cx = t; for (const cw of colWidths) { spans.push(...splitSpan(cx, cx + cw, [], maxLen)); cx += cw + t; } }
    for (const [a, b] of spans) {
      add('travesano_frontal', 'Travesaño delantero', [b - a, rh, t], [a, H - t - rh, D - t], 'front', { length: b - a, width: rh, edges: E(true) }); // se ve: del color y veta de los frentes
    }
  }
  if (p > 0 && m.plinthBoard !== false) {
    for (const [a, b] of splitSpan(0, W, joints, maxLen)) add('zocalo', 'Zócalo', [b - a, p, t], [a, 0, Math.max(bt, D - 50 - t)], 'board', { length: b - a, width: p, edges: E() });
  }
  if (groove) {
    // fondo en ranura: una pieza entre laterales, piso y techo, más lo que entra en las ranuras (1 mm de holgura por lado)
    const holes = sectionBackHoles(m, t);
    const fw = Wi + 2 * gd - 2, fh = Hi + 2 * gd - 2;
    for (const q of subtractRects({ x: t - gd + 1, y: y0 - gd + 1, w: fw, h: fh }, holes)) {
      add('fondo', 'Fondo en ranura', [q.w, q.h, back.thickness], [q.x, q.y, grooveIn], 'back', { length: q.h, width: q.w, edges: E() });
    }
    if (cleat) {
      // colgador de chaflán: una tira de ~200 mm cortada por la mitad a 45°; la mitad de arriba va en el mueble
      // (entre los laterales, detrás del fondo) y la de abajo se atornilla a la pared: el mueble se cuelga en ella
      const ch = Math.min(100, Math.max(60, Math.round(Hi / 4)));
      add('travesano_trasero', 'Colgador de chaflán 45° (tira cortada por la mitad: una mitad va en el mueble, la otra en la pared)', [Wi, ch, t], [t, H - t - ch, 0], 'board', { length: Wi, width: ch * 2, edges: E() });
      add('travesano_trasero', 'Colgador de chaflán 45° · mitad de la pared', [Wi - 4, ch, t], [t + 2, H - t - 2 * ch + t, -0.5], 'board', null);
    }
  } else if (hasBack) {
    // el fondo de 3 mm se parte en tiras verticales si no cabe en una hoja
    const bLong = Math.max(back.sheetLength, back.sheetWidth) - 2 * settings.trim;
    const bShort = Math.min(back.sheetLength, back.sheetWidth) - 2 * settings.trim;
    const bh = Hc - 4;
    const rows = bh > bLong ? Math.ceil(bh / bLong) : 1;
    const rowH = bh / rows;
    const maxW = rowH <= bShort ? bLong : bShort;
    // espacios abiertos "sin fondo": se recorta el fondo ahí (las tiras que quedan muy delgadas no se cortan)
    const holes = sectionBackHoles(m, t);
    for (let r = 0; r < rows; r++) {
      for (const [a, b] of splitSpan(2, W - 2, joints, maxW)) {
        for (const q of subtractRects({ x: a, y: yb + 2 + r * rowH, w: b - a, h: rowH }, holes)) {
          add('fondo', 'Fondo', [q.w, q.h, bt], [q.x, q.y, 0], 'back', { length: q.h, width: q.w, edges: E() });
        }
      }
    }
  }
  if (rails === 'arriba' || rails === 'ambos') for (const [a, b] of splitSpan(t, W - t, joints, maxLen)) add('travesano_trasero', 'Travesaño trasero', [b - a, TRAVESANO, t], [a, H - t - TRAVESANO, bt], 'board', { length: b - a, width: TRAVESANO, edges: E() });
  if (rails === 'abajo' || rails === 'ambos') for (const [a, b] of splitSpan(t, W - t, joints, maxLen)) add('travesano_trasero', 'Travesaño trasero', [b - a, TRAVESANO, t], [a, y0, bt], 'board', { length: b - a, width: TRAVESANO, edges: E() });

  // Rellenos de esquina (al ras de las puertas)
  const fillerH = Hc - topGap;
  if ((m.extras?.fillerLeft ?? 0) > 0) {
    const f = m.extras!.fillerLeft!;
    add('relleno', 'Relleno de esquina', [f, fillerH, t], [-f, yb, D], 'front', { length: fillerH, width: f, edges: ALL });
  }
  if ((m.extras?.fillerRight ?? 0) > 0) {
    const f = m.extras!.fillerRight!;
    add('relleno', 'Relleno de esquina', [f, fillerH, t], [W, yb, D], 'front', { length: fillerH, width: f, edges: ALL });
  }

  /** Caja de cajón con sus correderas. Devuelve el alto de la caja. */
  const addDrawerBox = (grp: NonNullable<Part['group']>, bx: number, boxW: number, by: number, bh: number, frontZ: number, depthAvail: number, label: string) => {
    const slide = [...SLIDE_LENGTHS].reverse().find((s) => s <= depthAvail - 20);
    if (!slide) { warn('error', 'No hay fondo suficiente para correderas de cajón.'); return; }
    const zb = frontZ - slide;
    // piso del cajón: 'dentro' = del mismo tablero, por dentro de laterales y frente/trasera;
    // 'ranura' = lámina de 3 mm metida en ranuras a 15 mm del borde de abajo, con refuerzo central si el cajón pasa de 550 mm
    const ranura = settings.drawerBottom === 'ranura';
    const rn = (n: string) => (ranura ? `${n} (ranura a ${DRAWER_GROOVE_FROM_EDGE} mm del borde)` : n);
    const inW = boxW - 2 * t, inL = slide - 2 * t;
    add('cajon_lado', rn(`Lateral de ${label}`), [t, bh, slide], [bx, by, zb], 'board', { length: slide, width: bh, edges: E(true) }, grp);
    add('cajon_lado', rn(`Lateral de ${label}`), [t, bh, slide], [bx + boxW - t, by, zb], 'board', { length: slide, width: bh, edges: E(true) }, grp);
    add('cajon_frente_int', rn(`Frente/trasera de ${label}`), [inW, bh, t], [bx + t, by, frontZ - t], 'board', { length: inW, width: bh, edges: E(true) }, grp);
    add('cajon_frente_int', rn(`Frente/trasera de ${label}`), [inW, bh, t], [bx + t, by, zb], 'board', { length: inW, width: bh, edges: E(true) }, grp);
    if (ranura) {
      const gdd = Math.min(8, Math.floor(t / 2)); // hondo de la ranura (1 mm de holgura por lado)
      const pw = inW + 2 * gdd - 2, pl = inL + 2 * gdd - 2;
      const bT = Math.max(3, drawerBottomT);
      add('cajon_fondo', `Piso de ${label} (lámina en ranura)`, [pw, bT, pl], [bx + t - gdd + 1, by + DRAWER_GROOVE_FROM_EDGE, zb + t - gdd + 1], 'back', { length: pl, width: pw, edges: E() }, grp);
      if (boxW > 550) add('cajon_fondo', `Refuerzo central del piso de ${label}`, [t, DRAWER_GROOVE_FROM_EDGE, inL], [bx + boxW / 2 - t / 2, by, zb + t], 'board', { length: inL, width: DRAWER_GROOVE_FROM_EDGE, edges: E() }, grp);
    } else {
      add('cajon_fondo', `Piso de ${label}`, [inW, t, inL], [bx + t, by, zb + t], 'board', { length: inL, width: inW, edges: E() }, grp);
    }
    hw.slidePairs += 1;
    hw.slideLengths[String(slide)] = (hw.slideLengths[String(slide)] || 0) + 1;
    return false;
  };

  if (cols.every((c) => c.width !== 'auto')) {
    const sum = cols.reduce((s, c) => s + (c.width as number), 0);
    if (Math.abs(sum - (Wi - (nc - 1) * t)) > 1) warn('aviso', 'Los anchos de las columnas no suman el ancho interno; la última columna se ajustó.');
  }

  let x0 = t;
  cols.forEach((col, i) => {
    const cw = colWidths[i];
    if (cw < 100) warn('error', `La columna ${i + 1} queda muy angosta (${Math.round(cw)} mm).`);
    if (i < nc - 1) {
      const notch = fullRail && zIn + DcIn > D - t - 0.5 ? { h: railH, d: t } : undefined;
      const dv = add('divisor', notch ? `Divisor (destaje ${Math.round(notch.d)}×${Math.round(notch.h)} arriba al frente)` : 'Divisor', [t, Hi, DcIn], [x0 + cw, y0, zIn], 'board', { length: Hi, width: DcIn, edges: E(true) });
      if (notch) dv.notch = notch;
    }
    const secs = col.sections;
    const ns = secs.length;
    const secHeights = ns ? distribute(secs.map((s) => s.height), Hi - (ns - 1) * t) : [];
    const shelfLimit = t * 45;

    let y = y0;
    secs.forEach((sec, j) => {
      const sh = secHeights[j];
      if (sh < 80) warn('error', `Un espacio de la columna ${i + 1} queda muy bajo (${Math.round(sh)} mm).`);
      if (j < ns - 1) {
        add('estante_fijo', 'Estante fijo', [cw, t, DcIn], [x0, y + sh, zIn], 'board', { length: cw, width: DcIn, edges: E(true) });
        if (cw > shelfLimit) warn('aviso', `Estante fijo de ${Math.round(cw)} mm puede combarse: agrega un divisor.`);
      }

      const left = x0 - (i === 0 ? t : t / 2);
      const right = x0 + cw + (i === nc - 1 ? t : t / 2);
      const bottom = y - (j === 0 ? t : t / 2);
      const top = j === ns - 1 ? y + sh + t - topGap : y + sh + t / 2;
      const fx0 = left + g / 2;
      const fx1 = right - g / 2;
      const fy0 = bottom + g / 2;
      const fy1 = top - g / 2;

      const addShelves = (count: number, fromY = y, toY = y + sh) => {
        const sw = cw - 2;
        const sd = DcIn - SHELF_SETBACK;
        const space = toY - fromY;
        for (let q = 1; q <= count; q++) {
          const yy = fromY + (q * space) / (count + 1) - t / 2;
          add('estante', 'Estante', [sw, t, sd], [x0 + 1, yy, zIn], 'board', { length: sw, width: sd, edges: E(true) });
          hw.shelfSupports += 4;
        }
        if (count > 0 && sw > shelfLimit) warn('aviso', `Estante de ${Math.round(sw)} mm puede combarse con peso: agrega un divisor.`);
      };

      if (sec.kind === 'puertas') {
        const doorIds: string[] = []; // los cajones internos solo se abren con la puerta abierta
        if (!sliding) {
          const c = Math.max(1, Math.min(2, sec.count || 1));
          const dw = (fx1 - fx0 - (c - 1) * g) / c;
          const dh = fy1 - fy0;
          const up = sec.opening === 'arriba';
          for (let k = 0; k < c; k++) {
            const dx = fx0 + k * (dw + g);
            const hinge: 'left' | 'right' = c === 2 ? (k === 0 ? 'left' : 'right') : m.hingeSide ?? (i >= nc / 2 && nc > 1 ? 'right' : 'left');
            const gid = `${m.id}-door-${i}-${j}-${k}`;
            doorIds.push(gid);
            const glass = !!sec.glass;
            const group: Part['group'] = up
              ? { id: gid, type: 'lift', pivot: [dx, fy1, D] }
              : { id: gid, type: 'door', hinge, pivot: [hinge === 'left' ? dx : dx + dw, fy0, D + (glass ? 20 : t)] }; // eje en la cara de afuera: al abrir no se cruza con la vecina
            const door = add('puerta', glass ? 'Puerta de vidrio' : up ? 'Puerta abatible' : 'Puerta', [dw, dh, glass ? 20 : t], [dx, fy0, D], 'front', glass ? null : { length: dh, width: dw, edges: ALL }, group);
            if (glass) { door.glass = true; hw.glassArea += (dw * dh) / 1e6; }
            if (up) {
              hw.gasPistons += pistonsForDoor(dw);
              if (dh > 600) warn('aviso', `Puerta abatible de ${Math.round(dh)} mm de alto: con más de 60 cm cuesta alcanzarla al abrir.`);
            } else {
              hw.hinges += hingesForDoor(dh);
              if (dw > 600) warn('aviso', `Puerta de ${Math.round(dw)} mm de ancho: es muy ancha, mejor divídela en dos.`);
            }
            if (handles) hw.handles += 1;
            if (dh > 2400) warn('aviso', `Puerta de ${Math.round(dh)} mm de alto: puede torcerse.`);
          }
        }
        // cajones internos detrás de las puertas: cuelgan desde abajo del estante (o techo) de arriba.
        // El frente lleva reborde: es más grande que la caja y tapa las correderas, pero queda por dentro de los laterales.
        const k = Math.max(0, Math.min(6, sec.innerDrawers ?? 0));
        if (k > 0) {
          if (k * INNER_DRAWER_SLOT > sh - 60) warn('error', `No caben ${k} cajones internos en un espacio de ${Math.round(sh)} mm.`);
          const frontZ = D - (slidingIn ? SLIDE_IN_ZONE + 5 : INNER_DRAWER_SETBACK);
          const fh = INNER_DRAWER_SLOT - g;
          // Regleta de ajuste (suplemento lateral): separa los cajones del costado para que abran sin chocar
          // con la hoja corrediza estacionada o con la bisagra. Visto de frente ocupa `reg` mm a cada lado.
          const reg = innerDrawerSpacer(m);
          // regleta y suplemento del alto de los cajones, colgados del estante de arriba.
          // La regleta va al frente (tapa el espacio contra el costado) y el suplemento justo detrás de ella,
          // alineado con su borde de adentro: se atornilla a la regleta y al estante de arriba, y ahí van las correderas.
          const zoneH = Math.min(sh, k * INNER_DRAWER_SLOT);
          const zy = y + sh - zoneH;
          if (reg > 0) {
            const supD = frontZ - t - zIn;
            for (const side of [0, 1] as const) {
              const xr = side === 0 ? x0 : x0 + cw - reg;
              add('divisor', 'Regleta de ajuste (cajones internos)', [reg, zoneH, t], [xr, zy, frontZ - t], 'board', { length: zoneH, width: reg, edges: E(true) });
              if (reg >= t) {
                const xs = side === 0 ? x0 + reg - t : x0 + cw - reg; // detrás de la regleta, en su borde de adentro
                add('divisor', 'Suplemento lateral (cajones internos)', [t, zoneH, supD], [xs, zy, zIn], 'board', { length: zoneH, width: supD, edges: E(true) });
              }
            }
            hw.screws += 16;
          }
          const iw = cw - 2 * reg;
          if (iw < 250) warn('error', `Con regletas de ${reg} mm el cajón interno queda de ${Math.round(iw)} mm: muy angosto.`);
          const boxW = iw - 2 * SLIDE_CLEARANCE;
          const frontW = iw - 2 * INNER_FRONT_GAP;
          for (let q = 0; q < k; q++) {
            const gid = `${m.id}-idrawer-${i}-${j}-${q}`;
            const grp = { id: gid, type: 'drawer' as const, after: doorIds.length ? doorIds : undefined };
            const fTop = y + sh - g / 2 - q * INNER_DRAWER_SLOT; // justo debajo del estante de arriba
            const fy = fTop - fh;
            const front = add('frente_cajon', 'Frente de cajón interno', [frontW, fh, t], [x0 + reg + INNER_FRONT_GAP, fy, frontZ - t], 'front', { length: frontW, width: fh, edges: ALL }, grp);
            front.noHandle = true;
            addDrawerBox({ ...grp, after: doorIds.length ? doorIds : undefined }, x0 + reg + SLIDE_CLEARANCE, boxW, fy + 20, fh - 50, frontZ - t, frontZ - t - bt, 'cajón interno');
          }
        }
        addShelves(sec.shelves ?? 0, y, y + sh - k * INNER_DRAWER_SLOT);
      } else if (sec.kind === 'estantes') {
        addShelves(Math.max(0, sec.count));
      } else if (sec.kind === 'ciego') {
        // tapa fija (esquinero ciego): no abre, no lleva bisagras
        add('tapa_ciega', 'Tapa ciega', [fx1 - fx0, fy1 - fy0, t], [fx0, fy0, D], 'front', { length: fy1 - fy0, width: fx1 - fx0, edges: ALL });
      } else if (sec.kind === 'cajones') {
        const c = Math.max(1, sec.count || 1);
        const fh = (fy1 - fy0 - (c - 1) * g) / c;
        const fw = fx1 - fx0;
        if (fh < 100) warn('aviso', `Frentes de cajón de ${Math.round(fh)} mm: quedan muy bajos.`);
        const boxW = cw - 2 * SLIDE_CLEARANCE;
        const space = sh / c;
        const bh = Math.max(60, Math.min(fh - 50, space - 30));
        let inners = 0;
        for (let k = 0; k < c; k++) {
          const fy = fy0 + k * (fh + g);
          const gid = `${m.id}-drawer-${i}-${j}-${k}`;
          const grp = { id: gid, type: 'drawer' as const };
          add('frente_cajon', 'Frente de cajón', [fw, fh, t], [fx0, fy, D], 'front', { length: fw, width: fh, edges: ALL }, grp);
          if (handles) hw.handles += 1;
          const by = Math.max(y + 5, fy + 20);
          if (sec.inner && (!sec.innerAt || sec.innerAt.includes(k))) {
            // Cajón dentro del cajón: el frente de afuera tapa los dos. Abajo va el cajón principal (más bajo)
            // y arriba, detrás del frente, un cajón interno de todo el ancho que llega hasta el tope de arriba.
            // Cada uno con sus correderas: se abre primero el de afuera y después el interno.
            // con travesaño delantero, el cajón interno empieza debajo de él (no se monta encima)
            const railBottom = railH > 0 ? H - t - railH : Infinity;
            const innerTop = Math.min(k === c - 1 ? y + sh - 3 : fy + fh - 5, railBottom - 3);
            const ih = Math.round(Math.max(90, Math.min(160, (innerTop - by) * 0.38)));
            const outerH = innerTop - ih - 8 - by;
            if (outerH >= 60) {
              add('frente_cajon', 'Frente de cajón interno (dentro del cajón)', [cw - 2 * INNER_FRONT_GAP, ih, t], [x0 + INNER_FRONT_GAP, innerTop - ih, D - 2 - t], 'front', { length: cw - 2 * INNER_FRONT_GAP, width: ih, edges: ALL },
                { id: `${gid}-in`, type: 'drawer', after: [gid] }).noHandle = true;
              addDrawerBox({ id: `${gid}-in`, type: 'drawer', after: [gid] }, x0 + SLIDE_CLEARANCE, boxW, innerTop - ih + 15, ih - 30, D - 2 - t, D - bt - t - 2, 'cajón interno');
              addDrawerBox(grp, x0 + SLIDE_CLEARANCE, boxW, by, outerH, D, D - bt, 'cajón');
              inners++;
              continue;
            }
          }
          addDrawerBox(grp, x0 + SLIDE_CLEARANCE, boxW, by, bh, D, D - bt, 'cajón');
        }
        if (sec.inner && inners === 0) warn('aviso', 'Los cajones son muy bajos para llevar cajón interno: el frente debe medir unos 25 cm o más.');
      }
      // tubos de colgar
      const tubes = Math.max(0, sec.rails ?? 0);
      for (let r = 0; r < tubes; r++) {
        const ry = y + sh - 70 - r * Math.max(0, (sh - 140) / Math.max(1, tubes));
        add('tubo', 'Tubo de colgar', [cw - 4, 25, 25], [x0 + 2, ry, zIn + DcIn / 2 - 12], 'metal', null);
        hw.rails += cw / 1000;
      }
      y += sh + t;
    });
    x0 += cw + t;
  });

  // Puertas corredizas: por fuera tapan todo el frente; por dentro van entre los laterales
  if (sliding > 0) {
    const spanX0 = slidingIn ? t : 0;
    const spanW = slidingIn ? Wi : W;
    const ph = slidingIn ? Hi - 40 : Hc - topGap - 40; // descuento de rieles
    const py = slidingIn ? y0 + 10 : yb + 20;
    const pw = (spanW + (sliding - 1) * SLIDING_OVERLAP) / sliding;
    const step = pw - SLIDING_OVERLAP;
    for (let k = 0; k < sliding; k++) {
      const track = k % 2; // hojas alternadas en dos rieles (la 1 va adelante)
      const z = slidingIn ? D - 6 - t - (1 - track) * (t + 6) : D + 6 + track * (t + 6);
      // las hojas de la izquierda corren hacia la derecha y las de la derecha hacia la izquierda;
      // la del centro (si son impares) hacia el lado elegido
      const center = sliding % 2 === 1 && k === (sliding - 1) / 2;
      const toRight = center ? (m.slidingCenter ?? 'derecha') === 'derecha' : k < sliding / 2;
      add('corrediza', 'Puerta corrediza', [pw, ph, t], [spanX0 + k * step, py, z], 'front', { length: ph, width: pw, edges: ALL }, { id: `${m.id}-slide-${k}`, type: 'slide', shift: toRight ? step : -step, track });
    }
    hw.slidingDoors += sliding;
    hw.slidingRail += (2 * spanW) / 1000;
    if (handles) hw.handles += sliding;
    if (pw > 1200) warn('aviso', `Hojas corredizas de ${Math.round(pw)} mm: muy anchas, agrega una hoja más.`);
  }

  // horno empotrado: hueco de 560 a 568 mm de ancho y 585 a 600 mm de alto (horno de 60 cm)
  const ovenLay = m.columns.some((c) => c.sections.some((s) => s.kind === 'hueco' && /horno/i.test(s.label ?? ''))) ? moduleLayout(m, board, settings) : null;
  ovenLay?.columns.forEach((cl, i) => m.columns[i]?.sections.forEach((s, j) => {
    const sl = cl.sections[j];
    if (!sl || s.kind !== 'hueco' || !/horno/i.test(s.label ?? '')) return;
    if (cl.width < 560) warn('error', `El hueco del horno mide ${Math.round(cl.width)} mm de ancho: un horno de 60 cm necesita de 560 a 568 mm. Ensancha esa columna.`);
    else if (cl.width > 580) warn('aviso', `El hueco del horno mide ${Math.round(cl.width)} mm de ancho: lo normal es 560 a 568 mm; quedaría luz a los lados del horno.`);
    if (sl.height < 585) warn('error', `El hueco del horno mide ${Math.round(sl.height)} mm de alto: un horno de 60 cm necesita de 585 a 600 mm.`);
    if (D - bt < 550) warn('aviso', `El horno necesita unos 550 mm de fondo libre; este mueble tiene ${Math.round(D - bt)} mm.`);
  }));
  if (!board.rh && (m.extras?.sink || m.columns.some((c) => c.appliances?.includes('lavaplatos')) || /lavaplatos|lavamanos|baño/i.test(m.name))) {
    warn('aviso', 'Lleva agua cerca: usa melamina RH (resistente a la humedad) en el cuerpo.');
  }

  // Tornillería aproximada y patas niveladoras
  const count = (role: PartRole) => parts.filter((x) => x.role === role).length;
  hw.screws += (count('piso') + count('techo') + count('travesano') + count('divisor') + count('estante_fijo') + count('travesano_trasero') + count('travesano_frontal')) * 8
    + count('zocalo') * 4 + count('tapa_ciega') * 4 + count('relleno') * 4 + hw.hinges * 4 + hw.gasPistons * 4 + hw.handles * 2 + hw.slidePairs * 20 + count('tubo') * 4 + hw.slidingDoors * 8;
  if (p > 0 && onLegs(m)) hw.legs += W > 1000 ? 6 : 4;

  return { parts, hardware: hw, warnings };
}

export function addHardware(a: HardwareCount, b: HardwareCount): HardwareCount {
  const slideLengths = { ...a.slideLengths };
  for (const [k, v] of Object.entries(b.slideLengths)) slideLengths[k] = (slideLengths[k] || 0) + v;
  return {
    hinges: a.hinges + b.hinges,
    cornerHinges: (a.cornerHinges ?? 0) + (b.cornerHinges ?? 0),
    slidePairs: a.slidePairs + b.slidePairs,
    slideLengths,
    handles: a.handles + b.handles,
    shelfSupports: a.shelfSupports + b.shelfSupports,
    screws: a.screws + b.screws,
    legs: a.legs + b.legs,
    glassArea: a.glassArea + b.glassArea,
    rails: a.rails + b.rails,
    gasPistons: a.gasPistons + b.gasPistons,
    slidingDoors: a.slidingDoors + b.slidingDoors,
    slidingRail: a.slidingRail + b.slidingRail,
  };
}

/** Rectángulos que ocupa el mueble en planta (coordenadas locales x, z). El esquinero en L ocupa dos. */
export function moduleFootprint(m: CabinetModule): [number, number, number, number][] {
  const out: [number, number, number, number][] = [[0, 0, m.width, m.depth]];
  if (m.corner && m.corner.length > m.depth) {
    const x0 = m.corner.side === 'right' ? m.width - m.depth : 0;
    out.push([x0, m.depth, x0 + m.depth, m.corner.length]);
  }
  return out;
}

/** Largo mínimo del tramo que dobla en un esquinero en L */
export function cornerMinLength(m: CabinetModule): number {
  return m.depth + 200;
}

/** Esquinero en L de una sola pieza: un cuerpo que ocupa toda la esquina, con una puerta en cada cara.
 *  Se arma para la punta derecha y se refleja si la esquina va a la izquierda. */
function buildCornerL(m: CabinetModule, board: Board, back: BackBoard, settings: Settings): ModuleBuild {
  const parts: Part[] = [];
  const hw = emptyHardware();
  const warnings: Warning[] = [];
  const warn = (level: Warning['level'], message: string) => warnings.push({ level, moduleName: m.name, message });
  const t = board.thickness;
  const hasBack = m.back !== 'sin';
  const bt = hasBack ? back.thickness : 0;
  const g = settings.doorGap;
  const { width: W, height: H, depth: D } = m;
  const L = Math.max(m.corner!.length, cornerMinLength(m));
  const p = Math.max(0, m.plinth);
  const yb = p;
  const Hc = H - p;
  const Hi = Hc - 2 * t;
  const y0 = yb + t;
  const topGap = frontTopGap(m, settings);
  const handles = m.handle !== 'sin';
  const X = W - D; // donde empieza el tramo que dobla
  if (X < 200 || Hi <= 0) {
    warn('error', 'El esquinero en L es muy angosto: el ancho debe ser al menos 20 cm más que el fondo.');
    return { parts, hardware: hw, warnings };
  }
  const sec0 = m.columns[0]?.sections[0];
  const shelves = sec0?.shelves ?? (Hi > 900 ? 2 : 1);
  const glass = !!sec0?.glass;
  let n = 0;
  const add = (role: PartRole, name: string, size: [number, number, number], pos: [number, number, number], material: Part['material'], cut: Part['cut'], leg = false, group?: Part['group']): Part => {
    const part: Part = { id: `${m.id}-${n++}`, moduleId: m.id, role, name, size, pos, material, cut, group };
    if (leg) part.leg = true;
    parts.push(part);
    return part;
  };

  // Cuerpo
  // laterales entre piso y techo; piso y techo en L llegan hasta los bordes de afuera
  add('lateral', 'Lateral', [t, Hi, D - bt], [0, y0, bt], 'board', { length: Hi, width: D - bt, edges: E(true) });
  add('lateral', 'Lateral (punta de la L)', [D - bt, Hi, t], [X, y0, L - t], 'board', { length: Hi, width: D - bt, edges: E(true) }, true);
  for (const [role, name, y] of [['piso', 'Piso', yb], ['techo', 'Techo', H - t]] as const) {
    add(role, `${name} en L (tramo largo)`, [W - bt, t, D - bt], [0, y, bt], 'board', { length: W - bt, width: D - bt, edges: { l1: true, l2: false, a1: true, a2: false } });
    add(role, `${name} en L (tramo corto)`, [D - bt, t, L - D], [X, y, D], 'board', { length: L - D, width: D - bt, edges: { l1: true, l2: false, a1: false, a2: true } }, true);
  }
  const railH = hasFrontRail(m) && topGap > 0 ? frontRailHeight(m, topGap) : 0;
  // Travesaño delantero arriba (con mesón)
  if (hasFrontRail(m) && topGap > 0) {
    const rh = railH;
    add('travesano_frontal', 'Travesaño delantero', [X, rh, t], [t, H - t - rh, D - t], 'front', { length: X, width: rh, edges: E(true) });
    add('travesano_frontal', 'Travesaño delantero', [t, rh, L - t - D], [X, H - t - rh, D], 'front', { length: L - t - D, width: rh, edges: E(true) }, true);
  }
  // Zócalo en las dos caras
  if (p > 0 && m.plinthBoard !== false) {
    const zf = Math.max(bt, D - 50 - t);
    const xf = X + 50;
    add('zocalo', 'Zócalo', [xf + t, p, t], [0, 0, zf], 'board', { length: xf + t, width: p, edges: E() });
    add('zocalo', 'Zócalo', [t, p, L - zf - t], [xf, 0, zf + t], 'board', { length: L - zf - t, width: p, edges: E() }, true);
  }
  // Fondos: uno contra cada pared
  if (hasBack) {
    const bh = Hc - 4;
    add('fondo', 'Fondo', [W - 4, bh, bt], [2, yb + 2, 0], 'back', { length: bh, width: W - 4, edges: E() });
    add('fondo', 'Fondo (pared del lado)', [bt, bh, L - bt - 2], [W - bt, yb + 2, bt], 'back', { length: bh, width: L - bt - 2, edges: E() }, true);
  }
  // Entrepaños en L (dos piezas)
  const space = Hi;
  for (let q = 1; q <= shelves; q++) {
    const yy = y0 + (q * space) / (shelves + 1) - t / 2;
    add('estante', 'Entrepaño en L (tramo largo)', [W - bt - t - 2, t, D - bt - SHELF_SETBACK], [t + 1, yy, bt], 'board', { length: W - bt - t - 2, width: D - bt - SHELF_SETBACK, edges: E(true) });
    add('estante', 'Entrepaño en L (tramo corto)', [D - bt - SHELF_SETBACK - t, t, L - t - D + SHELF_SETBACK - 1], [X + t + SHELF_SETBACK, yy, D - SHELF_SETBACK], 'board', { length: L - t - D + SHELF_SETBACK - 1, width: D - bt - SHELF_SETBACK - t, edges: E(true) }, true);
    hw.shelfSupports += 6;
  }

  // Puertas: dos hojas unidas en la esquina con bisagras esquineras, que abren juntas hacia un lado.
  // Lado largo: la hoja de la cara larga va con bisagras al lateral y la otra se dobla sobre ella.
  // Lado de la punta: al revés.
  const ft = glass ? 20 : t;
  const fy0 = yb + g / 2;
  const fy1 = H - topGap - g / 2;
  const dh = fy1 - fy0;
  const ax0 = g / 2;
  const ax1 = X - ft - g / 2; // la hoja del tramo corto tapa la unión
  const bz0 = D;
  const bz1 = L - g / 2;
  const toLong = (m.cornerOpen ?? 'largo') === 'largo';
  const idA = `${m.id}-door-a`;
  const idB = `${m.id}-door-b`;
  const joint: [number, number, number] = [ax1, fy0, D + ft]; // donde se doblan las dos hojas
  // el eje de la hoja que va al mueble queda por delante de las dos hojas dobladas: al abrir no invade el mueble vecino
  const groupA: Part['group'] = toLong
    ? { id: idA, type: 'door', hinge: 'left', pivot: [ax0, fy0, D + 2 * ft + g / 2] }
    : { id: idA, type: 'fold', hinge: 'right', pivot: joint, parent: idB };
  const groupB: Part['group'] = toLong
    ? { id: idB, type: 'fold', hinge: 'left', pivot: joint, parent: idA, face: 'x-' }
    : { id: idB, type: 'door', hinge: 'right', pivot: [X - 2 * ft - g / 2, fy0, bz1], face: 'x-' };
  const doorA = add('puerta', glass ? 'Puerta de vidrio' : 'Puerta', [ax1 - ax0, dh, ft], [ax0, fy0, D], 'front', glass ? null : { length: dh, width: ax1 - ax0, edges: ALL }, false, groupA);
  const doorB = add('puerta', glass ? 'Puerta de vidrio' : 'Puerta', [ft, dh, bz1 - bz0], [X - ft, fy0, bz0], 'front', glass ? null : { length: dh, width: bz1 - bz0, edges: ALL }, true, groupB);
  // el tirador va solo en la hoja que queda libre
  (toLong ? doorA : doorB).noHandle = true;
  for (const d of [doorA, doorB]) {
    const w = Math.max(d.size[0], d.size[2]);
    if (glass) { d.glass = true; hw.glassArea += (w * dh) / 1e6; }
    if (w < 250) warn('aviso', `Puerta de esquinero de ${Math.round(w)} mm: queda angosta, agranda el mueble.`);
  }
  hw.hinges += hingesForDoor(dh); // la hoja que va al lateral
  hw.cornerHinges += hingesForDoor(dh); // unión de las dos hojas
  if (handles) hw.handles += 1;

  // Reflejo para la esquina izquierda
  if (m.corner!.side === 'left') {
    for (const q of parts) {
      q.pos = [W - q.pos[0] - q.size[0], q.pos[1], q.pos[2]];
      if (q.group?.pivot) q.group.pivot = [W - q.group.pivot[0], q.group.pivot[1], q.group.pivot[2]];
      if (q.group?.hinge) q.group.hinge = q.group.hinge === 'left' ? 'right' : 'left';
      if (q.group?.face) q.group.face = q.group.face === 'x-' ? 'x+' : 'x-';
    }
  }

  const count = (role: PartRole) => parts.filter((x) => x.role === role).length;
  hw.screws += (count('piso') + count('techo') + count('travesano_frontal')) * 8 + count('zocalo') * 4 + (hw.hinges + hw.cornerHinges) * 4 + hw.handles * 2;
  if (p > 0 && onLegs(m)) hw.legs += 6;
  return { parts, hardware: hw, warnings };
}

/** Ancho de la regleta de ajuste (suplemento lateral) de los cajones internos, visto de frente.
 *  Recomendado: 50 a 70 mm con corredizas, 40 a 50 mm con puertas de bisagra. 0 = sin regleta. */
export function innerDrawerSpacer(m: CabinetModule): number {
  if (typeof m.drawerSpacer === 'number') return Math.max(0, m.drawerSpacer);
  if ((m.sliding ?? 0) > 0) return 60;
  return m.kind === 'closet' ? 45 : 0;
}

/** Dónde queda cada columna y cada parte de un mueble (para mostrar y editar sus medidas) */
export interface ModuleLayout {
  columns: { x0: number; width: number; sections: { y0: number; height: number }[] }[];
}
export function moduleLayout(m: CabinetModule, board: Board, settings: Settings): ModuleLayout | null {
  if (m.kind === 'electro' || m.corner) return null;
  const t = board.thickness;
  const yb = Math.max(0, m.plinth);
  const Hi = m.height - yb - 2 * t;
  const Wi = m.width - 2 * t;
  if (Wi <= 0 || Hi <= 0) return null;
  const cols = m.columns.length ? m.columns : [{ id: 'c', width: 'auto' as const, sections: [] }];
  const widths = distribute(cols.map((c) => c.width), Wi - (cols.length - 1) * t);
  let x = t;
  void settings;
  return {
    columns: cols.map((c, i) => {
      const ns = c.sections.length;
      const hs = ns ? distribute(c.sections.map((s) => s.height), Hi - (ns - 1) * t) : [];
      let y = yb + t;
      const sections = hs.map((h) => { const r = { y0: y, height: h }; y += h + t; return r; });
      const col = { x0: x, width: widths[i], sections };
      x += widths[i] + t;
      return col;
    }),
  };
}

export interface Rect { x: number; y: number; w: number; h: number }

/** quita los huecos a un rectángulo; descarta las tiras de menos de 40 mm */
export function subtractRects(r: Rect, holes: Rect[], min = 40): Rect[] {
  let pieces: Rect[] = [r];
  for (const hl of holes) {
    const next: Rect[] = [];
    for (const p of pieces) {
      const x1 = Math.max(p.x, hl.x), x2 = Math.min(p.x + p.w, hl.x + hl.w);
      const y1 = Math.max(p.y, hl.y), y2 = Math.min(p.y + p.h, hl.y + hl.h);
      if (x2 <= x1 || y2 <= y1) { next.push(p); continue; }
      if (y1 > p.y) next.push({ x: p.x, y: p.y, w: p.w, h: y1 - p.y }); // abajo
      if (y2 < p.y + p.h) next.push({ x: p.x, y: y2, w: p.w, h: p.y + p.h - y2 }); // arriba
      if (x1 > p.x) next.push({ x: p.x, y: y1, w: x1 - p.x, h: y2 - y1 }); // izquierda
      if (x2 < p.x + p.w) next.push({ x: x2, y: y1, w: p.x + p.w - x2, h: y2 - y1 }); // derecha
    }
    pieces = next;
  }
  return pieces.filter((p) => p.w >= min && p.h >= min).map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, w: Math.round(p.w * 10) / 10, h: Math.round(p.h * 10) / 10 }));
}

/** zonas del fondo que se quitan: espacios abiertos o estantes marcados "sin fondo" (hasta la mitad del divisor o entrepaño de al lado) */
function sectionBackHoles(m: CabinetModule, t: number): Rect[] {
  if (!m.columns.some((c) => c.sections.some((s) => s.noBack))) return [];
  const lay = moduleLayout(m, { thickness: t } as Board, DEFAULT_SETTINGS);
  if (!lay) return [];
  const out: Rect[] = [];
  lay.columns.forEach((cl, i) => m.columns[i]?.sections.forEach((s, j) => {
    const sl = cl.sections[j];
    if (s.noBack && (s.kind === 'abierto' || s.kind === 'estantes') && sl) out.push({ x: cl.x0 - t / 2, y: sl.y0 - t / 2, w: cl.width + t, h: sl.height + t });
  }));
  return out;
}

/** por dónde se ve de lado a lado (coordenadas del mueble, mm): todo el mueble si no lleva fondo, o los espacios sin fondo */
export function seeThroughRects(m: CabinetModule, t: number): Rect[] {
  if (m.kind === 'electro') return [];
  const yb = Math.max(0, m.plinth);
  if (m.back === 'sin') {
    if (m.corner) return [{ x: t, y: yb + t, w: m.width - 2 * t, h: m.height - yb - 2 * t }];
    const lay = moduleLayout(m, { thickness: t } as Board, DEFAULT_SETTINGS);
    return lay ? lay.columns.flatMap((cl) => cl.sections.length ? cl.sections.map((sl) => ({ x: cl.x0, y: sl.y0, w: cl.width, h: sl.height })) : [{ x: cl.x0, y: yb + t, w: cl.width, h: m.height - yb - 2 * t }]) : [];
  }
  if (m.corner) return [];
  const lay = moduleLayout(m, { thickness: t } as Board, DEFAULT_SETTINGS);
  if (!lay) return [];
  const out: Rect[] = [];
  lay.columns.forEach((cl, i) => m.columns[i]?.sections.forEach((s, j) => {
    const sl = cl.sections[j];
    if (s.noBack && (s.kind === 'abierto' || s.kind === 'estantes') && sl) out.push({ x: cl.x0, y: sl.y0, w: cl.width, h: sl.height });
  }));
  return out;
}

/** El mueble va sobre patas niveladoras (no sobre losa de cemento) */
export function onLegs(m: CabinetModule): boolean {
  return Math.max(0, m.plinth) > 0 && (m.kind === 'bajo' || m.kind === 'torre' || m.kind === 'closet') && (m.support ?? 'patas') === 'patas';
}
