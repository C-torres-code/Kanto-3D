// Kanto 3D — tipos del motor de cálculo
// Todas las medidas en milímetros. Precios en la moneda configurada (COP por defecto).

export type ModuleKind = 'bajo' | 'alto' | 'torre' | 'closet' | 'libre' | 'electro';
export type HandleStyle = 'barra' | 'sin';
export type RoomShape = 'lineal' | 'L' | 'U' | 'paralela' | 'isla';
export type SectionKind = 'puertas' | 'cajones' | 'estantes' | 'abierto' | 'hueco' | 'ciego';
export type LaborMode = 'porcentaje' | 'metro' | 'fijo';
export type BackType = 'completo' | 'sin';
export type BackRails = 'ninguno' | 'arriba' | 'abajo' | 'ambos';
export type Tier = 'basico' | 'estandar' | 'premium';

export interface Board {
  id: string;
  brand: string;
  name: string;
  color: string; // hex para el 3D
  pattern: 'liso' | 'madera';
  thickness: number;
  sheetLength: number; // a lo largo de la veta
  sheetWidth: number;
  grain: boolean; // si tiene veta, las piezas no se giran
  rh: boolean; // resistente a la humedad
  price: number; // por hoja
}

export interface BackBoard {
  id: string;
  name: string;
  color: string;
  thickness: number;
  sheetLength: number;
  sheetWidth: number;
  price: number;
}

export interface HardwarePrices {
  hinge: number; // por bisagra
  slidePair: number; // por par de correderas
  handle: number; // por tirador
  shelfSupport: number; // por soporte de estante
}

export interface Prices {
  edgePerMeter: number;
  countertopPerMeter: number; // mesón por metro lineal (0 = no incluido)
  glassDoorPerM2: number; // puertas de vidrio con marco
  ledPerMeter: number;
  screw: number; // por tornillo
  leg: number; // por pata niveladora
  gasPiston: number; // gato hidráulico (pistón) para puertas hacia arriba
  slidingKitPerDoor: number; // ruedas y guías por hoja corrediza
  slidingRailPerMeter: number; // riel superior e inferior
  laborPerMeter: number; // mano de obra por metro lineal
  hardware: Record<Tier, HardwarePrices>;
  tierMarkup: Record<Tier, number>; // % extra sobre la mano de obra según la gama
  laborPercent: number; // mano de obra + ganancia, % sobre materiales
  extras: number; // transporte, instalación, etc. (valor fijo)
}

export interface Settings {
  kerf: number; // grosor del disco
  trim: number; // refilado por cada borde de la hoja
  doorGap: number; // luz entre frentes
  edgeExtraPercent: number; // desperdicio de cubrecanto
  depositPercent: number; // anticipo
  validityDays: number;
  deliveryDays: number;
  currency: string;
  counterTopGap?: number; // luz bajo el mesón para puertas y cajones (mm)
}

export interface Section {
  id: string;
  kind: SectionKind;
  count: number; // puertas (1-2), cajones (n), estantes (n)
  height: number | 'auto'; // altura libre interna
  shelves?: number; // estantes móviles detrás de las puertas
  label?: string; // p. ej. "Horno"
  glass?: boolean; // puertas de vidrio con marco de aluminio
  rails?: number; // tubos de colgar en espacios abiertos (clóset)
  opening?: 'lateral' | 'arriba'; // puertas batientes a los lados o hacia arriba (con pistón)
  innerDrawers?: number; // cajones internos detrás de las puertas
  inner?: boolean; // cajones: bandeja interna (cajón dentro del cajón)
}

/** Acabados y accesorios visibles (no se cortan de la hoja) */
export interface ModuleExtras {
  countertop?: boolean; // mesón
  sink?: boolean; // lavaplatos
  cooktop?: boolean; // estufa / parrilla
  hood?: boolean; // campana
  led?: boolean; // tira LED bajo el mueble
  appliance?: 'nevera' | 'lavadora'; // solo para muebles tipo 'electro'
  overhang?: number; // vuelo del mesón hacia adelante (barra de isla)
  fillerLeft?: number; // relleno de esquina a la izquierda (mm)
  fillerRight?: number; // relleno de esquina a la derecha (mm)
}

export interface Column {
  id: string;
  width: number | 'auto'; // ancho libre interno
  sections: Section[]; // de abajo hacia arriba
}

export interface CabinetModule {
  id: string;
  name: string;
  kind: ModuleKind;
  width: number;
  height: number;
  depth: number;
  plinth: number; // altura del zócalo (0 = sin zócalo)
  boardId: string;
  frontBoardId?: string; // color distinto para frentes
  backId: string;
  columns: Column[];
  position: { x: number; y: number; z: number; rotY: number };
  extras?: ModuleExtras;
  handle?: HandleStyle;
  sliding?: number; // hojas de puerta corrediza (0 = sin corredizas)
  slidingMount?: 'externa' | 'interna'; // rieles por fuera (delante del mueble) o por dentro (entre laterales)
  back?: BackType; // fondo trasero de 3 mm
  backRails?: BackRails; // travesaños traseros
  topGap?: number; // luz entre el borde superior y los frentes (mm); vacío = automático
  frontRail?: boolean; // travesaño delantero arriba (los frentes bajan); vacío = sí en muebles con mesón
  wall?: string; // pared a la que pertenece (A, B, C, isla)
  /** Esquinero en L (una sola pieza): el mueble sigue por la otra pared.
   *  side: punta donde dobla (derecha o izquierda); length: cuánto ocupa en la otra pared, medido desde la pared de atrás */
  corner?: { side: 'left' | 'right'; length: number };
}

