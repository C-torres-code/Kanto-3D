import { machineParams, MACHINES, normalizePrices, TIERS } from './catalog';
import { addHardware, buildModule, emptyHardware, moduleObstacles } from './geometry';
import { optimize, type OptimizerPiece } from './optimizer';
import type {
  BackBoard, Board, BudgetLine, CabinetModule, CutMachine, CutPiece, EdgeType, HalfSheet, HardwareCount, MaterialPlan, SheetLayout, Part, Prices, Project, Settings, Tier, TierBudget, Warning,
} from './types';

export interface Catalog {
  boards: Board[];
  backs: BackBoard[];
  prices: Prices;
  settings: Settings;
}

export interface ProjectResult {
  partsByModule: Record<string, Part[]>;
  cutPieces: CutPiece[];
  hardware: HardwareCount;
  warnings: Warning[];
  plans: MaterialPlan[];
  edgeMeters: number;
  edgeByType: Record<EdgeType, number>; // metros de cada cubrecanto (con el extra)
  pieceCount: number;
  budgets: Record<Tier, TierBudget>;
  finishes: FinishQuantities;
}

export function findBoard(c: Catalog, id: string | undefined): Board {
  return c.boards.find((b) => b.id === id) ?? c.boards[0];
}
export function findBack(c: Catalog, id: string | undefined): BackBoard {
  return c.backs.find((b) => b.id === id) ?? c.backs[0];
}

const r = (v: number) => Math.round(v);

/** Solo la geometría (para el 3D), sin precios */
export function computeParts(modules: Project['modules'], boards: Board[], backs: BackBoard[], settings: Settings): Record<string, Part[]> {
  const c = { boards, backs, settings } as Catalog;
  const out: Record<string, Part[]> = {};
  for (const m of modules) out[m.id] = buildModule(m, findBoard(c, m.boardId), findBack(c, m.backId), settings).parts;
  return out;
}

/** Cambia el color de todos los frentes del proyecto */
export function withFronts(project: Project, frontBoardId: string | null): Project {
  if (!frontBoardId) return project;
  return { ...project, modules: project.modules.map((m) => ({ ...m, frontBoardId })) };
}

