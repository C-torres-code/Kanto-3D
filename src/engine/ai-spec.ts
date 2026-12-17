// Asistente de diseño: la IA (o el modo básico) produce una "ficha" de diseño y
// el motor la convierte en muebles reales. Así el resultado siempre es fabricable.
import { generateCloset, generateKitchen, type LayoutResult } from './layout';
import { col, sec, TEMPLATES, uid } from './templates';
import type { BackBoard, Board, CabinetModule, RoomShape } from './types';

export interface CustomPart {
  tipo: 'puertas' | 'cajones' | 'estantes' | 'abierto' | 'hueco' | 'ciego';
  cantidad?: number;
  alto?: number;
  estantes?: number;
  tubos?: number;
  vidrio?: boolean;
  apertura?: 'lateral' | 'arriba';
  cajonesInternos?: number;
}
export interface CustomModule {
  nombre: string;
  tipo: 'bajo' | 'alto' | 'torre' | 'closet' | 'libre' | 'nevera';
  ancho: number;
  alto: number;
  fondo: number;
  zocalo?: number;
  alturaPiso?: number;
  corredizas?: number;
  meson?: boolean;
  lavaplatos?: boolean;
  estufa?: boolean;
  /** posición desde la izquierda (mm); si no se da, van uno al lado del otro */
  posX?: number;
  columnas: { ancho?: number; partes: CustomPart[] }[];
}

export interface DesignSpec {
  tipo: 'cocina' | 'closet' | 'muebles' | 'personalizado';
  nombre: string;
  resumen: string;
  supuestos: string[];
  cocina?: {
    forma: RoomShape;
    paredA: number;
    paredB?: number;
    paredC?: number;
    fondoCocina?: number;
    largoIsla?: number;
    alturaTecho?: number;
    nevera?: number;
    torreHorno?: boolean;
    alacenas?: 'normal' | 'vidrio' | 'ninguno';
    alacenasHastaTecho?: boolean;
    led?: boolean;
  };
  closet?: { largo: number; alto?: number; fondo?: number; puertas?: 'batientes' | 'abierto' | 'corredizas'; cajonera?: boolean };
  muebles?: { plantilla: string; ancho?: number; alto?: number; fondo?: number; alturaPiso?: number }[];
  personalizado?: CustomModule[];
  sinTiradores?: boolean;
  colores?: { cuerpo?: string; frentes?: string; alacenas?: string };
  meson?: string;
}

export interface SpecBuild extends LayoutResult {
  name: string;
  countertop?: string;
}

const clamp = (v: number | undefined, min: number, max: number, def: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : def;
  return Math.round(Math.min(max, Math.max(min, n)));
};

