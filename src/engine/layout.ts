// Generador por ambiente: con las medidas de las paredes arma la cocina o el clóset solo.
import { col, sec, uid } from './templates';
import type { CabinetModule, HandleStyle, ModuleExtras, ModuleKind, Room, RoomShape, Section } from './types';

export const BASE_H = 870; // incluye zócalo
export const BASE_D = 560;
export const PLINTH = 100;
export const UP_D = 330;
export const UP_Y = 1450; // altura donde empiezan las alacenas
export const TOWER_D = 580;
export const FRONT_T = 18; // espesor de los frentes
export const CORNER_FILLER = 50; // relleno en la esquina para que abran puertas y tiradores
export const BLIND_BASE = BASE_D + FRONT_T + CORNER_FILLER; // zona ciega abajo (628)
export const BLIND_UP = UP_D + FRONT_T + CORNER_FILLER; // zona ciega arriba (398)
export const CORNER_BASE_W = 1080;
export const CORNER_UP_W = 800;
// esquinero en L de una sola pieza: lo que ocupa en cada pared, medido desde la esquina
export const CORNER_L_BASE = 950;
export const CORNER_L_UP = 650;

export interface KitchenOptions {
  shape: RoomShape;
  wallA: number;
  wallB?: number; // pared derecha (L y U)
  wallC?: number; // pared izquierda (U) o pared de enfrente (paralela)
  height: number; // altura del techo
  roomDepth?: number; // paralela: distancia entre paredes; isla: fondo de la cocina
  fridge: number; // ancho del espacio para nevera (0 = sin nevera)
  tower: boolean; // torre de horno
  uppers: 'normal' | 'vidrio' | 'ninguno';
  uppersToCeiling: boolean;
  islandLength?: number;
  handle: HandleStyle;
  led: boolean;
  boardId: string;
  frontBoardId?: string;
  upperFrontBoardId?: string;
  backId: string;
  /** Cómo se resuelve la esquina en L y U: un solo mueble en L (por defecto) o esquinero ciego */
  corner?: 'L' | 'ciego';
}

export interface LayoutResult {
  modules: CabinetModule[];
  room: Room;
  warnings: string[];
}

type WallId = 'A' | 'B' | 'C' | 'O' | 'I';

interface Ctx {
  o: { boardId: string; frontBoardId?: string; backId: string; handle: HandleStyle };
  A: number; // largo pared A (para ubicar la pared B)
  roomDepth: number;
  modules: CabinetModule[];
}

/** Ubica un módulo en una pared, a "offset" mm desde la esquina de la pared A */
function place(ctx: Ctx, wall: WallId, offset: number, m: Omit<CabinetModule, 'position' | 'id'>, y = 0, zIsland = 0): CabinetModule {
  let position: CabinetModule['position'];
  switch (wall) {
    case 'B': position = { x: ctx.A, y, z: offset, rotY: -90 }; break; // pared derecha, mira hacia la izquierda
    case 'C': position = { x: 0, y, z: offset + m.width, rotY: 90 }; break; // pared izquierda, mira a la derecha
    case 'O': position = { x: offset + m.width, y, z: ctx.roomDepth, rotY: 180 }; break; // pared de enfrente
    case 'I': position = { x: offset + m.width, y, z: zIsland, rotY: 180 }; break; // isla, frente hacia la pared A
    default: position = { x: offset, y, z: 0, rotY: 0 };
  }
  const full: CabinetModule = { ...m, id: uid('m'), position, wall };
  ctx.modules.push(full);
  return full;
}

function mod(ctx: Ctx, kind: ModuleKind, name: string, width: number, height: number, depth: number, sections: Section[], extras: ModuleExtras = {}, frontBoardId?: string, columns?: ReturnType<typeof col>[]): Omit<CabinetModule, 'position' | 'id'> {
  return {
    name, kind, width: Math.round(width), height, depth,
    plinth: kind === 'bajo' || kind === 'torre' ? PLINTH : 0,
    boardId: ctx.o.boardId, frontBoardId: frontBoardId ?? ctx.o.frontBoardId, backId: ctx.o.backId,
    columns: columns ?? [col(sections)], extras, handle: ctx.o.handle,
    backRails: kind === 'alto' ? 'arriba' : undefined,
  };
}

