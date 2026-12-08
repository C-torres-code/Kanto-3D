// Copia del proyecto para el cliente, SIN costos ni márgenes.
import { computeProject, withFronts, type BackBoard, type Board, type Catalog, type CabinetModule, type Project, type Room, type Tier, type Workshop } from '../engine';

export interface PublicBoard extends Omit<Board, 'price'> { price: 0 }
export interface PublicBack extends Omit<BackBoard, 'price'> { price: 0 }

export interface ColorOption {
  frontBoardId: string | null; // null = como lo diseñó el carpintero
  totals: Record<Tier, number>;
  deposits: Record<Tier, number>;
}

export interface SharedSnapshot {
  v: 1;
  projectName: string;
  clientName: string;
  modules: CabinetModule[];
  room?: Room;
  countertop?: string;
  recommendedTier: Tier;
  boards: PublicBoard[];
  backs: PublicBack[];
  settings: { doorGap: number; depositPercent: number; validityDays: number; deliveryDays: number; currency: string };
  options: ColorOption[];
  workshop: Workshop;
  createdAt: string;
}

const TIERS: Tier[] = ['basico', 'estandar', 'premium'];

export function buildSnapshot(project: Project, catalog: Catalog, workshop: Workshop, colorIds: string[]): SharedSnapshot {
  const ids = [null, ...colorIds.filter((id) => catalog.boards.some((b) => b.id === id))];
  const options: ColorOption[] = ids.map((fid) => {
    const r = computeProject(withFronts(project, fid), catalog);
    return {
      frontBoardId: fid,
      totals: Object.fromEntries(TIERS.map((t) => [t, r.budgets[t].total])) as Record<Tier, number>,
      deposits: Object.fromEntries(TIERS.map((t) => [t, r.budgets[t].deposit])) as Record<Tier, number>,
    };
  });
  const used = new Set<string>([...project.modules.flatMap((m) => [m.boardId, m.frontBoardId ?? m.boardId]), ...colorIds]);
  const s = catalog.settings;
  return {
    v: 1,
    projectName: project.name,
    clientName: project.client.name,
    modules: project.modules,
    room: project.room,
    countertop: project.countertopColor,
    recommendedTier: project.tier,
    boards: catalog.boards.filter((b) => used.has(b.id)).map((b) => ({ ...b, price: 0 })),
    backs: catalog.backs.map((b) => ({ ...b, price: 0 })),
    settings: { doorGap: s.doorGap, depositPercent: s.depositPercent, validityDays: s.validityDays, deliveryDays: s.deliveryDays, currency: s.currency },
    options,
    workshop: { name: workshop.name, phone: workshop.phone, city: workshop.city, logoDataUrl: workshop.logoDataUrl },
    createdAt: new Date().toISOString(),
  };
}