/** Convierte la ficha en muebles con el motor (valida y limita todas las medidas) */
export function buildFromSpec(spec: DesignSpec, boards: Board[], backs: BackBoard[]): SpecBuild {
  const has = (id?: string) => !!id && boards.some((b) => b.id === id);
  const backId = backs[0]?.id ?? '';
  const firstRh = boards.find((b) => b.rh)?.id ?? boards[0].id;
  const handle = spec.sinTiradores ? 'sin' as const : 'barra' as const;
  const fronts = has(spec.colores?.frentes) ? spec.colores!.frentes : undefined;
  const uppers = has(spec.colores?.alacenas) ? spec.colores!.alacenas : undefined;
  const extraWarnings: string[] = [];

  if (spec.tipo === 'cocina' && spec.cocina) {
    const k = spec.cocina;
    const body = has(spec.colores?.cuerpo) ? spec.colores!.cuerpo! : firstRh;
    if (!boards.find((b) => b.id === body)?.rh) extraWarnings.push('El cuerpo de la cocina no es RH: considera melamina resistente a la humedad.');
    const shape: RoomShape = ['lineal', 'L', 'U', 'paralela', 'isla'].includes(k.forma) ? k.forma : 'lineal';
    const wallA = clamp(k.paredA, 1200, 12000, 3000);
    const r = generateKitchen({
      shape,
      wallA,
      wallB: clamp(k.paredB, 1200, 8000, 2400),
      wallC: clamp(k.paredC, 1200, 12000, shape === 'paralela' ? wallA : 2400),
      roomDepth: clamp(k.fondoCocina, 1800, 8000, shape === 'isla' ? 3400 : 2400),
      islandLength: clamp(k.largoIsla, 900, 4000, 1800),
      height: clamp(k.alturaTecho, 2100, 3500, 2400),
      fridge: k.nevera === 0 ? 0 : clamp(k.nevera, 500, 1000, 700),
      tower: k.torreHorno ?? wallA >= 3000,
      uppers: k.alacenas ?? 'normal',
      uppersToCeiling: !!k.alacenasHastaTecho,
      led: k.led ?? true,
      handle,
      boardId: body,
      frontBoardId: fronts,
      upperFrontBoardId: uppers,
      backId,
    });
    return { ...r, warnings: [...r.warnings, ...extraWarnings], name: spec.nombre || 'Cocina', countertop: spec.meson };
  }

  if (spec.tipo === 'closet' && spec.closet) {
    const c = spec.closet;
    const body = has(spec.colores?.cuerpo) ? spec.colores!.cuerpo! : boards[0].id;
    const r = generateCloset({
      length: clamp(c.largo, 500, 8000, 2000),
      height: clamp(c.alto, 1500, 3000, 2400),
      depth: clamp(c.fondo, 350, 700, 580),
      doors: c.puertas === 'abierto' ? 'abierto' : c.puertas === 'corredizas' ? 'corredizas' : 'batientes',
      drawers: c.cajonera ?? true,
      handle,
      boardId: body,
      frontBoardId: fronts,
      backId,
    });
    return { ...r, name: spec.nombre || 'Clóset' };
  }

  if (spec.tipo === 'personalizado' && spec.personalizado?.length) {
    const body = has(spec.colores?.cuerpo) ? spec.colores!.cuerpo! : boards[0].id;
    const modules: CabinetModule[] = [];
    let x = 0;
    const kinds = ['bajo', 'alto', 'torre', 'closet', 'libre'] as const;
    const partKinds = ['puertas', 'cajones', 'estantes', 'abierto', 'hueco', 'ciego'] as const;
    for (const cm of spec.personalizado.slice(0, 16)) {
      if (cm.tipo === 'nevera') {
        const nev = TEMPLATES.find((t) => t.id === 'nevera')!.make();
        const width = clamp(cm.ancho, 500, 1200, 700);
        const px = typeof cm.posX === 'number' ? cm.posX : x;
        modules.push({ ...nev, id: uid('m'), width, height: clamp(cm.alto, 1200, 2200, 1800), position: { x: px, y: 0, z: 0, rotY: 0 } } as CabinetModule);
        x = Math.max(x, px + width);
        continue;
      }
      const kind = kinds.includes(cm.tipo as (typeof kinds)[number]) ? (cm.tipo as (typeof kinds)[number]) : 'libre';
      const width = clamp(cm.ancho, 150, 4000, 900);
      const height = clamp(cm.alto, 150, 2600, 2000);
      const columns = (cm.columnas?.length ? cm.columnas : [{ partes: [{ tipo: 'puertas' as const, cantidad: 2 }] }]).slice(0, 8).map((c) => col(
        (c.partes?.length ? c.partes : [{ tipo: 'abierto' as const }]).slice(0, 10).map((pt) => sec(
          partKinds.includes(pt.tipo) ? pt.tipo : 'abierto',
          clamp(pt.cantidad, pt.tipo === 'estantes' ? 0 : 1, pt.tipo === 'puertas' ? 2 : 12, pt.tipo === 'cajones' ? 2 : 1),
          typeof pt.alto === 'number' && pt.alto > 0 ? clamp(pt.alto, 80, 2600, 400) : 'auto',
          {
            shelves: pt.estantes ? clamp(pt.estantes, 0, 10, 0) : undefined,
            rails: pt.tubos ? clamp(pt.tubos, 0, 2, 0) : undefined,
            glass: pt.vidrio || undefined,
            opening: pt.apertura === 'arriba' ? 'arriba' : undefined,
            innerDrawers: pt.cajonesInternos ? clamp(pt.cajonesInternos, 0, 6, 0) : undefined,
          },
        )),
        typeof c.ancho === 'number' && c.ancho > 0 ? clamp(c.ancho, 100, 4000, 400) : 'auto',
      ));
      const aereo = kind === 'alto';
      modules.push({
        id: uid('m'), name: cm.nombre || 'Mueble', kind, width, height, depth: clamp(cm.fondo, 100, 1200, aereo ? 330 : 560),
        plinth: clamp(cm.zocalo, 0, 200, kind === 'bajo' || kind === 'torre' ? 100 : kind === 'closet' ? 80 : 0),
        boardId: body, frontBoardId: fronts, backId, handle, columns,
        sliding: cm.corredizas ? clamp(cm.corredizas, 0, 6, 0) : undefined,
        extras: cm.meson || cm.lavaplatos || cm.estufa ? { countertop: !!cm.meson, sink: cm.lavaplatos || undefined, cooktop: cm.estufa || undefined } : undefined,
        position: { x: typeof cm.posX === 'number' ? cm.posX : x, y: clamp(cm.alturaPiso, 0, 2500, aereo ? 1450 : 0), z: 0, rotY: 0 },
      });
      if (typeof cm.posX === 'number') x = Math.max(x, cm.posX + (aereo ? 0 : width));
      else if (!aereo) x += width;
    }
    const length = Math.max(x, ...modules.map((m) => m.position.x + m.width), 1000);
    return { modules, room: { shape: 'lineal', walls: [{ id: 'A', length }], height: 2400 }, warnings: extraWarnings, name: spec.nombre || 'Diseño a medida', countertop: spec.meson };
  }

  // Muebles sueltos, uno al lado del otro
  const body = has(spec.colores?.cuerpo) ? spec.colores!.cuerpo! : boards[0].id;
  const modules: CabinetModule[] = [];
  const xByLevel = { piso: 0, aereo: 0 };
  for (const item of spec.muebles ?? []) {
    const t = TEMPLATES.find((x) => x.id === item.plantilla);
    if (!t) { extraWarnings.push(`No conozco el mueble "${item.plantilla}".`); continue; }
    const made = t.make();
    const width = clamp(item.ancho, 200, 4000, made.width);
    const height = clamp(item.alto, 150, 3000, made.height);
    const depth = clamp(item.fondo, 100, 1200, made.depth);
    const aereo = made.kind === 'alto';
    const level = aereo ? 'aereo' : 'piso';
    const y = clamp(item.alturaPiso, 0, 2500, aereo ? 1450 : 0);
    modules.push({ ...made, id: uid('m'), width, height, depth, boardId: body, frontBoardId: fronts, backId, handle, position: { x: xByLevel[level], y, z: 0, rotY: 0 } });
    xByLevel[level] += width;
  }
  const length = Math.max(xByLevel.piso, xByLevel.aereo, 1000);
  return { modules, room: { shape: 'lineal', walls: [{ id: 'A', length }], height: 2400 }, warnings: extraWarnings, name: spec.nombre || 'Proyecto', countertop: spec.meson };
}