export function computeProject(project: Project, catalog: Catalog): ProjectResult {
  const { settings, prices } = catalog;
  const partsByModule: Record<string, Part[]> = {};
  let hardware = emptyHardware();
  const warnings: Warning[] = [];
  const pieceMap = new Map<string, CutPiece>();

  for (const m of project.modules) {
    const board = findBoard(catalog, m.boardId);
    const front = findBoard(catalog, m.frontBoardId ?? m.boardId);
    const back = findBack(catalog, m.backId);
    // columnas de la pared que caen dentro del mueble
    const obs = project.room?.columns?.length ? moduleObstacles(m, project.room) : [];
    const b = buildModule(obs.length ? { ...m, obstacles: obs } : m, board, back, settings);
    partsByModule[m.id] = b.parts;
    hardware = addHardware(hardware, b.hardware);
    warnings.push(...b.warnings);

    for (const p of b.parts) {
      if (!p.cut) continue;
      const materialId = p.material === 'back' ? back.id : p.material === 'front' ? front.id : board.id;
      let L = r(p.cut.length);
      let A = r(p.cut.width);
      let e = p.cut.edges;
      let swapped = false;
      const isFront = p.material === 'front';
      // veta vertical u horizontal: el "largo" de la pieza es el sentido de la veta.
      // En piezas paradas (puertas, laterales, frentes) se gira según cómo quiere el cliente ver la veta.
      const grained = p.material === 'front' ? front.grain : p.material === 'board' ? board.grain : false;
      if (grained && p.size[1] > Math.min(p.size[0], p.size[2]) + 0.5) {
        const lengthIsVertical = Math.abs(p.cut.length - p.size[1]) < 1;
        const wantVertical = (project.grainLook ?? 'vertical') === 'vertical';
        // una pieza del cuerpo que al girarle la veta ya no cabe a lo ancho de la hoja (un zócalo largo) se deja con la veta a lo largo
        const mat = p.material === 'front' ? front : board;
        const across = Math.min(mat.sheetLength, mat.sheetWidth) - 2 * (settings.trim ?? 10);
        if (lengthIsVertical !== wantVertical && !(p.material !== 'front' && L > across && L > A)) {
          [L, A] = [A, L];
          e = { l1: e.a1, l2: e.a2, a1: e.l1, a2: e.l2 };
          swapped = true;
        }
      }
      const edgeType = edgeTypeFor(m, p.role);
      const edgeLen = p.cut.edgeMm ?? (+e.l1 + +e.l2) * L + (+e.a1 + +e.a2) * A;
      const finishL = L, finishA = A;
      const sh = pieceShape(p, swapped);
      // medida de corte = medida terminada menos el grosor del cubrecanto en cada lado que lo lleva
      if (settings.edgeDeduct !== false) {
        const th = edgeType === 'rigido' ? settings.edgeThickRigid ?? 3 : settings.edgeThickFlexible ?? 1;
        let [tl, ta] = p.cut.trim ?? [+e.a1 + +e.a2, +e.l1 + +e.l2];
        if (p.cut.trim && swapped) [tl, ta] = [ta, tl];
        L = r(L - th * tl);
        A = r(A - th * ta);
      }
      const edgeMm = p.cut.edgeMm;
      // la forma se ajusta a la medida de corte
      const fx = finishL ? L / finishL : 1, fy = finishA ? A / finishA : 1;
      const shape = sh?.shape?.map(([u, v]) => [Math.round(u * fx), Math.round(v * fy)] as [number, number]);
      const hole = sh?.hole && { x: Math.round(sh.hole.x * fx), y: Math.round(sh.hole.y * fy), w: Math.round(sh.hole.w * fx), h: Math.round(sh.hole.h * fy) };
      const key = `${m.id}|${materialId}|${p.name}|${L}|${A}|${shape ? JSON.stringify(shape) : ''}|${+e.l1}${+e.l2}${+e.a1}${+e.a2}${isFront ? '|f' : ''}|${edgeType}|${edgeMm ?? ''}`;
      const ex = pieceMap.get(key);
      if (ex) ex.qty += 1;
      else pieceMap.set(key, { key, moduleName: m.name, name: p.name, qty: 1, length: L, width: A, edges: { ...e }, ...(edgeMm ? { edgeMm: Math.round(edgeMm) } : {}), edgeType, edgeLen: Math.round(edgeLen), finishLength: finishL, finishWidth: finishA, ...(shape ? { shape } : {}), ...(hole ? { hole } : {}), materialId, materialKind: p.material === 'back' ? 'back' : 'board', front: isFront });
    }
  }

  const cutPieces = [...pieceMap.values()];

  // Optimización por material, con la máquina de corte
  const cut = planCuts(cutPieces, catalog, project);
  const plans = cut.plans;
  warnings.push(...cut.warnings);

  const edgeOf = (cp: CutPiece) => cp.edgeLen ?? cp.edgeMm ?? (+cp.edges.l1 + +cp.edges.l2) * cp.length + (+cp.edges.a1 + +cp.edges.a2) * cp.width;
  const edgeByType = {} as Record<EdgeType, number>;
  for (const ty of ['flexible', 'rigido'] as const) {
    const raw = cutPieces.filter((cp) => (cp.edgeType ?? 'flexible') === ty).reduce((s, cp) => s + cp.qty * edgeOf(cp), 0) / 1000;
    edgeByType[ty] = Math.ceil(raw * (1 + settings.edgeExtraPercent / 100) * 10) / 10;
  }
  const edgeMeters = Math.round((edgeByType.flexible + edgeByType.rigido) * 10) / 10;
  const pieceCount = cutPieces.reduce((s, c) => s + c.qty, 0);

  const finishes = finishQuantities(project);
  const budgets = {} as Record<Tier, TierBudget>;
  for (const tier of TIERS) {
    budgets[tier] = computeBudget(tier, plans, catalog, hardware, edgeByType, prices, settings, finishes, project);
  }

  return { partsByModule, cutPieces, hardware, warnings, plans, edgeMeters, edgeByType, pieceCount, budgets, finishes };
}