/** Marca un relleno de esquina en el mueble más cercano a la esquina */
function addFiller(ctx: Ctx, from: number, side: 'fillerLeft' | 'fillerRight', near: 'first' | 'last') {
  const placed = ctx.modules.slice(from).filter((m) => m.kind !== 'electro');
  const m = near === 'first' ? placed[0] : placed[placed.length - 1];
  if (m) m.extras = { ...(m.extras ?? {}), [side]: CORNER_FILLER };
}

interface BaseItem { type: 'sink' | 'cooktop' | 'drawers' | 'doors'; width: number }

/** Reparte una pared de muebles bajos: lavaplatos, estufa, cajonero y puertas */
export function planBaseRun(length: number, need: { sink?: boolean; cooktop?: boolean }): { items: BaseItem[]; fits: boolean } {
  const fixed: BaseItem[] = [];
  let sink = need.sink ? 900 : 0;
  let cook = need.cooktop ? 800 : 0;
  let drawers = 450;
  // si no cabe, se van reduciendo
  if (sink + cook + drawers > length) drawers = 0;
  if (sink + cook > length) { if (cook) cook = 600; if (sink) sink = 800; }
  const fits = sink + cook <= length;
  if (!fits) return { items: [], fits };
  let rem = length - sink - cook - drawers;
  if (drawers && rem > 0 && rem < 300) { drawers += rem; rem = 0; }
  const doors: BaseItem[] = [];
  if (rem >= 300) {
    const n = Math.ceil(rem / 840);
    const w = Math.floor(rem / n);
    for (let i = 0; i < n; i++) doors.push({ type: 'doors', width: i === n - 1 ? rem - w * (n - 1) : w });
    rem = 0;
  }
  if (rem > 0) {
    // sobrante pequeño: lo absorbe el lavaplatos o la estufa
    if (sink) sink += rem; else if (cook) cook += rem; else doors.push({ type: 'doors', width: rem });
  }
  if (drawers) fixed.push({ type: 'drawers', width: drawers });
  if (cook) fixed.push({ type: 'cooktop', width: cook });
  const half = Math.ceil(doors.length / 2);
  const items: BaseItem[] = [...fixed, ...doors.slice(0, half)];
  if (sink) items.push({ type: 'sink', width: sink });
  items.push(...doors.slice(half));
  return { items, fits };
}

function baseModule(ctx: Ctx, it: BaseItem): Omit<CabinetModule, 'position' | 'id'> {
  const H = BASE_H;
  switch (it.type) {
    case 'sink': return mod(ctx, 'bajo', 'Bajo lavaplatos', it.width, H, BASE_D, [sec('puertas', it.width > 500 ? 2 : 1)], { countertop: true, sink: true });
    case 'cooktop': return mod(ctx, 'bajo', 'Bajo estufa', it.width, H, BASE_D, [sec('cajones', 2)], { countertop: true, cooktop: true });
    case 'drawers': return mod(ctx, 'bajo', 'Bajo cajonero', it.width, H, BASE_D, [sec('cajones', 3)], { countertop: true });
    default: return mod(ctx, 'bajo', 'Bajo puertas', it.width, H, BASE_D, [sec('puertas', it.width > 500 ? 2 : 1, 'auto', { shelves: 1 })], { countertop: true });
  }
}

function upperHeight(o: KitchenOptions) {
  return o.uppersToCeiling ? Math.max(500, o.height - UP_Y) : Math.min(720, o.height - UP_Y);
}

