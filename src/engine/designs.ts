// Catálogo de diseños completos (ambientes) listos para editar.
import { generateCloset, generateKitchen, type KitchenOptions } from './layout';
import { col, sec, TEMPLATES, uid } from './templates';
import type { CabinetModule, Room } from './types';

export type DesignCategory = 'Cocinas' | 'Clósets' | 'Dormitorios' | 'Baños' | 'Sala' | 'Oficina' | 'Lavandería';

export interface DesignResult {
  modules: CabinetModule[];
  room?: Room;
  countertop?: string;
}

export interface Design {
  id: string;
  category: DesignCategory;
  name: string;
  shape: string;
  size: string; // texto de medidas en cm
  colors: string;
  level: 'Básico' | 'Intermedio' | 'Avanzado';
  hours: number; // tiempo de fabricación aproximado
  build: (backId: string) => DesignResult;
}

const K = (o: Partial<KitchenOptions> & Pick<KitchenOptions, 'shape' | 'wallA' | 'boardId'>, backId: string) =>
  generateKitchen({ height: 2400, fridge: 700, tower: true, uppers: 'normal', uppersToCeiling: false, handle: 'barra', led: true, backId, ...o });

function tpl(id: string, backId: string, boardId: string, frontBoardId: string | undefined, x: number, y = 0, patch: Partial<CabinetModule> = {}): CabinetModule {
  const t = TEMPLATES.find((tt) => tt.id === id)!;
  return { ...t.make(), id: uid('m'), boardId, frontBoardId, backId, position: { x, y, z: 0, rotY: 0 }, ...patch };
}