export interface FinishQuantities { countertopMeters: number; ledMeters: number; linearMeters: number }

/** Metros de mesón y de LED según los acabados de cada mueble */
export function finishQuantities(project: Project): FinishQuantities {
  let countertop = 0;
  let led = 0;
  let linear = 0;
  for (const m of project.modules) {
    const legLen = m.corner ? Math.max(0, m.corner.length - m.depth) : 0; // tramo que dobla del esquinero en L
    if (m.kind !== 'electro') linear += (m.width + legLen) / 1000;
    if (m.extras?.countertop) countertop += (m.width + legLen) / 1000;
    if (m.extras?.led) led += Math.max(0, m.width - 40) / 1000;
  }
  return { countertopMeters: Math.round(countertop * 100) / 100, ledMeters: Math.round(led * 100) / 100, linearMeters: Math.round(linear * 100) / 100 };
}

function computeBudget(tier: Tier, plans: MaterialPlan[], catalog: Catalog, hw: HardwareCount, edge: Record<EdgeType, number>, rawPrices: Prices, settings: Settings, fin: FinishQuantities, project: Project): TierBudget {
  const prices = normalizePrices(rawPrices);
  const lines: BudgetLine[] = [];
  for (const plan of plans) {
    if (!plan.sheets.length) continue;
    const mat = plan.kind === 'back' ? findBack(catalog, plan.materialId) : findBoard(catalog, plan.materialId);
    const full = plan.sheets.filter((s) => !s.half).length, half = plan.sheets.length - full;
    if (full) lines.push({ label: `Hojas ${plan.materialName}`, qty: full, unit: 'hoja', unitPrice: mat.price, total: full * mat.price });
    if (half) { const hp = halfPrice(mat); lines.push({ label: `Media hoja ${plan.materialName}`, qty: half, unit: 'media hoja', unitPrice: hp, total: half * hp }); }
  }
  const rigidPrice = prices.edgeRigidPerMeter ?? 3500;
  if (edge.flexible > 0) lines.push({ label: edge.rigido > 0 ? 'Cubrecanto flexible (1 mm)' : 'Cubrecanto', qty: edge.flexible, unit: 'm', unitPrice: prices.edgePerMeter, total: Math.round(edge.flexible * prices.edgePerMeter) });
  if (edge.rigido > 0) lines.push({ label: 'Cubrecanto rígido (3 mm)', qty: edge.rigido, unit: 'm', unitPrice: rigidPrice, total: Math.round(edge.rigido * rigidPrice) });
  // "Sin herrajes": solo los muebles (no lleva bisagras, correderas, tiradores, soportes, pistones, kits, rieles ni patas)
  const noHw = tier === 'sin_herrajes';
  const h = prices.hardware[noHw ? 'basico' : tier];
  if (noHw) hw = { ...hw, hinges: 0, cornerHinges: 0, slidePairs: 0, handles: 0, shelfSupports: 0, rails: 0, gasPistons: 0, slidingDoors: 0, slidingRail: 0, legs: 0 };
  if (hw.hinges) lines.push({ label: 'Bisagras', qty: hw.hinges, unit: 'und', unitPrice: h.hinge, total: hw.hinges * h.hinge });
  if (hw.cornerHinges) lines.push({ label: 'Bisagras esquineras', qty: hw.cornerHinges, unit: 'und', unitPrice: h.cornerHinge, total: hw.cornerHinges * h.cornerHinge });
  if (hw.slidePairs) lines.push({ label: 'Correderas (pares)', qty: hw.slidePairs, unit: 'par', unitPrice: h.slidePair, total: hw.slidePairs * h.slidePair });
  if (hw.handles) lines.push({ label: 'Tiradores', qty: hw.handles, unit: 'und', unitPrice: h.handle, total: hw.handles * h.handle });
  if (hw.shelfSupports) lines.push({ label: 'Soportes de estante', qty: hw.shelfSupports, unit: 'und', unitPrice: prices.shelfSupport, total: hw.shelfSupports * prices.shelfSupport });
  if (hw.rails > 0) { const q = Math.ceil(hw.rails * 10) / 10; lines.push({ label: 'Tubos de colgar con soportes', qty: q, unit: 'm', unitPrice: 9000, total: Math.round(q * 9000) }); }
  if (hw.gasPistons) lines.push({ label: 'Gatos hidráulicos (pistones)', qty: hw.gasPistons, unit: 'und', unitPrice: h.gasPiston, total: hw.gasPistons * h.gasPiston });
  if (hw.slidingDoors) lines.push({ label: 'Kit de puerta corrediza (ruedas y guías)', qty: hw.slidingDoors, unit: 'hoja', unitPrice: prices.slidingKitPerDoor, total: hw.slidingDoors * prices.slidingKitPerDoor });
  if (hw.slidingRail > 0) { const q = Math.ceil(hw.slidingRail * 10) / 10; lines.push({ label: 'Riel de corrediza (superior e inferior)', qty: q, unit: 'm', unitPrice: prices.slidingRailPerMeter, total: Math.round(q * prices.slidingRailPerMeter) }); }
  if (hw.legs) lines.push({ label: 'Patas niveladoras', qty: hw.legs, unit: 'und', unitPrice: h.leg, total: hw.legs * h.leg });
  if (hw.screws) lines.push({ label: 'Tornillería (aprox.)', qty: hw.screws, unit: 'und', unitPrice: prices.screw, total: hw.screws * prices.screw });
  if (hw.glassArea > 0) { const q = Math.ceil(hw.glassArea * 100) / 100; lines.push({ label: 'Puertas de vidrio con marco de aluminio', qty: q, unit: 'm²', unitPrice: prices.glassDoorPerM2, total: Math.round(q * prices.glassDoorPerM2) }); }
  if (fin.ledMeters > 0 && prices.ledPerMeter > 0) lines.push({ label: 'Iluminación LED con fuente', qty: fin.ledMeters, unit: 'm', unitPrice: prices.ledPerMeter, total: Math.round(fin.ledMeters * prices.ledPerMeter) });
  if (fin.countertopMeters > 0 && prices.countertopPerMeter > 0) lines.push({ label: 'Mesón', qty: fin.countertopMeters, unit: 'm', unitPrice: prices.countertopPerMeter, total: Math.round(fin.countertopMeters * prices.countertopPerMeter) });

  const materials = lines.reduce((s, l) => s + l.total, 0);
  const mode = project.laborMode ?? 'porcentaje';
  const baseLabor = mode === 'metro' ? fin.linearMeters * prices.laborPerMeter : mode === 'fijo' ? Math.max(0, project.laborValue ?? 0) : materials * (prices.laborPercent / 100);
  const labor = baseLabor * (1 + prices.tierMarkup[tier] / 100);
  const total = roundUp(materials + labor + prices.extras, 1000);
  const deposit = roundUp(total * (settings.depositPercent / 100), 1000);
  return { tier, lines, materials, labor: total - materials - prices.extras, extras: prices.extras, total, deposit };
}