/** Esquinero ciego: una parte con puerta y otra con tapa fija que queda escondida detrás de la otra pared */
function cornerBase(ctx: Ctx, blind: 'left' | 'right') {
  const doorCol = col([sec('puertas', 1, 'auto', { shelves: 1 })]);
  const blindCol = col([sec('ciego', 1)], BLIND_BASE - 1.5 * FRONT_T);
  return mod(ctx, 'bajo', 'Bajo esquinero', CORNER_BASE_W, BASE_H, BASE_D, [], { countertop: true }, undefined, blind === 'right' ? [doorCol, blindCol] : [blindCol, doorCol]);
}
function cornerUpper(ctx: Ctx, blind: 'left' | 'right', o: KitchenOptions) {
  const doorCol = col([sec('puertas', 1, 'auto', { shelves: 1, glass: o.uppers === 'vidrio' })]);
  const blindCol = col([sec('ciego', 1)], BLIND_UP - 1.5 * FRONT_T);
  return mod(ctx, 'alto', 'Alacena esquinera', CORNER_UP_W, upperHeight(o), UP_D, [], { led: o.led }, o.upperFrontBoardId, blind === 'right' ? [doorCol, blindCol] : [blindCol, doorCol]);
}

/** Las puertas sencillas junto a una esquina abren hacia afuera de la esquina:
 *  así, con todas las puertas abiertas, no se cruzan con las de la otra pared. */
function hingeAwayFromCorners(mods: CabinetModule[], o: KitchenOptions, A: number) {
  const near = 1400; // solo los muebles cercanos a la esquina
  for (const m of mods) {
    if (m.corner || !m.wall || m.wall === 'isla') continue;
    let start = Infinity; // distancia de la punta local x=0 a una esquina
    let end = Infinity; // distancia de la punta local x=ancho a una esquina
    const two = o.shape === 'L' || o.shape === 'U';
    if (m.wall === 'A') {
      if (o.shape === 'U') start = m.position.x;
      if (two) end = A - (m.position.x + m.width);
    } else if (m.wall === 'B' && two) {
      start = m.position.z;
    } else if (m.wall === 'C' && o.shape === 'U') {
      end = m.position.z - m.width; // en la pared C el ancho corre hacia la pared A
    }
    const d = Math.min(start, end);
    if (d > near) continue;
    m.hingeSide = start <= end ? 'right' : 'left';
  }
}

/** Esquinero en L: un solo mueble que ocupa toda la esquina, con puerta en cada cara */
function cornerLBase(ctx: Ctx, side: 'left' | 'right') {
  return { ...mod(ctx, 'bajo', 'Esquinero en L', CORNER_L_BASE, BASE_H, BASE_D, [sec('puertas', 2, 'auto', { shelves: 1 })], { countertop: true }), corner: { side, length: CORNER_L_BASE } };
}
function cornerLUpper(ctx: Ctx, side: 'left' | 'right', o: KitchenOptions) {
  return { ...mod(ctx, 'alto', 'Alacena esquinera en L', CORNER_L_UP, upperHeight(o), UP_D, [sec('puertas', 2, 'auto', { shelves: upperHeight(o) > 900 ? 2 : 1, glass: o.uppers === 'vidrio' })], { led: o.led }, o.upperFrontBoardId), corner: { side, length: CORNER_L_UP } };
}

/** Alacenas sobre una pared; deja la campana donde va la estufa */
function upperRun(ctx: Ctx, wall: WallId, start: number, length: number, o: KitchenOptions, hoodCenter: number | null) {
  if (o.uppers === 'ninguno' || length < 300) return;
  const upH = upperHeight(o);
  const glass = o.uppers === 'vidrio';
  const fill = (from: number, len: number) => {
    if (len < 250) return;
    const n = Math.ceil(len / 840);
    const w = Math.floor(len / n);
    for (let i = 0; i < n; i++) {
      const wi = i === n - 1 ? len - w * (n - 1) : w;
      place(ctx, wall, from + i * w, mod(ctx, 'alto', glass ? 'Alacena con vidrio' : 'Alacena', wi, upH, UP_D, [sec('puertas', wi > 500 ? 2 : 1, 'auto', { shelves: 1, glass })], { led: o.led }, o.upperFrontBoardId), UP_Y);
    }
  };
  if (hoodCenter === null) { fill(start, length); return; }
  const hw = 600;
  const hx = Math.min(Math.max(start, hoodCenter - hw / 2), start + length - hw);
  fill(start, hx - start);
  place(ctx, wall, hx, mod(ctx, 'alto', 'Alacena campana', hw, Math.max(300, upH - 360), UP_D, [sec('puertas', 2)], { hood: true, led: o.led }, o.upperFrontBoardId), UP_Y + 360);
  fill(hx + hw, start + length - (hx + hw));
}