// ------------------------------------------------------------------
// Modo básico: entiende descripciones sencillas sin conexión a la IA
// ------------------------------------------------------------------

function toMm(v: number, unit?: string): number {
  const u = (unit ?? '').toLowerCase();
  if (u === 'mm') return v;
  if (u === 'cm') return v * 10;
  if (u.startsWith('m')) return v * 1000;
  if (v < 15) return v * 1000; // "3,20" = metros
  if (v < 500) return v * 10; // "320" = centímetros
  return v;
}

const NUM = String.raw`(\d+(?:\.\d+)?)\s*(mm|cm|mts?|metros?|m)?\b`;

function takeMeasure(text: string, before: RegExp): { value?: number; text: string } {
  const re = new RegExp(before.source + String.raw`\s*(?:de\s*)?` + NUM, 'i');
  const m = text.match(re);
  if (!m) return { text };
  return { value: toMm(Number(m[1]), m[2]), text: text.replace(m[0], ' ') };
}

export function parseDescription(raw: string, boards: Board[]): DesignSpec {
  let t = ` ${raw.toLowerCase().normalize('NFC')} `.replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s*[x×]\s*(\d)/g, '$1 por $2');
  const supuestos: string[] = [];
  const has = (re: RegExp) => re.test(t);

  // colores (en el orden en que aparecen)
  const names = boards.map((b) => ({ id: b.id, rh: b.rh, key: b.name.toLowerCase().replace(/\s*rh$/, '') })).sort((a, b) => b.key.length - a.key.length);
  const found: { id: string; at: number; rh: boolean }[] = [];
  for (const n of names) {
    const at = t.indexOf(n.key);
    if (at >= 0 && !found.some((f) => Math.abs(f.at - at) < n.key.length)) found.push({ id: n.id, at, rh: n.rh });
  }
  found.sort((a, b) => a.at - b.at);
  const colorIds = found.filter((f) => !f.rh).map((f) => f.id);

  const sinTiradores = has(/sin (tiradores|manijas|jaladeras)|push|gola/);
  const meson = has(/m[aá]rmol negro/) ? 'marmol-negro' : has(/m[aá]rmol/) ? 'marmol-claro' : has(/granito/) ? 'granito-gris' : has(/cemento/) ? 'cemento' : has(/mes[oó]n de madera|mes[oó]n en madera/) ? 'madera' : undefined;

  if (has(/cl[oó]set|vestier|armario|ropero|guardarropa/)) {
    const alto = takeMeasure(t, /(?:alto|altura|techo)/); t = alto.text;
    const fondo = takeMeasure(t, /(?:fondo|profundidad)/); t = fondo.text;
    const nums = [...t.matchAll(new RegExp(NUM, 'gi'))].map((m) => toMm(Number(m[1]), m[2]));
    const largo = nums[0] ?? 2000;
    if (!nums.length) supuestos.push('No vi el largo: usé 2 m.');
    if (!alto.value && nums[1] === undefined) supuestos.push('Alto estándar de 2,40 m.');
    const abierto = has(/vestier|sin puertas|abierto/);
    const corredizas = has(/corrediz|corredera|deslizante/);
    const puertas = abierto ? 'abierto' as const : corredizas ? 'corredizas' as const : 'batientes' as const;
    const tipoTxt = { abierto: 'Vestier abierto', corredizas: 'Clóset con puertas corredizas', batientes: 'Clóset con puertas' }[puertas];
    return {
      tipo: 'closet', nombre: abierto ? 'Vestier' : 'Clóset', resumen: `${tipoTxt} de ${(largo / 1000).toFixed(2)} m.`, supuestos,
      closet: { largo, alto: alto.value ?? (nums[1] && nums[1] > 1500 ? nums[1] : undefined), fondo: fondo.value, puertas, cajonera: !has(/sin caj[oó]n/) },
      sinTiradores, colores: { frentes: colorIds[0], cuerpo: colorIds[1] },
    };
  }

  if (has(/cocina|lavaplatos|alacena|estufa/)) {
    const neveraRaw = has(/sin nevera/) ? { value: 0, text: t } : has(/d[uú]plex|side by side/) ? { value: 900, text: t } : takeMeasure(t, /nevera/);
    t = neveraRaw.text;
    const techo = takeMeasure(t, /(?:techo|altura)/); t = techo.text;
    const isla = takeMeasure(t, /isla/); t = isla.text;
    const fondo = takeMeasure(t, /(?:fondo|profundidad)/); t = fondo.text;
    const nums = [...t.matchAll(new RegExp(NUM, 'gi'))].map((m) => toMm(Number(m[1]), m[2])).filter((v) => v >= 900);
    const forma: RoomShape = has(/\ben (u|forma de u)\b/) ? 'U' : has(/\ben (l|ele|forma de l)\b/) ? 'L' : has(/isla/) ? 'isla' : has(/paralela|pasillo|enfrentad/) ? 'paralela' : 'lineal';
    const paredA = nums[0] ?? 3000;
    if (!nums.length) supuestos.push('No vi la medida de la pared: usé 3 m.');
    if (forma === 'L' && nums[1] === undefined) supuestos.push('Pared derecha de 2,40 m.');
    if (!techo.value) supuestos.push('Techo de 2,40 m.');
    if (neveraRaw.value === undefined) supuestos.push('Espacio de nevera de 70 cm.');
    const nevera = neveraRaw.value === undefined ? 700 : neveraRaw.value;
    supuestos.push('Cuerpo en melamina RH por la humedad.');
    const formaTxt = { lineal: 'lineal', L: 'en L', U: 'en U', paralela: 'paralela', isla: 'con isla' }[forma];
    return {
      tipo: 'cocina', nombre: `Cocina ${formaTxt}`, resumen: `Cocina ${formaTxt} de ${(paredA / 1000).toFixed(2)} m${nums[1] ? ` × ${(nums[1] / 1000).toFixed(2)} m` : ''}.`, supuestos,
      cocina: {
        forma, paredA, paredB: forma === 'L' || forma === 'U' ? nums[1] : undefined, paredC: forma === 'U' ? nums[2] ?? nums[1] : forma === 'paralela' ? nums[1] : undefined,
        fondoCocina: fondo.value, largoIsla: isla.value, alturaTecho: techo.value, nevera,
        torreHorno: has(/sin (torre|horno)/) ? false : has(/horno|torre/) ? true : undefined,
        alacenas: has(/sin (alacenas|a[eé]reos|muebles altos)/) ? 'ninguno' : has(/vidrio/) ? 'vidrio' : 'normal',
        alacenasHastaTecho: has(/hasta el techo/), led: !has(/sin (led|luces)/),
      },
      sinTiradores, colores: { frentes: colorIds[0], alacenas: colorIds[1] }, meson,
    };
  }

  // muebles sueltos
  const MAP: [RegExp, string][] = [
    [/\btv\b|televisi|centro de entretenimiento/, 'centro-tv'], [/biblioteca|librero/, 'biblioteca'], [/escritorio/, 'escritorio'],
    [/lavamanos|mueble de ba[ñn]o/, 'bano-lavamanos'], [/botiqu[ií]n/, 'botiquin'], [/zapatero/, 'zapatero'], [/mesa de noche|mesita de noche|nochero/, 'mesa-noche'],
    [/lavadero|lavander[ií]a/, 'lavanderia'], [/repisa/, 'alacena-abierta'],
  ];
  const nums = [...t.matchAll(new RegExp(NUM, 'gi'))].map((m) => toMm(Number(m[1]), m[2]));
  const muebles = MAP.filter(([re]) => re.test(t)).map(([, id], i) => ({ plantilla: id, ancho: i === 0 ? nums[0] : undefined }));
  if (!muebles.length) {
    muebles.push({ plantilla: 'bajo-2p', ancho: nums[0] });
    supuestos.push('No reconocí el tipo de mueble: empecé con un mueble de 2 puertas.');
  }
  const tv = muebles.find((m) => m.plantilla === 'centro-tv');
  if (tv && has(/a los lados|a cada lado|laterales/)) {
    return { tipo: 'muebles', nombre: 'Pared de TV', resumen: 'Centro de TV con bibliotecas a los lados.', supuestos: [...supuestos, 'Bibliotecas de 50 cm.'], muebles: [{ plantilla: 'biblioteca', ancho: 500 }, tv, { plantilla: 'biblioteca', ancho: 500 }], sinTiradores, colores: { frentes: colorIds[0], cuerpo: colorIds[1] }, meson };
  }
  return { tipo: 'muebles', nombre: 'Proyecto', resumen: `${muebles.length} mueble(s) según tu descripción.`, supuestos, muebles, sinTiradores, colores: { frentes: colorIds[0], cuerpo: colorIds[1] }, meson };
}