function roundUp(v: number, step: number) {
  return Math.ceil(v / step) * step;
}

export function formatMoney(v: number, currency = 'COP') {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency, maximumFractionDigits: 0 }).format(v);
}

/** cubrecanto de una pieza según el mueble: puertas y frentes de cajón con uno, el resto con otro */
export function edgeTypeFor(m: Pick<CabinetModule, 'edgeBand'>, role: Part['role']): EdgeType {
  const b = m.edgeBand;
  if (!b) return 'flexible';
  if (!b.split) return b.all ?? 'flexible';
  return (role === 'puerta' || role === 'frente_cajon' ? b.doors : b.rest) ?? 'flexible';
}

export function edgeLabel(e: { l1: boolean; l2: boolean; a1: boolean; a2: boolean }, edgeMm?: number, type?: EdgeType) {
  const tag = type === 'rigido' ? ' (rígido)' : '';
  if (edgeMm) return `${Math.round(edgeMm)} mm${tag}`;
  const l = +e.l1 + +e.l2;
  const a = +e.a1 + +e.a2;
  if (!l && !a) return 'sin canto';
  return [l ? `${l}L` : '', a ? `${a}A` : ''].filter(Boolean).join('+') + tag;
}

/** planos de corte de las piezas con una máquina (la de Configuraciones si no se indica) */
export function planCuts(cutPieces: CutPiece[], catalog: Catalog, project: Project, machine: CutMachine = catalog.settings.machine ?? 'escuadradora'): { plans: MaterialPlan[]; warnings: Warning[] } {
  const settings = catalog.settings;
  const mp = machineParams(settings, machine);
  const cnc = machine === 'cnc';
  const warnings: Warning[] = [];
  const byMat = new Map<string, CutPiece[]>();
  for (const cp of cutPieces) {
    const list = byMat.get(cp.materialId) ?? [];
    list.push(cp);
    byMat.set(cp.materialId, list);
  }
  const plans: MaterialPlan[] = [];
  for (const [matId, list] of byMat) {
    const isBack = list[0].materialKind === 'back';
    const mat = isBack ? findBack(catalog, matId) : findBoard(catalog, matId);
    const grain = !isBack && (mat as Board).grain;
    // con veta: todas las piezas la siguen, o solo los frentes (las demás se pueden girar y se aprovecha más la hoja)
    const onlyFronts = project.grainMode === 'frentes';
    for (const cp of list) cp.grain = !!grain && (!onlyFronts || !!cp.front);
    const pcs: OptimizerPiece[] = list.map((cp) => ({ key: cp.key, name: cp.name, length: cp.length, width: cp.width, qty: cp.qty, grain: cp.grain, hole: cp.hole, shape: cnc ? cp.shape : undefined }));
    const label = isBack ? mat.name : `${(mat as Board).brand} ${mat.name} ${(mat as Board).thickness} mm`;
    // el fondo de 3 mm se corta con menos pérdida en la sierra; en la CNC siempre se come la fresa
    const kerf = isBack && !cnc ? Math.min(2, mp.kerf) : mp.kerf;
    const opts = { sheetLength: mat.sheetLength, sheetWidth: mat.sheetWidth, kerf, trim: mp.trim, grain, grainDir: isBack ? 'largo' as const : (mat as Board).grainDir ?? 'largo', mode: cnc ? 'libre' as const : 'guillotina' as const, stages: mp.stages };
    const plan = optimize(pcs, opts, matId, label, isBack ? 'back' : 'board');
    if (mat.half) useHalfSheet(plan, pcs, opts, mat.half);
    plan.machine = machine;
    plans.push(plan);
    for (const u of plan.unplaced) {
      warnings.push({ level: 'error', moduleName: list.find((c) => c.key === u.pieceKey)?.moduleName ?? '', message: `La pieza "${u.name}" (${u.length}×${u.width}) no cabe en la hoja ${label}.` });
    }
  }
  plans.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'board' ? -1 : 1));
  if (machine === 'centro') for (const cp of smallPieces(cutPieces, settings)) warnings.push({ level: 'aviso', moduleName: cp.moduleName, message: `"${cp.name}" (${cp.length}×${cp.width}) es más pequeña que la medida mínima del centro de corte (${mp.minLength}×${mp.minWidth}): pregunta si te la cortan o córtala en el taller.` });
  return { plans, warnings };
}