function towerAndFridge(ctx: Ctx, wall: WallId, start: number, o: KitchenOptions): number {
  let x = start;
  const towerH = o.uppers === 'ninguno' ? 2100 : UP_Y + (o.uppersToCeiling ? Math.max(500, o.height - UP_Y) : Math.min(720, o.height - UP_Y));
  if (o.fridge > 0) {
    place(ctx, wall, x, { ...mod(ctx, 'electro', 'Nevera', o.fridge, 1800, 680, []), extras: { appliance: 'nevera' } });
    x += o.fridge;
  }
  if (o.tower) {
    place(ctx, wall, x, mod(ctx, 'torre', 'Torre horno', 600, Math.min(towerH, o.height), TOWER_D, [sec('cajones', 2, 520), sec('hueco', 1, 590, { label: 'Horno' }), sec('hueco', 1, 400, { label: 'Microondas' }), sec('puertas', 1)]));
    x += 600;
  }
  return x - start;
}

function baseRun(ctx: Ctx, wall: WallId, start: number, length: number, need: { sink?: boolean; cooktop?: boolean }, warnings: string[], label: string): number | null {
  const { items, fits } = planBaseRun(length, need);
  if (!fits) {
    warnings.push(`La pared ${label} no alcanza: quedan ${Math.round(length)} mm y se necesitan al menos ${(need.sink ? 800 : 0) + (need.cooktop ? 600 : 0)} mm.`);
    return null;
  }
  let x = start;
  let cookCenter: number | null = null;
  for (const it of items) {
    place(ctx, wall, x, baseModule(ctx, it));
    if (it.type === 'cooktop') cookCenter = x + it.width / 2;
    x += it.width;
  }
  return cookCenter;
}

