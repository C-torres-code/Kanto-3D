import { normalizePrices, TIERS } from './catalog';
import { addHardware, buildModule, emptyHardware, moduleObstacles } from './geometry';
import { optimize, type OptimizerPiece } from './optimizer';
import type {
  BackBoard, Board, BudgetLine, CabinetModule, CutPiece, EdgeType, HardwareCount, MaterialPlan, Part, Prices, Project, Settings, Tier, TierBudget, Warning,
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
        if (lengthIsVertical !== wantVertical) {
          [L, A] = [A, L];
          e = { l1: e.a1, l2: e.a2, a1: e.l1, a2: e.l2 };
          swapped = true;
        }
      }
      const edgeType = edgeTypeFor(m, p.role);
      const edgeLen = p.cut.edgeMm ?? (+e.l1 + +e.l2) * L + (+e.a1 + +e.a2) * A;
      // medida de corte = medida terminada menos el grosor del cubrecanto en cada lado que lo lleva
      if (settings.edgeDeduct !== false) {
        const th = edgeType === 'rigido' ? settings.edgeThickRigid ?? 3 : settings.edgeThickFlexible ?? 1;
        let [tl, ta] = p.cut.trim ?? [+e.a1 + +e.a2, +e.l1 + +e.l2];
        if (p.cut.trim && swapped) [tl, ta] = [ta, tl];
        L = r(L - th * tl);
        A = r(A - th * ta);
      }
      const edgeMm = p.cut.edgeMm;
      const key = `${m.id}|${materialId}|${p.name}|${L}|${A}|${+e.l1}${+e.l2}${+e.a1}${+e.a2}${isFront ? '|f' : ''}|${edgeType}|${edgeMm ?? ''}`;
      const ex = pieceMap.get(key);
      if (ex) ex.qty += 1;
      else pieceMap.set(key, { key, moduleName: m.name, name: p.name, qty: 1, length: L, width: A, edges: { ...e }, ...(edgeMm ? { edgeMm: Math.round(edgeMm) } : {}), edgeType, edgeLen: Math.round(edgeLen), materialId, materialKind: p.material === 'back' ? 'back' : 'board', front: isFront });
    }
  }

  const cutPieces = [...pieceMap.values()];

  // Optimización por material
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
    const pcs: OptimizerPiece[] = list.map((cp) => ({ key: cp.key, name: cp.name, length: cp.length, width: cp.width, qty: cp.qty, grain: grain && (!onlyFronts || !!cp.front) }));
    const label = isBack ? mat.name : `${(mat as Board).brand} ${mat.name} ${(mat as Board).thickness} mm`;
    const plan = optimize(pcs, { sheetLength: mat.sheetLength, sheetWidth: mat.sheetWidth, kerf: isBack ? 2 : settings.kerf, trim: settings.trim, grain, grainDir: isBack ? 'largo' : (mat as Board).grainDir ?? 'largo' }, matId, label, isBack ? 'back' : 'board');
    plans.push(plan);
    for (const u of plan.unplaced) {
      warnings.push({ level: 'error', moduleName: list.find((c) => c.key === u.pieceKey)?.moduleName ?? '', message: `La pieza "${u.name}" (${u.length}×${u.width}) no cabe en la hoja ${label}.` });
    }
  }
  plans.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'board' ? -1 : 1));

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
    lines.push({ label: `Hojas ${plan.materialName}`, qty: plan.sheets.length, unit: 'hoja', unitPrice: mat.price, total: plan.sheets.length * mat.price });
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
