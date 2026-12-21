import type { CabinetModule, Column, ModuleKind, Project, Section, SectionKind } from './types';

export function uid(prefix = ''): string {
  const r = Math.random().toString(36).slice(2, 8);
  return `${prefix}${Date.now().toString(36)}${r}`;
}

export function sec(kind: SectionKind, count = 1, height: number | 'auto' = 'auto', extra: Partial<Section> = {}): Section {
  return { id: uid('s'), kind, count, height, ...extra };
}
export function col(sections: Section[], width: number | 'auto' = 'auto'): Column {
  return { id: uid('c'), width, sections };
}

export interface Template {
  id: string;
  category: 'Cocina' | 'Clóset' | 'Sala' | 'Baño' | 'Oficina' | 'Lavandería';
  name: string;
  description: string;
  make: () => Omit<CabinetModule, 'id' | 'position' | 'boardId' | 'backId'>;
}

const base = (kind: ModuleKind, width: number, height: number, depth: number, plinth: number, columns: Column[], name: string): Omit<CabinetModule, 'id' | 'position' | 'boardId' | 'backId'> => ({ kind, width, height, depth, plinth, columns, name });

export const TEMPLATES: Template[] = [
  { id: 'bajo-2p', category: 'Cocina', name: 'Bajo 2 puertas', description: 'Gabinete bajo con entrepaño', make: () => base('bajo', 800, 870, 560, 100, [col([sec('puertas', 2, 'auto', { shelves: 1 })])], 'Bajo 2 puertas') },
  { id: 'bajo-cajonera', category: 'Cocina', name: 'Bajo cajonero', description: '3 cajones', make: () => base('bajo', 500, 870, 560, 100, [col([sec('cajones', 3)])], 'Bajo cajonero') },
  { id: 'bajo-mixto', category: 'Cocina', name: 'Bajo puertas + cajones', description: 'Cajonero a un lado, puertas al otro', make: () => base('bajo', 1200, 870, 560, 100, [col([sec('cajones', 3)], 450), col([sec('puertas', 2, 'auto', { shelves: 1 })])], 'Bajo mixto') },
  { id: 'bajo-lavaplatos', category: 'Cocina', name: 'Bajo lavaplatos', description: 'Sin entrepaño, para el sifón', make: () => ({ ...base('bajo', 900, 870, 560, 100, [col([sec('puertas', 2)])], 'Bajo lavaplatos'), extras: { countertop: true, sink: true } }) },
  { id: 'bajo-estufa', category: 'Cocina', name: 'Bajo estufa', description: '2 cajones grandes y estufa', make: () => ({ ...base('bajo', 800, 870, 560, 100, [col([sec('cajones', 2)])], 'Bajo estufa'), extras: { countertop: true, cooktop: true } }) },
  { id: 'alacena-2p', category: 'Cocina', name: 'Alacena 2 puertas', description: 'Mueble aéreo con 1 entrepaño', make: () => base('alto', 800, 700, 330, 0, [col([sec('puertas', 2, 'auto', { shelves: 1 })])], 'Alacena 2 puertas') },
  { id: 'alacena-campana', category: 'Cocina', name: 'Alacena sobre campana', description: 'Con campana debajo', make: () => ({ ...base('alto', 600, 350, 330, 0, [col([sec('puertas', 2)])], 'Alacena campana'), extras: { hood: true } }) },
  { id: 'torre-horno', category: 'Cocina', name: 'Torre horno y microondas', description: 'Cajones abajo, huecos y puertas arriba', make: () => base('torre', 600, 2200, 580, 100, [col([sec('cajones', 2, 500), sec('hueco', 1, 590, { label: 'Horno' }), sec('hueco', 1, 400, { label: 'Microondas' }), sec('puertas', 1)])], 'Torre horno') },
  { id: 'torre-despensa', category: 'Cocina', name: 'Despensa alta', description: 'Puertas con 4 entrepaños', make: () => base('torre', 600, 2200, 580, 100, [col([sec('puertas', 1, 1300, { shelves: 3 }), sec('puertas', 1, 'auto', { shelves: 1 })])], 'Despensa') },
  { id: 'closet-2c', category: 'Clóset', name: 'Clóset 2 cuerpos', description: 'Colgadero y entrepaños', make: () => base('closet', 1600, 2400, 580, 80, [col([sec('cajones', 2, 400), sec('abierto', 1, 'auto', { label: 'Colgadero', rails: 1 }), sec('puertas', 2, 450)]), col([sec('puertas', 2, 'auto', { shelves: 4 }), sec('puertas', 2, 450)])], 'Clóset 2 cuerpos') },
  { id: 'closet-vestier', category: 'Clóset', name: 'Vestier abierto', description: '3 columnas sin puertas', make: () => base('closet', 1800, 2400, 500, 80, [col([sec('cajones', 3, 600), sec('abierto', 1, 'auto', { label: 'Colgadero', rails: 1 })]), col([sec('estantes', 6)]), col([sec('abierto', 1, 'auto', { label: 'Colgadero largo', rails: 1 })])], 'Vestier') },
  { id: 'centro-tv', category: 'Sala', name: 'Centro de TV', description: 'Bajo con cajones y repisas', make: () => base('libre', 1800, 500, 400, 60, [col([sec('puertas', 1)], 450), col([sec('abierto', 1, 'auto', { label: 'Equipos' })]), col([sec('cajones', 2)], 450)], 'Centro de TV') },
  { id: 'biblioteca', category: 'Sala', name: 'Biblioteca', description: '2 columnas con estantes', make: () => base('libre', 1000, 2000, 320, 60, [col([sec('estantes', 4, 'auto'), sec('puertas', 1, 700)]), col([sec('estantes', 4, 'auto'), sec('puertas', 1, 700)])], 'Biblioteca') },
  { id: 'bano-lavamanos', category: 'Baño', name: 'Mueble de lavamanos', description: 'Para lavamanos sobrepuesto', make: () => base('bajo', 800, 800, 450, 0, [col([sec('puertas', 2)])], 'Mueble lavamanos') },
  { id: 'escritorio', category: 'Oficina', name: 'Escritorio con cajonero', description: 'Cajonero lateral', make: () => base('libre', 1200, 750, 600, 0, [col([sec('cajones', 3)], 400), col([sec('abierto', 1, 'auto', { label: 'Piernas' })])], 'Escritorio') },
  { id: 'bajo-esquinero', category: 'Cocina', name: 'Bajo esquinero', description: 'Para la esquina de cocinas en L o U', make: () => base('bajo', 1000, 870, 560, 100, [col([sec('puertas', 1, 'auto', { shelves: 1 })], 500), col([sec('abierto', 1, 'auto', { label: 'Ciego' })])], 'Bajo esquinero') },
  { id: 'bajo-esquinero-l', category: 'Cocina', name: 'Esquinero en L', description: 'Una sola pieza en la esquina, puerta en cada cara', make: () => ({ ...base('bajo', 950, 870, 560, 100, [col([sec('puertas', 2, 'auto', { shelves: 1 })])], 'Esquinero en L'), extras: { countertop: true }, corner: { side: 'right' as const, length: 950 } }) },
  { id: 'alacena-esquinera-l', category: 'Cocina', name: 'Alacena esquinera en L', description: 'Aéreo en L para la esquina', make: () => ({ ...base('alto', 650, 720, 330, 0, [col([sec('puertas', 2, 'auto', { shelves: 1 })])], 'Alacena esquinera en L'), corner: { side: 'right' as const, length: 650 } }) },
  { id: 'bajo-4cajones', category: 'Cocina', name: 'Bajo 4 cajones', description: 'Cajonero de cubiertos y ollas', make: () => base('bajo', 600, 870, 560, 100, [col([sec('cajones', 4)])], 'Bajo 4 cajones') },
  { id: 'alacena-vidrio', category: 'Cocina', name: 'Alacena con vidrio', description: 'Puertas de vidrio con marco negro', make: () => base('alto', 800, 700, 330, 0, [col([sec('puertas', 2, 'auto', { shelves: 1, glass: true })])], 'Alacena con vidrio') },
  { id: 'alacena-abierta', category: 'Cocina', name: 'Repisa abierta', description: 'Repisas a la vista', make: () => base('alto', 800, 700, 300, 0, [col([sec('estantes', 2)])], 'Repisa abierta') },
  { id: 'horno', category: 'Cocina', name: 'Espacio horno', description: 'Horno de referencia (no se corta)', make: () => ({ ...base('electro', 594, 594, 560, 0, [], 'Horno'), extras: { appliance: 'horno' as const } }) },
  { id: 'nevera', category: 'Cocina', name: 'Espacio nevera', description: 'Nevera de referencia (no se corta)', make: () => ({ ...base('electro', 700, 1800, 680, 0, [], 'Nevera'), extras: { appliance: 'nevera' as const } }) },
  { id: 'closet-colgadero', category: 'Clóset', name: 'Cuerpo colgadero', description: 'Tubo largo y maletero', make: () => base('closet', 900, 2400, 580, 80, [col([sec('puertas', 2, 'auto', { rails: 1 }), sec('puertas', 2, 420)])], 'Cuerpo colgadero') },
  { id: 'closet-cajonera', category: 'Clóset', name: 'Cuerpo cajonera', description: 'Cajones, entrepaños y maletero', make: () => base('closet', 800, 2400, 580, 80, [col([sec('cajones', 3, 560), sec('puertas', 2, 'auto', { shelves: 3 }), sec('puertas', 2, 420)])], 'Cuerpo cajonera') },
  { id: 'zapatero', category: 'Clóset', name: 'Zapatero', description: '6 entrepaños con puertas', make: () => base('closet', 600, 1800, 380, 60, [col([sec('puertas', 2, 'auto', { shelves: 5 })])], 'Zapatero') },
  { id: 'mesa-noche', category: 'Clóset', name: 'Mesa de noche', description: '2 cajones', make: () => base('libre', 500, 550, 400, 0, [col([sec('cajones', 2)])], 'Mesa de noche') },
  { id: 'botiquin', category: 'Baño', name: 'Botiquín', description: 'Aéreo poco profundo', make: () => base('alto', 600, 650, 160, 0, [col([sec('puertas', 2, 'auto', { shelves: 2 })])], 'Botiquín') },
  { id: 'lavadora', category: 'Lavandería', name: 'Espacio lavadora', description: 'Lavadora de referencia (no se corta)', make: () => ({ ...base('electro', 700, 950, 650, 0, [], 'Lavadora'), extras: { appliance: 'lavadora' as const } }) },
  { id: 'lavanderia', category: 'Lavandería', name: 'Mueble lavadero', description: 'Aéreo con 2 puertas', make: () => base('alto', 1000, 800, 350, 0, [col([sec('puertas', 2, 'auto', { shelves: 1 })])], 'Lavandería') },
];

export function moduleFromTemplate(t: Template, boardId: string, backId: string, x = 0): CabinetModule {
  const made = t.make();
  const y = made.kind === 'alto' ? (made.height <= 400 ? 1810 : 1450) : 0;
  return { ...made, id: uid('m'), boardId, backId, position: { x, y, z: 0, rotY: 0 } };
}

export function newProject(name = 'Nuevo proyecto'): Project {
  const now = new Date().toISOString();
  return { id: uid('p'), name, client: { name: '', phone: '' }, modules: [], tier: 'estandar', status: 'borrador', createdAt: now, updatedAt: now };
}

/** Ubica un módulo a continuación del último (en línea sobre la pared) */
export function nextX(modules: CabinetModule[]): number {
  return modules.reduce((mx, m) => Math.max(mx, m.position.x + m.width), 0);
}
