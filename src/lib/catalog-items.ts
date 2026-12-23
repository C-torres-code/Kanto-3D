// Catálogo de muebles: muebles sueltos (plantillas) y ambientes completos (diseños), por categorías.
import { computeProject, DESIGNS, moduleFromTemplate, newProject, TEMPLATES, type Catalog, type CabinetModule, type Room } from '../engine';

export type CatalogCategory = 'Cocinas' | 'Clósets' | 'Clósets empotrados' | 'Dormitorios' | 'Baños' | 'Sala y TV' | 'Oficina' | 'Lavandería';
export const CATEGORIES: CatalogCategory[] = ['Cocinas', 'Clósets', 'Clósets empotrados', 'Dormitorios', 'Baños', 'Sala y TV', 'Oficina', 'Lavandería'];

const fromTemplateCat: Record<string, CatalogCategory> = { Cocina: 'Cocinas', 'Clóset': 'Clósets', 'Clóset empotrado': 'Clósets empotrados', Sala: 'Sala y TV', 'Baño': 'Baños', Oficina: 'Oficina', 'Lavandería': 'Lavandería' };
const fromDesignCat: Record<string, CatalogCategory> = { Cocinas: 'Cocinas', 'Clósets': 'Clósets', Dormitorios: 'Dormitorios', 'Baños': 'Baños', Sala: 'Sala y TV', Oficina: 'Oficina', 'Lavandería': 'Lavandería' };

export interface CatalogItem {
  key: string; // "tpl:<id>" o "dis:<id>"
  type: 'mueble' | 'ambiente';
  category: CatalogCategory;
  name: string;
  description: string;
  dims: string;
  templateId?: string;
  build: (boardId: string, backId: string) => { modules: CabinetModule[]; room?: Room; countertop?: string };
}

export const CATALOG_ITEMS: CatalogItem[] = [
  ...DESIGNS.map((d): CatalogItem => ({
    key: `dis:${d.id}`, type: 'ambiente', category: fromDesignCat[d.category] ?? 'Cocinas', name: d.name,
    description: `${d.shape} · ${d.colors} · nivel ${d.level.toLowerCase()} · ~${d.hours} h de fabricación`, dims: `${d.size} cm`,
    build: (_b, backId) => d.build(backId),
  })),
  ...TEMPLATES.map((t): CatalogItem => {
    const m = t.make();
    return {
      key: `tpl:${t.id}`, type: 'mueble', category: fromTemplateCat[t.category] ?? 'Cocinas', name: t.name, description: t.description,
      dims: `${m.width} × ${m.height} × ${m.depth} mm`, templateId: t.id,
      build: (boardId, backId) => ({ modules: [moduleFromTemplate(t, boardId, backId, 0)] }),
    };
  }),
];

export const findItem = (key: string) => CATALOG_ITEMS.find((i) => i.key === key);

const priceCache = new Map<string, { c: Catalog; v: number }>();
/** precio aproximado con tus precios (gama estándar, melamina y fondo por defecto) */
export function approxPrice(item: CatalogItem, catalog: Catalog): number {
  const hit = priceCache.get(item.key);
  if (hit && hit.c.prices === catalog.prices && hit.c.boards === catalog.boards && hit.c.backs === catalog.backs && hit.c.settings === catalog.settings) return hit.v;
  const b = item.build(catalog.boards[0]?.id ?? '', catalog.backs[0]?.id ?? '');
  const real = b.modules.filter((m) => m.kind !== 'electro');
  let v = 0;
  if (real.length) {
    try { v = computeProject({ ...newProject(item.name), modules: b.modules, room: b.room, countertopColor: b.countertop }, catalog).budgets.estandar.total; } catch { v = 0; }
  }
  priceCache.set(item.key, { c: catalog, v });
  return v;
}