/** piezas por debajo de la medida mínima del centro de corte */
export function smallPieces(cutPieces: CutPiece[], settings: Settings): CutPiece[] {
  const mp = machineParams(settings, 'centro');
  return cutPieces.filter((cp) => Math.max(cp.length, cp.width) < mp.minLength || Math.min(cp.length, cp.width) < mp.minWidth);
}

export interface MachineCompare { machine: CutMachine; sheets: number; backSheets: number; utilization: number; wasteM2: number; cuts: number; unplaced: number }

/** el mismo proyecto cortado con cada máquina: hojas de melamina, aprovechamiento y sobrante */
export function compareMachines(result: ProjectResult, catalog: Catalog, project: Project, machines: CutMachine[] = MACHINES.filter((m) => m !== 'centro')): MachineCompare[] {
  return machines.map((machine) => {
    const { plans } = planCuts(result.cutPieces.map((c) => ({ ...c })), catalog, project, machine);
    const board = plans.filter((p) => p.kind === 'board');
    const sheets = board.reduce((s, p) => s + sheetCount(p), 0);
    const area = board.reduce((s, p) => s + p.sheets.reduce((a, sh) => a + sh.sheetLength * sh.sheetWidth, 0), 0);
    const used = board.reduce((s, p) => s + p.sheets.reduce((a, sh) => a + sh.usedArea, 0), 0);
    return {
      machine, sheets,
      backSheets: plans.filter((p) => p.kind === 'back').reduce((s, p) => s + sheetCount(p), 0),
      utilization: area ? used / area : 0,
      wasteM2: Math.round((area - used) / 1e4) / 100,
      cuts: board.reduce((s, p) => s + p.sheets.reduce((a, sh) => a + (sh.cuts?.length ?? 0), 0), 0),
      unplaced: plans.reduce((s, p) => s + p.unplaced.length, 0),
    };
  });
}

