import type { BackBoard, Board, CutMachine, MachineParams, Prices, Settings } from './types';

// Catálogo inicial. Los nombres de color son referencias generales y los precios son de ejemplo:
// cada carpintero los ajusta con su distribuidor en "Mis precios".
const STD = { thickness: 18, sheetLength: 2440, sheetWidth: 1830 };

function board(id: string, brand: string, name: string, color: string, pattern: Board['pattern'], rh: boolean, price: number): Board {
  return { id, brand, name, color, pattern, grain: pattern === 'madera', rh, price, ...STD };
}

export const DEFAULT_BOARDS: Board[] = [
  board('tm-blanco', 'Tablemac', 'Blanco', '#F4F2EE', 'liso', false, 235000),
  board('tm-grafito', 'Tablemac', 'Gris grafito', '#4A4D52', 'liso', false, 255000),
  board('tm-negro', 'Tablemac', 'Negro', '#24262A', 'liso', false, 255000),
  board('tm-roble', 'Tablemac', 'Roble claro', '#C9A27A', 'madera', false, 265000),
  board('tm-nogal', 'Tablemac', 'Nogal', '#7A5236', 'madera', false, 265000),
  board('tm-blanco-rh', 'Tablemac', 'Blanco RH', '#F4F2EE', 'liso', true, 295000),
  board('tm-roble-rh', 'Tablemac', 'Roble claro RH', '#C9A27A', 'madera', true, 320000),
  board('dp-blanco', 'Duraplac', 'Blanco', '#F5F4F0', 'liso', false, 230000),
  board('dp-arena', 'Duraplac', 'Arena', '#D8CBB6', 'liso', false, 250000),
  board('dp-cedro', 'Duraplac', 'Cedro', '#A86A43', 'madera', false, 262000),
  board('dp-wengue', 'Duraplac', 'Wengue', '#3E2C22', 'madera', false, 262000),
  board('dp-blanco-rh', 'Duraplac', 'Blanco RH', '#F5F4F0', 'liso', true, 292000),
  board('dp-grafito-rh', 'Duraplac', 'Gris grafito RH', '#4B4E53', 'liso', true, 318000),
  // Colores de tendencia: tonos de referencia, confirmar nombre y disponibilidad con el distribuidor
  board('tn-off-white', 'Tendencia', 'Off-white', '#ECE7DC', 'liso', false, 270000),
  board('tn-cashmere', 'Tendencia', 'Cashmere', '#D3C4AE', 'liso', false, 270000),
  board('tn-greige', 'Tendencia', 'Greige', '#B9AE9E', 'liso', false, 270000),
  board('tn-gris-urbano', 'Tendencia', 'Gris urbano', '#8E8D89', 'liso', false, 270000),
  board('tn-verde-oliva', 'Tendencia', 'Verde oliva', '#6A6C45', 'liso', false, 280000),
  board('tn-verde-bosque', 'Tendencia', 'Verde bosque', '#2F4A3B', 'liso', false, 280000),
  board('tn-azul-profundo', 'Tendencia', 'Azul profundo', '#2D3E57', 'liso', false, 280000),
  board('tn-terracota', 'Tendencia', 'Terracota', '#B4664B', 'liso', false, 280000),
  board('tn-roble-natural', 'Tendencia', 'Roble natural', '#BE915F', 'madera', false, 285000),
  board('tn-freijo', 'Tendencia', 'Freijó', '#A77A4C', 'madera', false, 285000),
  board('tn-nogal-oscuro', 'Tendencia', 'Nogal oscuro', '#5B3C29', 'madera', false, 285000),
];

export interface Countertop { id: string; name: string; color: string; pattern: 'liso' | 'marmol' | 'madera' }
export const COUNTERTOPS: Countertop[] = [
  { id: 'cuarzo-blanco', name: 'Cuarzo blanco', color: '#EEECE8', pattern: 'liso' },
  { id: 'marmol-claro', name: 'Mármol claro', color: '#EAE6E0', pattern: 'marmol' },
  { id: 'marmol-negro', name: 'Mármol negro', color: '#2A2A2C', pattern: 'marmol' },
  { id: 'granito-gris', name: 'Granito gris', color: '#7D7C79', pattern: 'liso' },
  { id: 'cemento', name: 'Cemento pulido', color: '#A3A19C', pattern: 'liso' },
  { id: 'madera', name: 'Madera', color: '#B98B5E', pattern: 'madera' },
];
export function findCountertop(id?: string): Countertop {
  return COUNTERTOPS.find((c) => c.id === id) ?? COUNTERTOPS[0];
}

export const DEFAULT_BACKS: BackBoard[] = [
  { id: 'fondo-blanco-3', name: 'Fondo blanco 3 mm', color: '#EDEBE6', thickness: 3, sheetLength: 2440, sheetWidth: 1830, price: 62000 },
  { id: 'fondo-crudo-3', name: 'Fondo crudo 3 mm', color: '#B99B78', thickness: 3, sheetLength: 2440, sheetWidth: 1830, price: 48000 },
];