export function generateKitchen(o: KitchenOptions): LayoutResult {
  const warnings: string[] = [];
  const A = o.wallA;
  const roomDepth = o.shape === 'paralela' ? (o.roomDepth ?? 2400) : o.shape === 'isla' ? (o.roomDepth ?? 3200) : 0;
  const ctx: Ctx = { o: { boardId: o.boardId, frontBoardId: o.frontBoardId, backId: o.backId, handle: o.handle }, A, roomDepth, modules: [] };
  const walls: Room['walls'] = [{ id: 'A', length: A }];

  if (o.shape === 'lineal' || o.shape === 'isla') {
    const used = towerAndFridge(ctx, 'A', 0, o);
    const cook = baseRun(ctx, 'A', used, A - used, { sink: true, cooktop: o.shape === 'lineal' }, warnings, 'A');
    upperRun(ctx, 'A', used, A - used, o, o.shape === 'lineal' ? cook : null);
    if (o.shape === 'isla') {
      const len = Math.min(o.islandLength ?? 2000, A - 600);
      const zBack = BASE_D + 1050 + BASE_D;
      if (zBack + 300 + 600 > roomDepth) warnings.push('La cocina tiene poco fondo para la isla: deja al menos 1 m de paso.');
      place(ctx, 'I', (A - len) / 2, mod(ctx, 'bajo', 'Isla', len, BASE_H, BASE_D, [sec('cajones', 3)], { countertop: true, cooktop: true, overhang: 300 }), 0, zBack);
    }
  } else if (o.shape === 'L' && o.corner !== 'ciego') {
    const B = o.wallB ?? 2400;
    walls.push({ id: 'B', length: B });
    const used = towerAndFridge(ctx, 'A', 0, o);
    // pared A: muebles + esquinero en L que sigue por la pared B
    baseRun(ctx, 'A', used, A - used - CORNER_L_BASE, { sink: true }, warnings, 'A');
    place(ctx, 'A', A - CORNER_L_BASE, cornerLBase(ctx, 'right'));
    if (o.uppers !== 'ninguno') {
      upperRun(ctx, 'A', used, A - used - CORNER_L_UP, o, null);
      place(ctx, 'A', A - CORNER_L_UP, cornerLUpper(ctx, 'right', o), UP_Y);
    }
    // pared B: empieza donde termina el esquinero, sin espacios
    const cook = baseRun(ctx, 'B', CORNER_L_BASE, B - CORNER_L_BASE, { cooktop: true }, warnings, 'B');
    upperRun(ctx, 'B', CORNER_L_UP, B - CORNER_L_UP, o, cook);
  } else if (o.shape === 'L') {
    const B = o.wallB ?? 2400;
    walls.push({ id: 'B', length: B });
    const used = towerAndFridge(ctx, 'A', 0, o);
    // pared A: muebles + esquinero ciego al final (la esquina queda detrás de la pared B)
    baseRun(ctx, 'A', used, A - used - CORNER_BASE_W, { sink: true }, warnings, 'A');
    place(ctx, 'A', A - CORNER_BASE_W, cornerBase(ctx, 'right'));
    const upStart = used;
    if (o.uppers !== 'ninguno') {
      upperRun(ctx, 'A', upStart, A - upStart - CORNER_UP_W, o, null);
      place(ctx, 'A', A - CORNER_UP_W, cornerUpper(ctx, 'right', o), UP_Y);
    }
    // pared B: empieza después de la zona ciega, con un relleno en la esquina
    let from = ctx.modules.length;
    const cook = baseRun(ctx, 'B', BLIND_BASE, B - BLIND_BASE, { cooktop: true }, warnings, 'B');
    addFiller(ctx, from, 'fillerLeft', 'first');
    from = ctx.modules.length;
    upperRun(ctx, 'B', BLIND_UP, B - BLIND_UP, o, cook);
    addFiller(ctx, from, 'fillerLeft', 'first');
  } else if (o.shape === 'U' && o.corner !== 'ciego') {
    const B = o.wallB ?? 2400;
    const C = o.wallC ?? 2400;
    walls.push({ id: 'B', length: B }, { id: 'C', length: C });
    // pared A: esquineros en L en las dos puntas
    place(ctx, 'A', 0, cornerLBase(ctx, 'left'));
    baseRun(ctx, 'A', CORNER_L_BASE, A - 2 * CORNER_L_BASE, { sink: true }, warnings, 'A');
    place(ctx, 'A', A - CORNER_L_BASE, cornerLBase(ctx, 'right'));
    if (o.uppers !== 'ninguno') {
      place(ctx, 'A', 0, cornerLUpper(ctx, 'left', o), UP_Y);
      upperRun(ctx, 'A', CORNER_L_UP, A - 2 * CORNER_L_UP, o, null);
      place(ctx, 'A', A - CORNER_L_UP, cornerLUpper(ctx, 'right', o), UP_Y);
    }
    const cook = baseRun(ctx, 'B', CORNER_L_BASE, B - CORNER_L_BASE, { cooktop: true }, warnings, 'B');
    upperRun(ctx, 'B', CORNER_L_UP, B - CORNER_L_UP, o, cook);
    // pared izquierda: nevera y torre al fondo (lejos de la esquina)
    const usedC = o.fridge + (o.tower ? 600 : 0);
    const runC = C - CORNER_L_BASE - usedC;
    if (runC >= 300) baseRun(ctx, 'C', CORNER_L_BASE, runC, {}, warnings, 'C');
    if (C - CORNER_L_UP - usedC >= 300) upperRun(ctx, 'C', CORNER_L_UP, C - CORNER_L_UP - usedC, o, null);
    towerAndFridge(ctx, 'C', C - usedC, o);
  } else if (o.shape === 'U') {
    const B = o.wallB ?? 2400;
    const C = o.wallC ?? 2400;
    walls.push({ id: 'B', length: B }, { id: 'C', length: C });
    // pared A: esquineros en las dos puntas
    place(ctx, 'A', 0, cornerBase(ctx, 'left'));
    baseRun(ctx, 'A', CORNER_BASE_W, A - 2 * CORNER_BASE_W, { sink: true }, warnings, 'A');
    place(ctx, 'A', A - CORNER_BASE_W, cornerBase(ctx, 'right'));
    if (o.uppers !== 'ninguno') {
      place(ctx, 'A', 0, cornerUpper(ctx, 'left', o), UP_Y);
      upperRun(ctx, 'A', CORNER_UP_W, A - 2 * CORNER_UP_W, o, null);
      place(ctx, 'A', A - CORNER_UP_W, cornerUpper(ctx, 'right', o), UP_Y);
    }
    let from = ctx.modules.length;
    const cook = baseRun(ctx, 'B', BLIND_BASE, B - BLIND_BASE, { cooktop: true }, warnings, 'B');
    addFiller(ctx, from, 'fillerLeft', 'first');
    from = ctx.modules.length;
    upperRun(ctx, 'B', BLIND_UP, B - BLIND_UP, o, cook);
    addFiller(ctx, from, 'fillerLeft', 'first');
    // pared izquierda: nevera y torre al fondo (lejos de la esquina); en la pared C el lado de la esquina es el derecho del mueble
    const usedC = o.fridge + (o.tower ? 600 : 0);
    const runC = C - BLIND_BASE - usedC;
    from = ctx.modules.length;
    if (runC >= 300) baseRun(ctx, 'C', BLIND_BASE, runC, {}, warnings, 'C');
    addFiller(ctx, from, 'fillerRight', 'first');
    from = ctx.modules.length;
    if (C - BLIND_UP - usedC >= 300) upperRun(ctx, 'C', BLIND_UP, C - BLIND_UP - usedC, o, null);
    addFiller(ctx, from, 'fillerRight', 'first');
    towerAndFridge(ctx, 'C', C - usedC, o);
  } else {
    // paralela: lavaplatos y estufa en A; nevera, torre y alacenas enfrente
    const C = o.wallC ?? A;
    walls.push({ id: 'O', length: C });
    const cook = baseRun(ctx, 'A', 0, A, { sink: true, cooktop: true }, warnings, 'A');
    upperRun(ctx, 'A', 0, A, o, cook);
    const used = towerAndFridge(ctx, 'O', 0, o);
    if (C - used >= 300) {
      baseRun(ctx, 'O', used, C - used, {}, warnings, 'de enfrente');
      upperRun(ctx, 'O', used, C - used, o, null);
    }
    if (roomDepth - 2 * BASE_D < 900) warnings.push('El pasillo entre los muebles queda de menos de 90 cm.');
  }

  hingeAwayFromCorners(ctx.modules, o, A);
  return { modules: ctx.modules, room: { shape: o.shape, walls, height: o.height, depth: roomDepth || undefined }, warnings };
}

