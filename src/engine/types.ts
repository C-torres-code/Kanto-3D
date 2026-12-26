// Kanto 3D — tipos del motor de cálculo
// Todas las medidas en milímetros. Precios en la moneda configurada (COP por defecto).

export type ModuleKind = 'bajo' | 'alto' | 'torre' | 'closet' | 'libre' | 'electro';
export type HandleStyle = 'barra' | 'sin';
export type RoomShape = 'lineal' | 'L' | 'U' | 'paralela' | 'isla';
export type SectionKind = 'puertas' | 'cajones' | 'estantes' | 'abierto' | 'hueco' | 'ciego';
export type LaborMode = 'porcentaje' | 'metro' | 'fijo';
export type BackType = 'completo' | 'sin';
export type BackRails = 'ninguno' | 'arriba' | 'abajo' | 'ambos';
/** gamas de la cotización: la primera es solo los muebles, sin herrajes */
export type Tier = 'sin_herrajes' | 'basico' | 'estandar' | 'premium';
export type HardwareTier = Exclude<Tier, 'sin_herrajes'>;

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
  grainDir?: 'largo' | 'ancho'; // hacia dónde corre la veta en la hoja (por defecto a lo largo)
  rh: boolean; // resistente a la humedad
  price: number; // por hoja
  half?: HalfSheet; // el distribuidor vende media hoja
}

/** media hoja: cortada a lo ancho (mitad del largo, 1220 × 1830) o a lo largo (mitad del ancho, 2440 × 915) */
export interface HalfSheet { cut: 'ancho' | 'largo'; price?: number } // price vacío = la mitad de la hoja

export interface BackBoard {
  id: string;
  name: string;
  color: string;
  thickness: number;
  sheetLength: number;
  sheetWidth: number;
  price: number;
  half?: HalfSheet;
}

export interface HardwarePrices {
  hinge: number; // por bisagra
  slidePair: number; // por par de correderas
  handle: number; // por tirador
  shelfSupport?: number; // (versiones anteriores) ahora es un precio único en Prices.shelfSupport
  gasPiston: number; // gato hidráulico (pistón) para puertas hacia arriba
  leg: number; // pata niveladora
  cornerHinge: number; // bisagra esquinera (une las dos puertas del esquinero en L)
}

/** máquina de corte: escuadradora y sierra vertical cortan en guillotina (de lado a lado); la CNC recorta cualquier forma */
export type CutMachine = 'escuadradora' | 'vertical' | 'cnc' | 'centro';
export interface MachineParams {
  kerf: number; // lo que se come cada corte: disco, o diámetro de la fresa en la CNC (también es la separación entre piezas)
  trim: number; // refilado o margen por cada borde de la hoja
  stages: 2 | 3; // etapas de corte en guillotina
  minLength: number; // centro de corte: medida mínima de una pieza
  minWidth: number;
}

export type EdgeType = 'flexible' | 'rigido'; // cubrecanto flexible (1 mm) o rígido (3 mm)

export interface Prices {
  edgePerMeter: number; // cubrecanto flexible 1 mm
  edgeRigidPerMeter?: number; // cubrecanto rígido 3 mm
  countertopPerMeter: number; // mesón por metro lineal (0 = no incluido)
  glassDoorPerM2: number; // puertas de vidrio con marco
  ledPerMeter: number;
  screw: number; // por tornillo
  shelfSupport: number; // por soporte de estante
  leg?: number; // (versiones anteriores) ahora va por gama
  gasPiston?: number; // (versiones anteriores) ahora va por gama
  slidingKitPerDoor: number; // ruedas y guías por hoja corrediza
  slidingRailPerMeter: number; // riel superior e inferior
  laborPerMeter: number; // mano de obra por metro lineal
  hardware: Record<HardwareTier, HardwarePrices>;
  tierMarkup: Record<Tier, number>; // % extra sobre la mano de obra según la gama
  laborPercent: number; // mano de obra + ganancia, % sobre materiales
  extras: number; // transporte, instalación, etc. (valor fijo)
}