export const DEFAULT_PRICES: Prices = {
  edgePerMeter: 1300,
  edgeRigidPerMeter: 3500,
  countertopPerMeter: 0,
  glassDoorPerM2: 320000,
  ledPerMeter: 28000,
  screw: 120,
  shelfSupport: 300,
  slidingKitPerDoor: 45000,
  slidingRailPerMeter: 28000,
  laborPerMeter: 320000,
  hardware: {
    basico: { hinge: 2800, slidePair: 16000, handle: 5000, gasPiston: 12000, leg: 2500, cornerHinge: 9000 },
    estandar: { hinge: 4500, slidePair: 24000, handle: 9000, gasPiston: 18000, leg: 3500, cornerHinge: 15000 },
    premium: { hinge: 9500, slidePair: 52000, handle: 18000, gasPiston: 38000, leg: 6000, cornerHinge: 32000 },
  },
  tierMarkup: { sin_herrajes: 0, basico: 0, estandar: 10, premium: 25 },
  laborPercent: 100,
  extras: 0,
};

export const DEFAULT_SETTINGS: Settings = {
  kerf: 4,
  trim: 10,
  doorGap: 3,
  edgeExtraPercent: 10,
  depositPercent: 50,
  validityDays: 7,
  deliveryDays: 15,
  currency: 'COP',
  counterTopGap: 50,
};

/** gamas en el orden en que se ofrecen al cliente */
export const TIERS = ['sin_herrajes', 'basico', 'estandar', 'premium'] as const;
export const HARDWARE_TIERS = ['basico', 'estandar', 'premium'] as const;

export const TIER_LABELS = {
  sin_herrajes: 'Sin herrajes',
  basico: 'Básico',
  estandar: 'Estándar',
  premium: 'Premium',
} as const;

export const TIER_DESCRIPTIONS = {
  sin_herrajes: 'Solo los muebles: melamina, cubrecanto y fabricación. Los herrajes van por cuenta del cliente',
  basico: 'Bisagras y correderas estándar',
  estandar: 'Herrajes de mejor calidad y tiradores de diseño',
  premium: 'Cierre suave en puertas y cajones, tiradores premium',
} as const;

/** Completa precios y colores guardados con versiones anteriores de la app */
export function normalizePrices(p: Partial<Prices> | undefined): Prices {
  const hardware = {} as Prices['hardware'];
  for (const t of HARDWARE_TIERS) {
    const saved = p?.hardware?.[t];
    hardware[t] = { ...DEFAULT_PRICES.hardware[t], ...(saved ?? {}) };
  }
  // el soporte de estante pasó de ir por gama a un precio único
  const shelfSupport = p?.shelfSupport ?? p?.hardware?.estandar?.shelfSupport ?? DEFAULT_PRICES.shelfSupport;
  return { ...DEFAULT_PRICES, ...(p ?? {}), shelfSupport, hardware, tierMarkup: { ...DEFAULT_PRICES.tierMarkup, ...(p?.tierMarkup ?? {}) } };
}
export function withDefaultBoards(boards: Board[] | undefined): Board[] {
  if (!boards?.length) return [...DEFAULT_BOARDS];
  // los colores de tendencia se agregan una sola vez (si el carpintero borra alguno, no vuelve)
  if (boards.some((b) => b.id.startsWith('tn-'))) return boards;
  return [...boards, ...DEFAULT_BOARDS.filter((b) => b.id.startsWith('tn-'))];
}

export const MACHINES: CutMachine[] = ['escuadradora', 'vertical', 'cnc', 'centro'];
export const MACHINE_LABELS: Record<CutMachine, string> = {
  escuadradora: 'Escuadradora',
  vertical: 'Sierra vertical',
  cnc: 'CNC (nesting)',
  centro: 'Centro de corte (distribuidor)',
};
const MACHINE_DEFAULTS: Record<CutMachine, MachineParams> = {
  escuadradora: { kerf: 4, trim: 10, stages: 3, minLength: 0, minWidth: 0 },
  vertical: { kerf: 4, trim: 10, stages: 3, minLength: 0, minWidth: 0 },
  cnc: { kerf: 6, trim: 10, stages: 3, minLength: 0, minWidth: 0 },
  centro: { kerf: 4.4, trim: 10, stages: 3, minLength: 250, minWidth: 70 },
};
/** parámetros de una máquina: los de Configuraciones, o los de inicio. La escuadradora usa el disco y el refilado de siempre */
export function machineParams(settings: Settings, machine: CutMachine = settings.machine ?? 'escuadradora'): MachineParams {
  const base = machine === 'escuadradora' ? { ...MACHINE_DEFAULTS.escuadradora, kerf: settings.kerf ?? 4, trim: settings.trim ?? 10 } : MACHINE_DEFAULTS[machine];
  return { ...base, ...(settings.machines?.[machine] ?? {}) } as MachineParams;
}