// ---------------- Clósets ----------------

export interface ClosetOptions {
  length: number;
  height: number;
  depth: number;
  doors: 'batientes' | 'abierto' | 'corredizas';
  slidingMount?: 'externa' | 'interna';
  slidingCenter?: 'izquierda' | 'derecha';
  drawers: boolean;
  empotrado?: boolean; // entre paredes: sin fondo, marcos a la pared y maletero corrido (o aparte si el techo es alto)
  handle: HandleStyle;
  boardId: string;
  frontBoardId?: string;
  backId: string;
}

type ClosetBody = 'largo' | 'doble' | 'cajones' | 'zapatero';

function closetSections(type: ClosetBody, doors: boolean, w: number, H: number): Section[] {
  const n = w > 550 ? 2 : 1;
  const top = sec(doors ? 'puertas' : 'estantes', doors ? n : 1, 420, { label: 'Maletero' });
  const area = (kind: 'largo' | 'doble') => doors
    ? (kind === 'largo' ? [sec('puertas', n, 'auto', { rails: 1, label: 'Colgadero largo' })] : [sec('puertas', n, Math.round((H - 520) / 2), { rails: 1 }), sec('puertas', n, 'auto', { rails: 1 })])
    : (kind === 'largo' ? [sec('abierto', 1, 'auto', { rails: 1, label: 'Colgadero largo' })] : [sec('abierto', 1, Math.round((H - 520) / 2), { rails: 1 }), sec('abierto', 1, 'auto', { rails: 1 })]);
  switch (type) {
    case 'largo': return [...area('largo'), top];
    case 'doble': return [...area('doble'), top];
    case 'cajones': return [sec('cajones', 3, 560), doors ? sec('puertas', n, 'auto', { shelves: 3 }) : sec('estantes', 3), top];
    default: return [doors ? sec('puertas', n, 'auto', { shelves: 6, label: 'Zapatero' }) : sec('estantes', 7, 'auto', { label: 'Zapatero' }), top];
  }
}