export interface Settings {
  kerf: number; // grosor del disco (escuadradora)
  trim: number; // refilado por cada borde de la hoja (escuadradora)
  machine?: CutMachine; // máquina con la que se corta (por defecto escuadradora)
  machines?: Partial<Record<CutMachine, Partial<MachineParams>>>;
  doorGap: number; // luz entre frentes
  edgeExtraPercent: number; // desperdicio de cubrecanto
  depositPercent: number; // anticipo
  validityDays: number;
  deliveryDays: number;
  currency: string;
  counterTopGap?: number; // con travesaño delantero: la puerta empieza esta medida más abajo del borde de arriba del travesaño (mm)
  edgeDeduct?: boolean; // descontar el grosor del cubrecanto de las medidas de corte (por defecto sí)
  edgeThickFlexible?: number; // grosor del cubrecanto flexible (mm, 1 por defecto)
  edgeThickRigid?: number; // grosor del cubrecanto rígido (mm, 3 por defecto)
  /** cómo se arma el piso de los cajones: 'dentro' = del mismo material, por dentro de laterales y frente/trasera; 'ranura' = lámina de 3 mm en ranura a 15 mm del borde */
  drawerBottom?: 'dentro' | 'ranura';
  drawerRibWidth?: number; // ancho del refuerzo central del piso de cajón en ranura (mm, 40 por defecto)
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
  inner?: boolean; // cajones: cajón interno dentro del cajón (el frente de afuera tapa los dos)
  innerAt?: number[]; // en cuáles cajones va el interno (0 = el de abajo); sin esto, en todos
  noBack?: boolean; // espacio abierto o estantes sin fondo: se ve de lado a lado
}

/** Acabados y accesorios visibles (no se cortan de la hoja) */
export interface ModuleExtras {
  countertop?: boolean; // mesón
  sink?: boolean; // lavaplatos
  cooktop?: boolean; // estufa / parrilla
  hood?: boolean; // campana
  led?: boolean; // tira LED bajo el mueble
  appliance?: 'nevera' | 'lavadora' | 'horno'; // solo para muebles tipo 'electro'
  overhang?: number; // vuelo del mesón hacia adelante (barra de isla)
  fillerLeft?: number; // relleno de esquina a la izquierda (mm)
  fillerRight?: number; // relleno de esquina a la derecha (mm)
}

/** Lo que va en una columna de un bajo de cocina */
export type ColumnAppliance = 'lavaplatos' | 'estufa' | 'horno';