/** forma de una pieza en L o con frente en diagonal o curvo, en (largo, ancho) de la pieza */
function pieceShape(p: Part, swapped: boolean): { shape: [number, number][]; hole: { x: number; y: number; w: number; h: number } } | null {
  if (!p.nestHole || !p.cut) return null;
  const alongX = Math.abs(p.cut.length - p.size[0]) <= Math.abs(p.cut.length - p.size[2]);
  const Lp = alongX ? p.size[0] : p.size[2], Ap = alongX ? p.size[2] : p.size[0];
  const uv = (x: number, z: number): [number, number] => {
    const q: [number, number] = alongX ? [x - p.pos[0], z - p.pos[2]] : [z - p.pos[2], x - p.pos[0]];
    return swapped ? [q[1], q[0]] : q;
  };
  const [L, A] = swapped ? [Ap, Lp] : [Lp, Ap];
  const h = p.nestHole;
  const a = uv(h.pos[0], h.pos[2]), b = uv(h.pos[0] + h.size[0], h.pos[2] + h.size[2]);
  const cl = (v: number, m: number) => Math.max(0, Math.min(m, v));
  const x0 = cl(Math.min(a[0], b[0]), L), x1 = cl(Math.max(a[0], b[0]), L), y0 = cl(Math.min(a[1], b[1]), A), y1 = cl(Math.max(a[1], b[1]), A);
  const hole = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  if (hole.w < 1 || hole.h < 1) return null;
  let shape: [number, number][];
  if (p.outline?.length) shape = p.outline.map(([x, z]) => uv(x, z));
  else {
    // rectángulo menos el sobrante de la esquina
    const corners: [number, number][] = [[0, 0], [L, 0], [L, A], [0, A]];
    const ci = corners.findIndex(([cx, cy]) => Math.abs(cx - (cx === 0 ? x0 : x1)) < 1 && Math.abs(cy - (cy === 0 ? y0 : y1)) < 1);
    if (ci < 0) return null;
    const [cx, cy] = corners[ci];
    const ix = cx === 0 ? x1 : x0, iy = cy === 0 ? y1 : y0;
    const prev = corners[(ci + 3) % 4], next = corners[(ci + 1) % 4];
    const onEdge = (o: [number, number]): [number, number] => (o[1] === cy ? [ix, cy] : [cx, iy]);
    shape = [];
    corners.forEach((c, i) => { if (i === ci) shape.push(onEdge(prev), [ix, iy], onEdge(next)); else shape.push(c); });
  }
  return { shape, hole };
}