export interface RoomWall {
  id: string; // A, B, C
  length: number;
}

export interface Room {
  shape: RoomShape;
  walls: RoomWall[];
  height: number;
  depth?: number; // fondo de la habitación (paralela / isla)
}

export interface Client {
  name: string;
  phone: string;
  address?: string;
}

export interface Workshop {
  name: string;
  phone: string;
  city?: string;
  logoDataUrl?: string;
}

export type ProjectStatus = 'borrador' | 'enviado' | 'aprobado' | 'en_corte' | 'en_armado' | 'instalado' | 'cancelado';

export interface ClientResponse {
  action: 'aprobar' | 'cambios';
  name: string;
  comment: string;
  tier: Tier;
  frontBoardId: string | null;
  total: number;
  at?: string;
}

export interface ShareInfo {
  token: string;
  sharedAt: string;
  colorIds: string[];
}

export interface Project {
  id: string;
  name: string;
  client: Client;
  modules: CabinetModule[];
  tier: Tier;
  status: ProjectStatus;
  notes?: string;
  share?: ShareInfo;
  room?: Room;
  countertopColor?: string;
  laborMode?: LaborMode;
  laborValue?: number; // valor fijo de mano de obra
  referenceImage?: string; // foto o boceto de referencia (imagen reducida)
  clientResponse?: ClientResponse | null;
  createdAt: string;
  updatedAt: string;
}

// ---- Resultados del motor ----

export type PartRole =
  | 'lateral' | 'piso' | 'techo' | 'travesano' | 'divisor' | 'estante_fijo' | 'estante'
  | 'fondo' | 'puerta' | 'frente_cajon' | 'cajon_lado' | 'cajon_frente_int' | 'cajon_fondo' | 'zocalo' | 'tubo'
  | 'tapa_ciega' | 'relleno' | 'corrediza' | 'travesano_trasero' | 'travesano_frontal';

export interface Edges { l1: boolean; l2: boolean; a1: boolean; a2: boolean }

/** Pieza física colocada en el espacio del módulo (para el 3D) */
export interface Part {
  id: string;
  glass?: boolean;
  moduleId: string;
  role: PartRole;
  name: string;
  size: [number, number, number]; // x, y, z
  pos: [number, number, number]; // esquina mínima (x, y, z) en coordenadas del módulo
  material: 'board' | 'front' | 'back' | 'metal';
  cut: { length: number; width: number; edges: Edges } | null; // null = no se corta (no pasa)
  group?: { id: string; type: 'door' | 'drawer' | 'lift' | 'slide'; hinge?: 'left' | 'right'; pivot?: [number, number, number]; shift?: number; face?: 'x-' | 'x+' };
  leg?: boolean; // pieza del tramo que dobla (esquinero en L)
}

/** Pieza de la lista de cortes (agrupada) */
export interface CutPiece {
  key: string;
  moduleName: string;
  name: string;
  qty: number;
  length: number;
  width: number;
  edges: Edges;
  materialId: string;
  materialKind: 'board' | 'back';
}

export interface HardwareCount {
  hinges: number;
  slidePairs: number;
  slideLengths: Record<string, number>;
  handles: number;
  shelfSupports: number;
  screws: number;
  legs: number;
  glassArea: number; // m²
  rails: number; // tubos de colgar (metros)
  gasPistons: number;
  slidingDoors: number; // hojas corredizas
  slidingRail: number; // metros de riel
}

export interface Warning {
  level: 'error' | 'aviso' | 'sugerencia';
  moduleName: string;
  message: string;
}

export interface Placement {
  pieceKey: string;
  name: string;
  x: number;
  y: number;
  w: number; // a lo largo de la hoja
  h: number;
  rotated: boolean;
}

export interface SheetLayout {
  materialId: string;
  index: number;
  sheetLength: number;
  sheetWidth: number;
  placements: Placement[];
  usedArea: number;
  utilization: number; // 0..1
}

export interface MaterialPlan {
  materialId: string;
  materialName: string;
  kind: 'board' | 'back';
  sheets: SheetLayout[];
  unplaced: { pieceKey: string; name: string; length: number; width: number }[];
  utilization: number;
}

export interface BudgetLine {
  label: string;
  qty: number;
  unit: string;
  unitPrice: number;
  total: number;
}

export interface TierBudget {
  tier: Tier;
  lines: BudgetLine[];
  materials: number;
  labor: number;
  extras: number;
  total: number;
  deposit: number;
}