export interface Column {
  id: string;
  width: number | 'auto'; // ancho libre interno
  sections: Section[]; // de abajo hacia arriba
  appliances?: ColumnAppliance[]; // bajos de cocina: lavaplatos, estufa u horno en esta columna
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
  backGroove?: boolean; // fondo de 3 mm metido en ranura (en vez de clavado atrás)
  topRails?: boolean; // bajos: false = sin los travesaños de arriba
  cornerBackBoard?: { long?: boolean; short?: boolean };
  builtIn?: { left?: boolean; right?: boolean; frame?: number; support?: 'lateral' | 'listones'; setback?: number; floorRail?: boolean }; // floorRail: con corredizas, sin piso: solo un travesaño al frente para los rieles // setback: lo de adentro (divisores, entrepaños, tubos…) empieza esta medida detrás del frente // support: si al lado de la pared hay entrepaños o cajones, lateral completo o listones de carga y tabla para los rieles en la pared // clóset empotrado: pared a ese lado; en vez del lateral va un marco angosto (frame mm de fondo) para las bisagras
  trunk?: {
    height: number;
    mode?: 'corrido' | 'partido' | 'aparte' | 'caja' | 'frente'; // caja: caja completa encima con laterales de frente a fondo (sin marcos) // corrido: los laterales suben; partido: el piso del maletero va de lado a lado y encima siguen los marcos; aparte: caja independiente; frente: solo un travesaño al frente
    posts?: number; // frente en travesaño: travesaños del medio (vacío = uno por cada divisor de abajo)
    divisions?: number; // divisiones del maletero (vacío = como las columnas de abajo)
    doorType?: 'batiente' | 'corrediza' | 'abatible'; // normales, corredizas o abatibles hacia arriba (con pistón)
    doorsPer?: 1 | 2; // puertas normales por división (vacío = según el ancho)
    leaves?: number; // hojas corredizas (vacío = según el ancho)
    shelf?: boolean; // entrepaño adentro del maletero
    open?: boolean; // sin puertas
    doors?: number; // (antes) cantidad de puertas
    dividers?: boolean; // (antes) false = sin divisores
  }; // maletero arriba: corrido (los laterales suben) o aparte (caja independiente)
  cornerFront?: 'recto' | 'diagonal' | 'curva'; // esquinero en L abierto: frente de piso, techo y entrepaños en L, en diagonal o curvo (óvalo o círculo)
  edgeBand?: { split?: boolean; all?: EdgeType; doors?: EdgeType; rest?: EdgeType }; // cubrecanto: todo igual, o uno para puertas y frentes de cajón y otro para el resto
  obstacles?: Obstacle[]; // (calculado) columnas de la pared que caen dentro del mueble // mueble en L que no va contra la pared: atrás va una lámina del mismo tablero (por dentro de laterales y pisos)
  cleat?: boolean; // colgador de chaflán a 45° (va con el fondo en ranura): una mitad en el mueble y otra en la pared
  topGap?: number; // luz entre el borde superior y los frentes (mm); vacío = automático
  frontRail?: boolean; // travesaño delantero arriba (los frentes bajan); vacío = sí en muebles con mesón
  frontRailFull?: boolean; // travesaño delantero completo, de lateral a lateral (los divisores llevan destaje)
  railDoorDrop?: number; // con travesaño delantero: la puerta empieza esta medida más abajo del borde de arriba del travesaño (vacío = la de Configuraciones)
  frontRailHeight?: number; // alto del travesaño delantero (mm); vacío = la luz de los frentes (mín. 40)
  wall?: string; // pared a la que pertenece (A, B, C, isla)
  /** Esquinero en L (una sola pieza): el mueble sigue por la otra pared.
   *  side: punta donde dobla (derecha o izquierda); length: cuánto ocupa en la otra pared, medido desde la pared de atrás */
  corner?: { side: 'left' | 'right'; length: number };
  /** Esquinero en L: hacia dónde abren juntas las dos puertas (lado largo o lado de la punta) */
  cornerOpen?: 'largo' | 'punta';
  /** muebles de piso: sobre patas niveladoras (por defecto) o sobre una losa de cemento */
  support?: 'patas' | 'losa';
  /** lleva zócalo (la tapa del frente de la base); por defecto sí */
  plinthBoard?: boolean;
  /** lado de las bisagras de las puertas sencillas (por defecto a la izquierda) */
  hingeSide?: 'left' | 'right';
  /** corredizas impares: hacia dónde corre la hoja del centro */
  slidingCenter?: 'izquierda' | 'derecha';
  /** regleta de ajuste (suplemento lateral) de los cajones internos, en mm (por defecto 60 con corredizas, 45 con bisagra) */
  drawerSpacer?: number;
}

export interface RoomWall {
  id: string; // A, B, C
  length: number;
}

/** Columna (pilar) pegada a una pared del lugar */
export interface WallColumn {
  id: string;
  wall: 'A' | 'B' | 'C';
  x: number; // desde la esquina con la pared A (en A: desde la esquina izquierda)
  width: number; // de frente
  depth: number; // cuánto sale de la pared
  height?: number; // vacío = del piso al techo
  cover?: boolean; // false = sin tapa columnas (el mueble solo se recorta)
}

/** Columna vista desde un mueble (mm, coordenadas del mueble: x a lo ancho, z desde atrás, y desde abajo) */
export interface Obstacle { x: number; w: number; d: number; y0: number; h: number; cover?: boolean; face?: 'A' | 'B' } // face B: contra el fondo del lado en los muebles en L (x va a lo largo de ese fondo)