// ---------------------------------------------------------------------------------------------
// Media hoja

/** medidas de la media hoja (sheetLength sigue siendo el lado de la veta) */
export function halfDims(mat: { sheetLength: number; sheetWidth: number }, cut: HalfSheet['cut']): [number, number] {
  return cut === 'ancho' ? [Math.round(mat.sheetLength / 2), mat.sheetWidth] : [mat.sheetLength, Math.round(mat.sheetWidth / 2)];
}
export function halfPrice(mat: { price: number; half?: HalfSheet }): number {
  return mat.half?.price && mat.half.price > 0 ? mat.half.price : Math.round(mat.price / 2);
}
/** hojas de un material, contando la media hoja como 0,5 */
export function sheetCount(plan: MaterialPlan): number {
  return plan.sheets.reduce((s, sh) => s + (sh.half ? 0.5 : 1), 0);
}
/** "4", "4½", "½" */
export function formatSheets(n: number): string {
  const whole = Math.floor(n + 1e-6), half = n - whole > 0.25;
  return `${whole || !half ? whole : ''}${half ? '½' : ''}`;
}

/** Si las piezas de la última hoja caben en media hoja, esa hoja se compra como media. Primero se prueba con las piezas
 *  de la última hoja; si no caben, se rearman las dos últimas hojas buscando que la segunda quede en media hoja. */
function useHalfSheet(plan: MaterialPlan, pcs: OptimizerPiece[], opts: Parameters<typeof optimize>[1], half: HalfSheet) {
  if (!plan.sheets.length || plan.unplaced.length) return;
  const [hl, hw] = halfDims(opts, half.cut);
  const byKey = new Map(pcs.map((p) => [p.key, p]));
  const piecesOf = (sheets: SheetLayout[]): OptimizerPiece[] => {
    const count = new Map<string, number>();
    for (const sh of sheets) for (const pl of sh.placements) count.set(pl.pieceKey, (count.get(pl.pieceKey) ?? 0) + 1);
    return [...count].map(([key, qty]) => ({ ...byKey.get(key)!, qty }));
  };
  const asHalf = (sh: SheetLayout, index: number): SheetLayout => ({ ...sh, index, half: true, sheetLength: hl, sheetWidth: hw, utilization: sh.usedArea / (hl * hw) });
  const fits = (list: OptimizerPiece[]) => {
    const r = optimize(list, { ...opts, sheetLength: hl, sheetWidth: hw }, plan.materialId, plan.materialName, plan.kind);
    return r.sheets.length === 1 && !r.unplaced.length ? r.sheets[0] : null;
  };
  const n = plan.sheets.length;
  const last = fits(piecesOf([plan.sheets[n - 1]]));
  if (last) plan.sheets[n - 1] = asHalf(last, n - 1);
  else if (n >= 2) {
    // las dos últimas hojas: una completa lo más llena posible y el resto en media hoja
    const two = piecesOf(plan.sheets.slice(n - 2));
    const r = optimize(two, opts, plan.materialId, plan.materialName, plan.kind);
    if (r.sheets.length === 2 && !r.unplaced.length) {
      const h = fits(piecesOf([r.sheets[1]]));
      if (h) plan.sheets.splice(n - 2, 2, { ...r.sheets[0], index: n - 2 }, asHalf(h, n - 1));
    }
  }
  const area = plan.sheets.reduce((s, sh) => s + sh.sheetLength * sh.sheetWidth, 0);
  plan.utilization = area ? plan.sheets.reduce((s, sh) => s + sh.usedArea, 0) / area : 0;
}

/** "1 hoja", "4 hojas", "4 hojas y media", "media hoja" */
export function sheetsLabel(n: number): string {
  const whole = Math.floor(n + 1e-6), half = n - whole > 0.25;
  if (!whole) return half ? 'media hoja' : '0 hojas';
  return `${whole} hoja${whole === 1 ? '' : 's'}${half ? ' y media' : ''}`;
}