/** Modo básico: aplica pedidos de cambio comunes sobre la ficha anterior */
export function refineSpec(prev: DesignSpec, raw: string, boards: Board[]): DesignSpec {
  const t = ` ${raw.toLowerCase()} `.replace(/(\d),(\d)/g, '$1.$2');
  const has = (re: RegExp) => re.test(t);
  const spec: DesignSpec = structuredClone(prev);
  const done: string[] = [];
  spec.colores = { ...(spec.colores ?? {}) };

  // colores mencionados
  const names = boards.filter((b) => !b.rh).map((b) => ({ id: b.id, key: b.name.toLowerCase() })).sort((a, b) => b.key.length - a.key.length);
  const color = (re: RegExp) => { const m = t.match(re); if (!m) return undefined; return names.find((n) => m[1].includes(n.key))?.id; };
  const upperColor = color(/alacenas?[^.]*?en ([a-záéíóúñ ]+)/);
  if (upperColor) { spec.colores.alacenas = upperColor; done.push('color de alacenas'); }
  const frontColor = color(/(?:hazla|hazlo|ponla|ponlo|c[aá]mbiala|c[aá]mbialo|frentes|puertas|color)[^.]*?(?:en |a |de )?([a-záéíóúñ ]+)/) ?? (upperColor ? undefined : color(/\ben ([a-záéíóúñ ]+)/));
  if (frontColor) { spec.colores.frentes = frontColor; done.push('color de frentes'); }

  if (has(/sin tiradores|sin manijas|push/)) { spec.sinTiradores = true; done.push('sin tiradores'); }
  else if (has(/con tiradores|con manijas/)) { spec.sinTiradores = false; done.push('con tiradores'); }
  const meson = has(/m[aá]rmol negro/) ? 'marmol-negro' : has(/m[aá]rmol/) ? 'marmol-claro' : has(/granito/) ? 'granito-gris' : has(/cemento/) ? 'cemento' : has(/cuarzo/) ? 'cuarzo-blanco' : undefined;
  if (meson) { spec.meson = meson; done.push('mesón'); }

  const num = (re: RegExp) => { const m = t.match(new RegExp(re.source + String.raw`[^0-9]{0,20}` + NUM, 'i')); return m ? toMm(Number(m[1]), m[2]) : undefined; };

  if (spec.tipo === 'cocina' && spec.cocina) {
    const k = spec.cocina;
    if (has(/isla/)) { k.forma = 'isla'; k.fondoCocina = k.fondoCocina ?? 3400; done.push('isla'); }
    else if (has(/\ben (u|forma de u)\b/)) { k.forma = 'U'; done.push('forma en U'); }
    else if (has(/\ben (l|ele|forma de l)\b/)) { k.forma = 'L'; done.push('forma en L'); }
    else if (has(/paralela|pasillo/)) { k.forma = 'paralela'; done.push('paralela'); }
    else if (has(/lineal|una sola pared|recta/)) { k.forma = 'lineal'; done.push('lineal'); }
    if (has(/sin alacenas|sin a[eé]reos/)) { k.alacenas = 'ninguno'; done.push('sin alacenas'); }
    else if (has(/vidrio/)) { k.alacenas = has(/sin vidrio/) ? 'normal' : 'vidrio'; done.push('alacenas'); }
    if (has(/hasta el techo/)) { k.alacenasHastaTecho = true; done.push('alacenas hasta el techo'); }
    if (has(/sin nevera/)) { k.nevera = 0; done.push('sin nevera'); }
    if (has(/sin (torre|horno)/)) { k.torreHorno = false; done.push('sin torre de horno'); } else if (has(/con (torre|horno)|agr[eé]ga(le)? (una )?torre|agr[eé]ga(le)? (el )?horno/)) { k.torreHorno = true; done.push('torre de horno'); }
    if (has(/sin led|sin luces/)) { k.led = false; done.push('sin LED'); } else if (has(/\bled\b|luces/)) { k.led = true; done.push('LED'); }
    const isla = num(/isla/); if (isla) { k.largoIsla = isla; done.push('largo de la isla'); }
    const nevera = num(/nevera/); if (nevera) { k.nevera = nevera; done.push('nevera'); }
    const techo = num(/techo/); if (techo) { k.alturaTecho = techo; done.push('altura del techo'); }
    const derecha = num(/derecha|pared b/); if (derecha) { k.paredB = derecha; done.push('pared derecha'); }
    const izquierda = num(/izquierda|pared c/); if (izquierda) { k.paredC = izquierda; done.push('pared izquierda'); }
    const fondo = num(/fondo|pared a|pared del fondo/); if (fondo) { k.paredA = fondo; done.push('pared del fondo'); }
    const forma = { lineal: 'lineal', L: 'en L', U: 'en U', paralela: 'paralela', isla: 'con isla' }[k.forma];
    spec.nombre = `Cocina ${forma}`;
  } else if (spec.tipo === 'closet' && spec.closet) {
    const c = spec.closet;
    if (has(/sin puertas|abierto|vestier/)) { c.puertas = 'abierto'; done.push('sin puertas'); } else if (has(/corrediz|corredera|deslizante/)) { c.puertas = 'corredizas'; done.push('puertas corredizas'); } else if (has(/batiente|con puertas|puertas/)) { c.puertas = 'batientes'; done.push('puertas batientes'); }
    if (has(/sin caj/)) { c.cajonera = false; done.push('sin cajonera'); } else if (has(/caj[oó]n|cajonera/)) { c.cajonera = true; done.push('cajonera'); }
    const largo = num(/largo|ancho/); if (largo) { c.largo = largo; done.push('largo'); }
    const alto = num(/alto|altura/); if (alto) { c.alto = alto; done.push('alto'); }
  }
  spec.resumen = done.length ? `Listo: cambié ${done.join(', ')}.` : 'En modo básico no entendí ese cambio. Prueba con frases cortas como "con isla", "en blanco" o "sin alacenas".';
  return spec;
}