/** Secciones detrás de puertas corredizas: los cajones van por dentro */
function slidingSections(type: ClosetBody, H: number): Section[] {
  const top = sec('puertas', 1, 420, { label: 'Maletero' });
  switch (type) {
    case 'largo': return [sec('puertas', 1, 'auto', { rails: 1, label: 'Colgadero largo' }), top];
    case 'doble': return [sec('puertas', 1, Math.round((H - 520) / 2), { rails: 1 }), sec('puertas', 1, 'auto', { rails: 1 }), top];
    case 'cajones': return [sec('puertas', 1, 620, { innerDrawers: 3, label: 'Cajonera interna' }), sec('puertas', 1, 'auto', { shelves: 3 }), top];
    default: return [sec('puertas', 1, 'auto', { shelves: 6, label: 'Zapatero' }), top];
  }
}

export function generateCloset(o: ClosetOptions): LayoutResult {
  if (o.empotrado) return generateBuiltIn(o);
  const warnings: string[] = [];
  const ctx: Ctx = { o: { boardId: o.boardId, frontBoardId: o.frontBoardId, backId: o.backId, handle: o.handle }, A: o.length, roomDepth: 0, modules: [] };
  if (o.doors === 'corredizas') {
    // un solo mueble con varios cuerpos por dentro y hojas corredizas por delante
    const n = Math.max(1, Math.ceil(o.length / 1000));
    const H = Math.min(o.height, 2480);
    const order: ClosetBody[] = n === 1 ? ['cajones'] : n === 2 ? ['doble', 'cajones'] : ['largo', 'cajones', 'doble', 'zapatero'];
    const columns = Array.from({ length: n }, (_, i) => {
      const type = o.drawers || order[i % order.length] !== 'cajones' ? order[i % order.length] : 'zapatero';
      return col(slidingSections(type, H));
    });
    const leaves = Math.max(2, Math.ceil(o.length / 1000));
    place(ctx, 'A', 0, { ...mod(ctx, 'closet', 'Clóset con corredizas', o.length, H, o.depth, [], {}, undefined, columns), plinth: 80, sliding: leaves, slidingMount: o.slidingMount ?? 'externa', ...(leaves % 2 === 1 ? { slidingCenter: o.slidingCenter ?? 'derecha' } : {}) });
    if (o.length > 4000) warnings.push('Clóset de más de 4 m: los rieles corredizos se venden por tramos, revisa empalmes.');
    return { modules: ctx.modules, room: { shape: 'lineal', walls: [{ id: 'A', length: o.length }], height: o.height }, warnings };
  }
  const n = Math.max(1, Math.ceil(o.length / 1000));
  const w = Math.floor(o.length / n);
  const H = Math.min(o.height, 2480);
  const order: ClosetBody[] = n === 1 ? ['cajones'] : n === 2 ? ['doble', 'cajones'] : ['largo', 'cajones', 'doble', 'zapatero'];
  for (let i = 0; i < n; i++) {
    const type = o.drawers || order[i % order.length] !== 'cajones' ? order[i % order.length] : 'zapatero';
    const wi = i === n - 1 ? o.length - w * (n - 1) : w;
    const names: Record<ClosetBody, string> = { largo: 'Cuerpo colgadero largo', doble: 'Cuerpo colgadero doble', cajones: 'Cuerpo cajonera', zapatero: 'Cuerpo zapatero' };
    place(ctx, 'A', i * w, { ...mod(ctx, 'closet', names[type], wi, H, o.depth, closetSections(type, o.doors === 'batientes', wi, H)), plinth: 80 });
  }
  if (o.height > 2560) warnings.push(`El techo mide ${o.height} mm: los laterales llegan a 2,48 m (lo que da la hoja). Para llegar al techo agrega un maletero aparte arriba.`);
  return { modules: ctx.modules, room: { shape: 'lineal', walls: [{ id: 'A', length: o.length }], height: o.height }, warnings };
}