export const DESIGNS: Design[] = [
  // ---------- Cocinas ----------
  { id: 'k-lineal-blanca', category: 'Cocinas', name: 'Cocina lineal clásica', shape: 'Lineal', size: '360 × 240', colors: 'Blanco & Roble natural', level: 'Intermedio', hours: 30,
    build: (b) => ({ ...K({ shape: 'lineal', wallA: 3600, boardId: 'tm-blanco-rh', frontBoardId: 'tm-blanco', upperFrontBoardId: 'tn-roble-natural' }, b), countertop: 'cuarzo-blanco' }) },
  { id: 'k-lineal-grafito', category: 'Cocinas', name: 'Cocina lineal minimalista', shape: 'Lineal', size: '420 × 240', colors: 'Gris grafito, sin tirador', level: 'Intermedio', hours: 34,
    build: (b) => ({ ...K({ shape: 'lineal', wallA: 4200, boardId: 'dp-grafito-rh', frontBoardId: 'tm-grafito', handle: 'sin', uppers: 'vidrio' }, b), countertop: 'marmol-claro' }) },
  { id: 'k-compacta', category: 'Cocinas', name: 'Cocina compacta de apartamento', shape: 'Lineal', size: '240 × 240', colors: 'Off-white & Freijó', level: 'Básico', hours: 18,
    build: (b) => ({ ...K({ shape: 'lineal', wallA: 2400, boardId: 'tm-blanco-rh', frontBoardId: 'tn-off-white', upperFrontBoardId: 'tn-freijo', tower: false, fridge: 600 }, b), countertop: 'granito-gris' }) },
  { id: 'k-l-offwhite', category: 'Cocinas', name: 'Cocina en L con vidrio', shape: 'En L', size: '400 × 300', colors: 'Off-white, vidrio negro, LED', level: 'Avanzado', hours: 45,
    build: (b) => ({ ...K({ shape: 'L', wallA: 4000, wallB: 3000, boardId: 'tm-blanco-rh', frontBoardId: 'tn-off-white', uppers: 'vidrio', uppersToCeiling: true }, b), countertop: 'cuarzo-blanco' }) },
  { id: 'k-l-freijo', category: 'Cocinas', name: 'Cocina en L madera', shape: 'En L', size: '380 × 280', colors: 'Freijó & Blanco', level: 'Intermedio', hours: 40,
    build: (b) => ({ ...K({ shape: 'L', wallA: 3800, wallB: 2800, boardId: 'tm-blanco-rh', frontBoardId: 'tn-freijo', upperFrontBoardId: 'tm-blanco' }, b), countertop: 'marmol-claro' }) },
  { id: 'k-l-nogal', category: 'Cocinas', name: 'Cocina en L elegante', shape: 'En L', size: '420 × 260', colors: 'Nogal oscuro & Negro', level: 'Avanzado', hours: 44,
    build: (b) => ({ ...K({ shape: 'L', wallA: 4200, wallB: 2600, boardId: 'dp-grafito-rh', frontBoardId: 'tn-nogal-oscuro', upperFrontBoardId: 'tm-negro', uppers: 'vidrio' }, b), countertop: 'marmol-negro' }) },
  { id: 'k-u-greige', category: 'Cocinas', name: 'Cocina en U gourmet', shape: 'En U', size: '360 × 280 × 280', colors: 'Greige, vidrio, LED', level: 'Avanzado', hours: 58,
    build: (b) => ({ ...K({ shape: 'U', wallA: 3600, wallB: 2800, wallC: 2800, boardId: 'tm-blanco-rh', frontBoardId: 'tn-greige', uppers: 'vidrio' }, b), countertop: 'cuarzo-blanco' }) },
  { id: 'k-u-oliva', category: 'Cocinas', name: 'Cocina en U verde oliva', shape: 'En U', size: '360 × 280 × 280', colors: 'Verde oliva & Roble natural', level: 'Avanzado', hours: 55,
    build: (b) => ({ ...K({ shape: 'U', wallA: 3600, wallB: 2800, wallC: 2800, boardId: 'tm-blanco-rh', frontBoardId: 'tn-verde-oliva', upperFrontBoardId: 'tn-roble-natural' }, b), countertop: 'marmol-claro' }) },
  { id: 'k-isla-grafito', category: 'Cocinas', name: 'Cocina con isla y barra', shape: 'Con isla', size: '480 × 360', colors: 'Gris grafito & Nogal', level: 'Avanzado', hours: 60,
    build: (b) => ({ ...K({ shape: 'isla', wallA: 4800, roomDepth: 3600, islandLength: 2200, boardId: 'dp-grafito-rh', frontBoardId: 'tm-grafito', upperFrontBoardId: 'tm-nogal', uppersToCeiling: true }, b), countertop: 'marmol-claro' }) },
  { id: 'k-isla-verde', category: 'Cocinas', name: 'Cocina americana con isla', shape: 'Con isla', size: '420 × 340', colors: 'Verde bosque & Off-white', level: 'Avanzado', hours: 56,
    build: (b) => ({ ...K({ shape: 'isla', wallA: 4200, roomDepth: 3400, islandLength: 1800, boardId: 'tm-blanco-rh', frontBoardId: 'tn-verde-bosque', upperFrontBoardId: 'tn-off-white' }, b), countertop: 'cuarzo-blanco' }) },
  { id: 'k-paralela', category: 'Cocinas', name: 'Cocina paralela (tipo pasillo)', shape: 'Paralela', size: '320 × 240', colors: 'Azul profundo & Roble natural', level: 'Avanzado', hours: 50,
    build: (b) => ({ ...K({ shape: 'paralela', wallA: 3200, wallC: 3200, roomDepth: 2400, boardId: 'tm-blanco-rh', frontBoardId: 'tn-azul-profundo', upperFrontBoardId: 'tn-roble-natural' }, b), countertop: 'cuarzo-blanco' }) },
  { id: 'k-terracota', category: 'Cocinas', name: 'Cocina lineal terracota', shape: 'Lineal', size: '330 × 240', colors: 'Terracota & Cashmere', level: 'Intermedio', hours: 30,
    build: (b) => ({ ...K({ shape: 'lineal', wallA: 3300, boardId: 'tm-blanco-rh', frontBoardId: 'tn-terracota', upperFrontBoardId: 'tn-cashmere', tower: false }, b), countertop: 'madera' }) },

  // ---------- Clósets ----------
  { id: 'c-2-cuerpos', category: 'Clósets', name: 'Clóset de 2 cuerpos', shape: 'Puertas batientes', size: '160 × 240', colors: 'Blanco', level: 'Básico', hours: 14,
    build: (b) => generateCloset({ length: 1600, height: 2400, depth: 580, doors: 'batientes', drawers: true, handle: 'barra', boardId: 'tm-blanco', backId: b }) },
  { id: 'c-3-cuerpos', category: 'Clósets', name: 'Clóset de 3 cuerpos', shape: 'Puertas batientes', size: '240 × 240', colors: 'Roble natural & Blanco', level: 'Intermedio', hours: 22,
    build: (b) => generateCloset({ length: 2400, height: 2400, depth: 580, doors: 'batientes', drawers: true, handle: 'barra', boardId: 'tm-blanco', frontBoardId: 'tn-roble-natural', backId: b }) },
  { id: 'c-4-cuerpos', category: 'Clósets', name: 'Clóset grande sin tiradores', shape: 'Puertas batientes', size: '320 × 250', colors: 'Cashmere', level: 'Avanzado', hours: 30,
    build: (b) => generateCloset({ length: 3200, height: 2500, depth: 600, doors: 'batientes', drawers: true, handle: 'sin', boardId: 'tm-blanco', frontBoardId: 'tn-cashmere', backId: b }) },
  { id: 'c-corredizo', category: 'Clósets', name: 'Clóset con puertas corredizas', shape: 'Corredizas', size: '240 × 240', colors: 'Roble natural & Blanco', level: 'Intermedio', hours: 24,
    build: (b) => generateCloset({ length: 2400, height: 2400, depth: 620, doors: 'corredizas', drawers: true, handle: 'barra', boardId: 'tm-blanco', frontBoardId: 'tn-roble-natural', backId: b }) },
  { id: 'c-corredizo-grande', category: 'Clósets', name: 'Clóset corredizo de 3 hojas', shape: 'Corredizas', size: '300 × 250', colors: 'Greige, sin tiradores', level: 'Avanzado', hours: 30,
    build: (b) => generateCloset({ length: 3000, height: 2500, depth: 620, doors: 'corredizas', drawers: true, handle: 'sin', boardId: 'tm-blanco', frontBoardId: 'tn-greige', backId: b }) },
  { id: 'c-corredizo-empotrado', category: 'Clósets', name: 'Clóset empotrado corredizo', shape: 'Corredizas, rieles por dentro', size: '200 × 240', colors: 'Blanco & Nogal oscuro', level: 'Intermedio', hours: 22,
    build: (b) => generateCloset({ length: 2000, height: 2400, depth: 620, doors: 'corredizas', slidingMount: 'interna', drawers: true, handle: 'barra', boardId: 'tm-blanco', frontBoardId: 'tn-nogal-oscuro', backId: b }) },
  { id: 'c-vestier', category: 'Clósets', name: 'Vestier abierto', shape: 'Sin puertas', size: '300 × 240', colors: 'Nogal & Blanco', level: 'Intermedio', hours: 20,
    build: (b) => generateCloset({ length: 3000, height: 2400, depth: 500, doors: 'abierto', drawers: true, handle: 'barra', boardId: 'tm-nogal', frontBoardId: 'tm-blanco', backId: b }) },
  { id: 'c-vestier-l', category: 'Clósets', name: 'Vestier en L', shape: 'Sin puertas, en L', size: '260 × 220', colors: 'Freijó', level: 'Avanzado', hours: 28,
    build: (b) => {
      const a = generateCloset({ length: 2600, height: 2400, depth: 500, doors: 'abierto', drawers: true, handle: 'barra', boardId: 'tn-freijo', backId: b });
      const c = generateCloset({ length: 2200 - 500, height: 2400, depth: 500, doors: 'abierto', drawers: false, handle: 'barra', boardId: 'tn-freijo', backId: b });
      for (const m of c.modules) m.position = { x: 2600, y: 0, z: 500 + m.position.x, rotY: -90 };
      return { modules: [...a.modules, ...c.modules], room: { shape: 'L', walls: [{ id: 'A', length: 2600 }, { id: 'B', length: 2200 }], height: 2400 } };
    } },
  { id: 'c-compacto', category: 'Clósets', name: 'Clóset compacto', shape: 'Puertas batientes', size: '120 × 220', colors: 'Gris urbano', level: 'Básico', hours: 10,
    build: (b) => generateCloset({ length: 1200, height: 2200, depth: 560, doors: 'batientes', drawers: true, handle: 'barra', boardId: 'tm-blanco', frontBoardId: 'tn-gris-urbano', backId: b }) },

  // ---------- Dormitorios ----------
  { id: 'd-matrimonial', category: 'Dormitorios', name: 'Dormitorio matrimonial', shape: 'Clóset + mesas de noche', size: '400 × 250', colors: 'Roble natural & Off-white', level: 'Avanzado', hours: 34,
    build: (b) => {
      const cl = generateCloset({ length: 2400, height: 2400, depth: 580, doors: 'batientes', drawers: true, handle: 'sin', boardId: 'tm-blanco', frontBoardId: 'tn-off-white', backId: b });
      const mk = (x: number) => ({ id: uid('m'), name: 'Mesa de noche', kind: 'libre' as const, width: 500, height: 550, depth: 400, plinth: 0, boardId: 'tn-roble-natural', frontBoardId: 'tn-off-white', backId: b, columns: [col([sec('cajones', 2)])], position: { x, y: 0, z: 0, rotY: 0 }, handle: 'sin' as const });
      return { modules: [...cl.modules, mk(2700), { ...mk(4500) }, { id: uid('m'), name: 'Cabecero con repisa', kind: 'libre', width: 1600, height: 300, depth: 250, plinth: 0, boardId: 'tn-roble-natural', backId: b, columns: [col([sec('abierto', 1)])], position: { x: 2900 + 400, y: 900, z: 0, rotY: 0 } }], room: { shape: 'lineal', walls: [{ id: 'A', length: 5200 }], height: 2500 } };
    } },
  { id: 'd-juvenil', category: 'Dormitorios', name: 'Dormitorio juvenil con escritorio', shape: 'Clóset + escritorio', size: '360 × 240', colors: 'Azul profundo & Blanco', level: 'Intermedio', hours: 28,
    build: (b) => {
      const cl = generateCloset({ length: 1600, height: 2400, depth: 580, doors: 'batientes', drawers: true, handle: 'barra', boardId: 'tm-blanco', frontBoardId: 'tn-azul-profundo', backId: b });
      return { modules: [...cl.modules, tpl('escritorio', b, 'tm-blanco', 'tn-azul-profundo', 1700), tpl('biblioteca', b, 'tm-blanco', 'tn-azul-profundo', 2900, 0, { width: 700, height: 2000 })], room: { shape: 'lineal', walls: [{ id: 'A', length: 3600 }], height: 2400 } };
    } },
  { id: 'd-infantil', category: 'Dormitorios', name: 'Dormitorio infantil', shape: 'Clóset + juguetero', size: '300 × 240', colors: 'Verde oliva & Blanco', level: 'Intermedio', hours: 24,
    build: (b) => {
      const cl = generateCloset({ length: 1200, height: 2200, depth: 560, doors: 'batientes', drawers: true, handle: 'barra', boardId: 'tm-blanco', frontBoardId: 'tn-verde-oliva', backId: b });
      const toy = { id: uid('m'), name: 'Juguetero', kind: 'libre' as const, width: 1200, height: 900, depth: 400, plinth: 60, boardId: 'tm-blanco', frontBoardId: 'tn-verde-oliva', backId: b, columns: [col([sec('cajones', 2, 420), sec('estantes', 0)]), col([sec('puertas', 1, 420), sec('estantes', 0)]), col([sec('cajones', 2, 420), sec('estantes', 0)])], position: { x: 1500, y: 0, z: 0, rotY: 0 } };
      return { modules: [...cl.modules, toy], room: { shape: 'lineal', walls: [{ id: 'A', length: 3000 }], height: 2400 } };
    } },

  // ---------- Baños ----------
  { id: 'b-suspendido', category: 'Baños', name: 'Mueble de lavamanos suspendido', shape: 'Flotante', size: '80 × 55', colors: 'Roble natural RH', level: 'Básico', hours: 4,
    build: (b) => ({ modules: [{ ...tpl('bano-lavamanos', b, 'tm-roble-rh', undefined, 0, 400, { height: 500, name: 'Mueble lavamanos suspendido', handle: 'sin' }), columns: [col([sec('cajones', 2)])], extras: { countertop: true, sink: true } }], countertop: 'cuarzo-blanco' }) },
  { id: 'b-completo', category: 'Baños', name: 'Baño completo', shape: 'Lavamanos + botiquín + sobre inodoro', size: '200 × 240', colors: 'Blanco RH & Grafito', level: 'Intermedio', hours: 10,
    build: (b) => ({ modules: [
      { ...tpl('bano-lavamanos', b, 'tm-blanco-rh', 'dp-grafito-rh', 0), extras: { countertop: true, sink: true } },
      { id: uid('m'), name: 'Botiquín', kind: 'alto', width: 800, height: 650, depth: 160, plinth: 0, boardId: 'tm-blanco-rh', frontBoardId: 'dp-grafito-rh', backId: b, columns: [col([sec('puertas', 2, 'auto', { shelves: 2 })])], position: { x: 0, y: 1250, z: 0, rotY: 0 }, extras: { led: true } },
      { id: uid('m'), name: 'Mueble sobre inodoro', kind: 'alto', width: 600, height: 650, depth: 250, plinth: 0, boardId: 'tm-blanco-rh', frontBoardId: 'dp-grafito-rh', backId: b, columns: [col([sec('puertas', 2, 'auto', { shelves: 1 })])], position: { x: 1200, y: 1300, z: 0, rotY: 0 } },
    ], countertop: 'marmol-claro' }) },

  // ---------- Sala, oficina, lavandería ----------
  { id: 's-tv', category: 'Sala', name: 'Pared de TV con repisas', shape: 'Centro de entretenimiento', size: '300 × 220', colors: 'Nogal oscuro & Negro', level: 'Intermedio', hours: 18,
    build: (b) => ({ modules: [
      tpl('centro-tv', b, 'tn-nogal-oscuro', 'tm-negro', 600, 0, { width: 1800 }),
      tpl('biblioteca', b, 'tn-nogal-oscuro', 'tm-negro', 0, 0, { width: 600, height: 2200, columns: [col([sec('puertas', 1, 700), sec('estantes', 4)])] }),
      tpl('biblioteca', b, 'tn-nogal-oscuro', 'tm-negro', 2400, 0, { width: 600, height: 2200, columns: [col([sec('puertas', 1, 700), sec('estantes', 4)])] }),
    ] }) },
  { id: 'o-home-office', category: 'Oficina', name: 'Home office', shape: 'Escritorio + archivador + repisas', size: '240 × 220', colors: 'Roble natural & Gris urbano', level: 'Intermedio', hours: 16,
    build: (b) => ({ modules: [
      tpl('escritorio', b, 'tn-roble-natural', 'tn-gris-urbano', 0, 0, { width: 1600 }),
      { id: uid('m'), name: 'Repisa aérea', kind: 'alto', width: 1600, height: 400, depth: 300, plinth: 0, boardId: 'tn-roble-natural', frontBoardId: 'tn-gris-urbano', backId: b, columns: [col([sec('puertas', 1)]), col([sec('abierto', 1)]), col([sec('puertas', 1)])], position: { x: 0, y: 1500, z: 0, rotY: 0 }, extras: { led: true } },
      tpl('biblioteca', b, 'tn-roble-natural', 'tn-gris-urbano', 1700, 0, { width: 700, height: 2000 }),
    ] }) },
  { id: 'l-lavanderia', category: 'Lavandería', name: 'Zona de ropas', shape: 'Lavadora + aéreos + escobero', size: '220 × 240', colors: 'Blanco RH', level: 'Básico', hours: 12,
    build: (b) => ({ modules: [
      { id: uid('m'), name: 'Lavadora', kind: 'electro', width: 700, height: 950, depth: 650, plinth: 0, boardId: 'tm-blanco-rh', backId: b, columns: [], position: { x: 0, y: 0, z: 0, rotY: 0 }, extras: { appliance: 'lavadora' } },
      { id: uid('m'), name: 'Mueble lavadero', kind: 'bajo', width: 800, height: 870, depth: 560, plinth: 100, boardId: 'tm-blanco-rh', backId: b, columns: [col([sec('puertas', 2)])], position: { x: 700, y: 0, z: 0, rotY: 0 }, extras: { countertop: true, sink: true } },
      { id: uid('m'), name: 'Escobero', kind: 'torre', width: 500, height: 2200, depth: 560, plinth: 100, boardId: 'tm-blanco-rh', backId: b, columns: [col([sec('puertas', 1, 'auto', { shelves: 1 })])], position: { x: 1500, y: 0, z: 0, rotY: 0 } },
      { id: uid('m'), name: 'Aéreo lavandería', kind: 'alto', width: 1500, height: 700, depth: 350, plinth: 0, boardId: 'tm-blanco-rh', backId: b, columns: [col([sec('puertas', 2, 'auto', { shelves: 1 })]), col([sec('puertas', 2, 'auto', { shelves: 1 })])], position: { x: 0, y: 1500, z: 0, rotY: 0 } },
    ], countertop: 'granito-gris' }) },
];