export interface Room {
  shape: RoomShape;
  walls: RoomWall[];
  height: number;
  depth?: number; // fondo de la habitación (paralela / isla)
  columns?: WallColumn[];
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
  // datos opcionales: solo salen en la cotización y en el enlace del cliente si están llenos
  address?: string;
  nit?: string;
  email?: string;
  contactName?: string; // responsable
  payment?: string; // cuenta para pagos: Nequi, Daviplata o banco
  taxRegime?: '' | 'iva' | 'no_iva';
  warranty?: string; // texto de garantía
  website?: string;
  social?: string; // redes sociales
}

/** Favorito: guarda una COPIA del mueble o del proyecto (si cambias el original, el favorito no se daña) */
export interface Favorite {
  id: string;
  kind: 'mueble' | 'proyecto';
  name: string;
  note?: string;
  tags: string[];
  source?: string; // de dónde salió: plantilla, diseño o proyecto
  modules: CabinetModule[];
  room?: Room;
  countertop?: string;
  uses: number;
  lastUsedAt?: string;
  createdAt: string;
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
  /** Melaminas con veta: toda la pieza sigue la veta, o solo los frentes (se aprovecha más la hoja) */
  grainMode?: 'todo' | 'frentes';
  /** cómo se ve la veta en el mueble: vertical (a lo alto) u horizontal (a lo ancho) */
  grainLook?: 'vertical' | 'horizontal';
  referenceImage?: string; // foto o boceto de referencia (imagen reducida)
  deliveryDate?: string; // fecha de entrega (AAAA-MM-DD)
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
  cut: { length: number; width: number; edges: Edges; edgeMm?: number; trim?: [number, number] } | null; // trim: lados con canto en las puntas del largo y del ancho (piezas con forma) // null = no se corta (no pasa). edgeMm: mm de canto de una pieza que no es rectangular
  nestHole?: { pos: [number, number, number]; size: [number, number, number] }; // pieza en L o con forma: parte libre del rectángulo donde la CNC puede meter otras piezas
  outline?: [number, number][]; // pieza horizontal con forma (x, z del mueble): L en diagonal o curva
  group?: { id: string; type: 'door' | 'drawer' | 'lift' | 'slide' | 'fold'; hinge?: 'left' | 'right'; pivot?: [number, number, number]; shift?: number; face?: 'x-' | 'x+'; parent?: string; track?: number; after?: string[] };
  leg?: boolean; // pieza del tramo que dobla (esquinero en L)
  noHandle?: boolean; // frente sin tirador (hoja que va al lateral en el esquinero, cajón interno)
  cutouts?: { pos: [number, number, number]; size: [number, number, number] }[]; // destajes (cajas que se quitan, en coordenadas del mueble): por donde pasa un travesaño o una columna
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
  edgeMm?: number; // mm de canto por pieza, cuando no es rectangular
  edgeLen?: number; // mm de canto por pieza con la medida terminada (para sumar los metros)
  finishLength?: number; // medida terminada (con el canto)
  finishWidth?: number;
  grain?: boolean; // sigue la veta de la hoja
  shape?: [number, number][]; // forma de la pieza (largo, ancho) cuando no es rectangular
  hole?: { x: number; y: number; w: number; h: number }; // parte libre del rectángulo (CNC)
  edgeType?: EdgeType;
  materialId: string;
  materialKind: 'board' | 'back';
  front?: boolean; // pieza de frente (puertas, frentes de cajón): la que más se ve
}

export interface HardwareCount {
  hinges: number;
  cornerHinges: number; // bisagras esquineras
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
  shape?: [number, number][]; // contorno en coordenadas de la hoja (piezas con forma, CNC)
}

/** corte de guillotina, en el orden en que se hace */
export interface SheetCut { n: number; stage: 1 | 2 | 3; x1: number; y1: number; x2: number; y2: number; label: string }

export interface SheetLayout {
  materialId: string;
  index: number;
  sheetLength: number;
  sheetWidth: number;
  placements: Placement[];
  cuts?: SheetCut[];
  half?: boolean; // media hoja (sheetLength/sheetWidth ya son los de la media hoja)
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
  machine?: CutMachine;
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