/** Clóset empotrado: un solo mueble de pared a pared, sin fondo, con marcos a la pared y maletero arriba.
 *  Colgadores a los lados y cajones o zapatera en el centro (así los cajones se apoyan en divisores, no en la pared). */
function generateBuiltIn(o: ClosetOptions): LayoutResult {
  const warnings: string[] = [];
  const ctx: Ctx = { o: { boardId: o.boardId, frontBoardId: o.frontBoardId, backId: o.backId, handle: o.handle }, A: o.length, roomDepth: 0, modules: [] };
  const H = o.height;
  // hasta 2,5 m el maletero va corrido (los laterales suben); más alto, el maletero es una caja aparte
  const aparte = H > 2500;
  const th = aparte ? Math.min(900, Math.max(450, H - 2250)) : 450;
  const bodyH = H - th;
  if (aparte && bodyH > 2530) warnings.push(`El cuerpo de abajo mide ${bodyH} mm: los laterales no salen de la hoja. Sube el maletero.`);
  const n = Math.max(1, Math.ceil(o.length / 900));
  const base: ClosetBody[] = n === 1 ? ['largo'] : n === 2 ? ['largo', o.drawers ? 'cajones' : 'zapatero'] : ['largo', o.drawers ? 'cajones' : 'zapatero', ...Array.from({ length: n - 3 }, (_, i): ClosetBody => (i % 2 === 0 ? 'zapatero' : 'largo')), 'doble'];
  const sliding = o.doors === 'corredizas';
  const strip = (secs: Section[]) => secs.filter((q) => q.label !== 'Maletero');
  const columns = base.map((type) => col(strip(sliding ? slidingSections(type, bodyH + 420) : closetSections(type, o.doors === 'batientes', o.length / n, bodyH + 420))));
  const names: Record<string, string> = { batientes: 'Clóset empotrado', corredizas: 'Clóset empotrado con corredizas', abierto: 'Vestier empotrado' };
  const leaves = Math.max(2, Math.ceil(o.length / 1000));
  place(ctx, 'A', 0, {
    ...mod(ctx, 'closet', names[o.doors], o.length, H, o.depth, [], {}, undefined, columns), plinth: 80, back: 'sin',
    builtIn: { left: true, right: true }, trunk: { height: th, mode: aparte ? 'aparte' : 'corrido', ...(o.doors === 'abierto' ? { open: true } : {}) },
    ...(sliding ? { sliding: leaves, slidingMount: o.slidingMount ?? 'externa', ...(leaves % 2 === 1 ? { slidingCenter: o.slidingCenter ?? 'derecha' } : {}) } : {}),
  });
  warnings.push('Clóset empotrado: mide el hueco de pared a pared en 3 alturas y usa la medida menor; deja unos 5 mm de holgura a cada lado.');
  return { modules: ctx.modules, room: { shape: 'lineal', walls: [{ id: 'A', length: o.length }], height: o.height }, warnings };
}
