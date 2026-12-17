// Diseñador propio (sin conexión): a partir de una descripción o de un boceto
// propone de 2 a 4 opciones de muebles. Cada opción es una "ficha" que el motor
// convierte en muebles fabricables (buildFromSpec).
import { parseDescription, refineSpec, type CustomModule, type CustomPart, type DesignSpec } from './ai-spec';
import type { KitchenSketch, KFront } from './kitchen-sketch';
import { UP_Y } from './layout';
import type { SketchGrid } from './sketch';
import type { Board } from './types';

export interface DesignOption {
  titulo: string;
  detalle: string;
  spec: DesignSpec;
}

const same = (a: DesignSpec, b: DesignSpec) => JSON.stringify({ ...a, resumen: '', nombre: '' }) === JSON.stringify({ ...b, resumen: '', nombre: '' });

/** Agrega la opción solo si es distinta de las que ya hay */
function push(list: DesignOption[], o: DesignOption) {
  if (list.length < 4 && !list.some((x) => same(x.spec, o.spec))) list.push(o);
}

// muebles sueltos que combinan bien o reemplazan al pedido
const ALTERNATIVES: Record<string, { titulo: string; detalle: string; muebles: { plantilla: string; ancho?: number }[] }[]> = {
  'bajo-2p': [
    { titulo: 'Con cajones arriba', detalle: 'Puertas abajo y cajones arriba: más fácil de organizar.', muebles: [{ plantilla: 'bajo-mixto' }] },
    { titulo: 'Cajonero', detalle: 'Todo en cajones: se ve todo de un vistazo.', muebles: [{ plantilla: 'bajo-4cajones' }] },
  ],
  'centro-tv': [
    { titulo: 'TV con bibliotecas', detalle: 'Bibliotecas de 50 cm a los lados.', muebles: [{ plantilla: 'biblioteca', ancho: 500 }, { plantilla: 'centro-tv' }, { plantilla: 'biblioteca', ancho: 500 }] },
    { titulo: 'TV con repisas', detalle: 'Repisas abiertas encima del mueble.', muebles: [{ plantilla: 'centro-tv' }] },
  ],
  biblioteca: [
    { titulo: 'Dos bibliotecas', detalle: 'Un par igual, una al lado de la otra.', muebles: [{ plantilla: 'biblioteca' }, { plantilla: 'biblioteca' }] },
  ],
  escritorio: [
    { titulo: 'Escritorio con biblioteca', detalle: 'Biblioteca al lado para libros y carpetas.', muebles: [{ plantilla: 'escritorio' }, { plantilla: 'biblioteca', ancho: 600 }] },
  ],
  'bano-lavamanos': [
    { titulo: 'Lavamanos con botiquín', detalle: 'Botiquín colgado encima del mueble.', muebles: [{ plantilla: 'bano-lavamanos' }, { plantilla: 'botiquin' }] },
  ],
  'mesa-noche': [
    { titulo: 'Par de mesas de noche', detalle: 'Una a cada lado de la cama.', muebles: [{ plantilla: 'mesa-noche' }, { plantilla: 'mesa-noche' }] },
  ],
  zapatero: [
    { titulo: 'Zapatero con cajonera', detalle: 'Cajones al lado para medias y accesorios.', muebles: [{ plantilla: 'zapatero' }, { plantilla: 'closet-cajonera' }] },
  ],
  'alacena-abierta': [
    { titulo: 'Alacena con puertas', detalle: 'Cerrada, guarda sin que se vea.', muebles: [{ plantilla: 'alacena-2p' }] },
    { titulo: 'Alacena con vidrio', detalle: 'Se ve lo de adentro y no se empolva.', muebles: [{ plantilla: 'alacena-vidrio' }] },
  ],
  lavanderia: [
    { titulo: 'Lavadero con lavadora', detalle: 'Deja el espacio de la lavadora al lado.', muebles: [{ plantilla: 'lavanderia' }, { plantilla: 'lavadora' }] },
  ],
};

/** De 2 a 4 opciones a partir de una descripción. Con `previous`, aplica el cambio pedido y propone variantes. */
export function designOptions(text: string, boards: Board[], previous?: DesignSpec): DesignOption[] {
  const base = previous ? refineSpec(previous, text, boards) : parseDescription(text, boards);
  const out: DesignOption[] = [];
  push(out, { titulo: previous ? 'Con tu cambio' : 'Como lo describiste', detalle: base.resumen, spec: base });

  if (base.tipo === 'cocina' && base.cocina) {
    const k = base.cocina;
    const v = (titulo: string, detalle: string, patch: Partial<NonNullable<DesignSpec['cocina']>>, extra: Partial<DesignSpec> = {}) =>
      push(out, { titulo, detalle, spec: { ...structuredClone(base), ...extra, cocina: { ...k, ...patch } } });
    if (!k.alacenasHastaTecho && k.alacenas !== 'ninguno') v('Alacenas hasta el techo', 'Más espacio de guardado y sin polvo encima de las alacenas.', { alacenasHastaTecho: true, led: true });
    if (k.alacenas !== 'vidrio' && k.alacenas !== 'ninguno') v('Alacenas con vidrio', 'Frentes de vidrio con marco: se ve más liviana.', { alacenas: 'vidrio' });
    if (!base.sinTiradores) v('Sin tiradores', 'Líneas limpias, se abre desde el borde.', {}, { sinTiradores: true });
    if (k.torreHorno !== true && k.paredA >= 2600) v('Con torre de horno', 'Horno y microondas a la altura de la mano.', { torreHorno: true });
    if (k.forma === 'lineal' && k.paredA >= 3000) v('En L', 'Aprovecha la pared de al lado para más mesón.', { forma: 'L', paredB: k.paredB ?? 2400 });
  } else if (base.tipo === 'closet' && base.closet) {
    const c = base.closet;
    const v = (titulo: string, detalle: string, patch: Partial<NonNullable<DesignSpec['closet']>>) =>
      push(out, { titulo, detalle, spec: { ...structuredClone(base), closet: { ...c, ...patch } } });
    if (c.puertas !== 'corredizas') v('Con puertas corredizas', 'Ideal si hay poco espacio frente al clóset.', { puertas: 'corredizas' });
    if (c.puertas !== 'batientes') v('Con puertas de bisagra', 'Se abre todo el clóset a la vez.', { puertas: 'batientes' });
    if (c.puertas !== 'abierto') v('Vestier abierto', 'Sin puertas: más económico y todo a la vista.', { puertas: 'abierto' });
    v(c.cajonera === false ? 'Con cajonera' : 'Sin cajonera', c.cajonera === false ? 'Cajones para ropa doblada.' : 'Más espacio para colgar.', { cajonera: c.cajonera === false });
  } else if (base.tipo === 'muebles' && base.muebles?.length) {
    const first = base.muebles[0];
    for (const alt of ALTERNATIVES[first.plantilla] ?? []) {
      push(out, { titulo: alt.titulo, detalle: alt.detalle, spec: { ...structuredClone(base), muebles: alt.muebles.map((x) => ({ ...x, ancho: x.ancho ?? (alt.muebles.length === 1 ? first.ancho : undefined) })) } });
    }
    push(out, { titulo: base.sinTiradores ? 'Con tiradores' : 'Sin tiradores', detalle: base.sinTiradores ? 'Tiradores de barra.' : 'Frentes lisos, se abren desde el borde.', spec: { ...structuredClone(base), sinTiradores: !base.sinTiradores } });
  } else if (base.tipo === 'personalizado' && base.personalizado) {
    push(out, { titulo: base.sinTiradores ? 'Con tiradores' : 'Sin tiradores', detalle: 'Mismo mueble, otro acabado.', spec: { ...structuredClone(base), sinTiradores: !base.sinTiradores } });
  }
  return out;
}

// ------------------------------------------------------------------
// Boceto o foto → opciones
// ------------------------------------------------------------------

export interface SketchHints {
  kind: 'auto' | 'closet' | 'cocina' | 'mueble';
  width?: number;
  height?: number;
  depth?: number;
  notes?: string;
}

/** Arma un mueble a medida con las celdas del boceto y una regla para cada celda */
function moduleFromGrid(grid: SketchGrid, W: number, H: number, D: number, kind: CustomModule['tipo'], decide: (cell: { w: number; h: number; split: boolean; bottom: boolean; top: boolean; col: number }) => CustomPart, extra: Partial<CustomModule> = {}): CustomModule {
  const plinth = kind === 'bajo' || kind === 'torre' ? 100 : kind === 'closet' ? 80 : 0;
  const innerH = H - plinth - 36;
  const columnas = grid.columns.map((c, ci) => {
    const cw = (c.x1 - c.x0) * W;
    // de abajo hacia arriba (el motor arma las partes desde el piso)
    const cells = [...c.cells].reverse();
    const partes: CustomPart[] = [];
    cells.forEach((cell, k) => {
      const ch = (cell.y1 - cell.y0) * innerH;
      const p = decide({ w: cw, h: ch, split: cell.split, bottom: k === 0, top: k === cells.length - 1, col: ci });
      const prev = partes[partes.length - 1];
      // cajones seguidos: una sola parte con varios cajones
      if (p.tipo === 'cajones' && prev?.tipo === 'cajones') { prev.cantidad = (prev.cantidad ?? 1) + (p.cantidad ?? 1); prev.alto = (prev.alto ?? 0) + ch; return; }
      partes.push({ ...p, alto: k === cells.length - 1 ? undefined : Math.round(ch) });
    });
    return { ancho: ci === grid.columns.length - 1 ? undefined : Math.round(cw), partes };
  });
  return { nombre: 'Mueble del boceto', tipo: kind, ancho: W, alto: H, fondo: D, zocalo: plinth, meson: kind === 'bajo', columnas, ...extra };
}

/** Grilla por defecto cuando el dibujo no se pudo leer: columnas de unos 60 a 90 cm */
function defaultGrid(W: number, H: number, kind: CustomModule['tipo']): SketchGrid {
  const n = Math.max(1, Math.round(W / (kind === 'closet' ? 900 : 700)));
  const columns = Array.from({ length: n }, (_, i) => {
    const cells = kind === 'closet'
      ? [{ y0: 0, y1: 0.18, split: false }, { y0: 0.18, y1: i % 2 === 0 ? 0.75 : 0.45, split: false }, ...(i % 2 === 0 ? [] : [{ y0: 0.45, y1: 0.75, split: false }]), { y0: 0.75, y1: 1, split: false }]
      : kind === 'bajo' ? (i % 2 === 0 ? [{ y0: 0, y1: 1, split: W / n > 600 }] : [{ y0: 0, y1: 0.33, split: false }, { y0: 0.33, y1: 0.66, split: false }, { y0: 0.66, y1: 1, split: false }])
        : [{ y0: 0, y1: 0.5, split: false }, { y0: 0.5, y1: 1, split: W / n > 600 }];
    return { x0: i / n, x1: (i + 1) / n, cells };
  });
  return { aspect: H / W, columns, confidence: 0, frame: { x0: 0, y0: 0, x1: 1, y1: 1 } };
}

const clampN = (v: number, a: number, b: number) => Math.round(Math.min(b, Math.max(a, v)));

function mm(v: number, unit?: string): number {
  const u = (unit ?? '').toLowerCase();
  if (u === 'mm') return v;
  if (u === 'cm') return v * 10;
  if (u.startsWith('m')) return v * 1000;
  return v < 15 ? v * 1000 : v < 500 ? v * 10 : v;
}
/** Medidas escritas en las notas: "1,80 de ancho", "alto 2,40", "180 x 240" */
export function measuresFromNotes(raw: string): { width?: number; height?: number; depth?: number } {
  const t = raw.toLowerCase().replace(/(\d),(\d)/g, '$1.$2');
  const N = String.raw`(\d+(?:\.\d+)?)\s*(mm|cm|mts?|metros?|m)?`;
  const find = (word: string) => {
    const a = t.match(new RegExp(String.raw`(?:${word})\s*(?:de|:)?\s*` + N));
    if (a) return mm(Number(a[1]), a[2]);
    const b = t.match(new RegExp(N + String.raw`\s*(?:de\s*)?(?:${word})`));
    return b ? mm(Number(b[1]), b[2]) : undefined;
  };
  let width = find('ancho|largo|frente'), height = find('alto|altura'), depth = find('fondo|profundidad');
  const x = t.match(new RegExp(N + String.raw`\s*(?:x|×|por)\s*` + N));
  if (x) { width = width ?? mm(Number(x[1]), x[2]); height = height ?? mm(Number(x[3]), x[4]); }
  return { width, height, depth };
}

/** ¿El dibujo es una cocina (alacenas arriba, bajos abajo y salpicadero en el medio)? */
export function looksLikeKitchen(k: KitchenSketch | null | undefined): boolean {
  if (!k || !k.base || !k.upper) return false;
  return k.gap > 0.08 && (k.fridge !== null || (k.base.fronts.length >= 2 && k.upper.fronts.length >= 2));
}

/** Cocina leída del boceto → de 2 a 4 opciones con los mismos frentes del dibujo */
export function kitchenSketchOptions(k: KitchenSketch, hints: SketchHints, boards: Board[]): { options: DesignOption[]; notice?: string } {
  const notes = (hints.notes ?? '').toLowerCase();
  const supuestos: string[] = [];
  const FRIDGE = 700;
  const fridge = k.fridge;
  const base = k.base!;
  const upper = k.upper;
  // ancho: el escrito manda; si no, cada frente del dibujo como un mueble de unos 45 cm
  let W = hints.width;
  if (!W) {
    W = Math.round(Math.max(900, base.fronts.length * 450) + (fridge ? FRIDGE : 0));
    supuestos.push(`No escribiste el ancho: supuse ${(W / 1000).toFixed(2)} m. Escríbelo (por ejemplo "1,78 de ancho") para que salga exacto.`);
  } else supuestos.push(`Ancho total de ${(W / 1000).toFixed(2)} m${fridge ? ', con la nevera incluida' : ''}.`);
  const runW = Math.max(600, W - (fridge ? FRIDGE : 0));
  const scale = runW / base.px; // mm por píxel en el frente de los bajos
  // alacena corta en la punta de la nevera: va encima de ella, con su mismo ancho
  const overFridge = !!(fridge && upper && upper.fronts.length > 1 && upper.fronts[fridge.side === 'right' ? upper.fronts.length - 1 : 0].short);
  const upperW = upper ? (overFridge ? W : Math.min(runW, Math.round(upper.px * scale))) : 0;
  const upperH = 720;
  const baseX0 = fridge?.side === 'left' ? FRIDGE : 0;
  const upperX0 = fridge?.side === 'left' && !overFridge ? FRIDGE : 0;
  supuestos.push('Bajos de 87 cm con mesón, alacenas a 1,45 m del piso. Las medidas de cada frente salen de la proporción del dibujo: revísalas.');
  if (fridge) supuestos.push(`Nevera de 70 cm a la ${fridge.side === 'right' ? 'derecha' : 'izquierda'}.`);

  // ancho de cada frente en mm, redondeado a 5 mm y cuadrado para que sumen el total
  const widths = (fronts: KFront[], total: number) => {
    const ws = fronts.map((f) => Math.max(150, Math.round(((f.x1 - f.x0) * total) / 5) * 5));
    ws[ws.length - 1] += total - ws.reduce((a, b) => a + b, 0);
    return ws;
  };
  const bw = widths(base.fronts, runW);
  let uw: number[] = [];
  if (upper && overFridge) {
    const fi = fridge!.side === 'right' ? upper.fronts.length - 1 : 0;
    const rest = upper.fronts.filter((_, i) => i !== fi);
    const span = rest.reduce((t, f) => t + (f.x1 - f.x0), 0);
    const rw = widths(rest.map((f) => ({ ...f, x0: 0, x1: (f.x1 - f.x0) / span })), runW);
    uw = fi === 0 ? [FRIDGE, ...rw] : [...rw, FRIDGE];
  } else if (upper) uw = widths(upper.fronts, upperW);
  // lavaplatos en el frente de puertas más ancho; estufa en el siguiente más ancho
  const doorIdx = base.fronts.map((f, i) => ({ i, w: bw[i], door: !f.cells.some((c) => c.kind === 'cajon') })).filter((x) => x.door && x.w >= 300).sort((a, b) => b.w - a.w);
  const sinkI = /sin lavaplatos/.test(notes) ? -1 : doorIdx[0]?.i ?? -1;
  const cookI = /sin estufa/.test(notes) ? -1 : doorIdx[1]?.i ?? -1;
  if (sinkI >= 0) supuestos.push('Lavaplatos y estufa en los muebles de puertas más anchos: cámbialos en el editor si van en otro lado.');

  type Variant = { cajonera?: boolean; vidrio?: boolean; sinTiradores?: boolean };
  const partsFor = (f: KFront, w: number, v: Variant, isBase: boolean, i: number): CustomPart[] => {
    if (isBase && v.cajonera && i !== sinkI && i !== cookI && !f.cells.some((c) => c.kind === 'cajon') && w >= 350) return [{ tipo: 'cajones', cantidad: 3 }];
    // divisiones muy bajas (menos del 15 %) son trazos sueltos: se juntan con la de al lado
    const cells: KFront['cells'] = [];
    for (const c of f.cells) {
      const last = cells[cells.length - 1];
      if (last && c.kind !== 'cajon' && last.kind !== 'cajon' && (c.h < 0.15 || last.h < 0.15)) { last.h += c.h; if (c.h > last.h - c.h) last.kind = c.kind; }
      else cells.push({ ...c });
    }
    const out: CustomPart[] = [];
    cells.forEach((c, ci) => {
      const prev = out[out.length - 1];
      const alto = ci === cells.length - 1 ? undefined : Math.round(c.h * (isBase ? 720 : upperH));
      if (c.kind === 'cajon') {
        if (prev?.tipo === 'cajones') { prev.cantidad = (prev.cantidad ?? 1) + 1; if (prev.alto && alto) prev.alto += alto; else prev.alto = undefined; return; }
        out.push({ tipo: 'cajones', cantidad: 1, alto });
      } else if (c.kind === 'abierto') out.push({ tipo: 'estantes', cantidad: c.h * upperH > 350 ? 1 : 0, alto });
      else out.push({ tipo: 'puertas', cantidad: w > 600 ? 2 : 1, alto, vidrio: !isBase && v.vidrio ? true : undefined, estantes: isBase ? 1 : undefined });
    });
    return out;
  };
  const modulesFor = (v: Variant): CustomModule[] => {
    const mods: CustomModule[] = [];
    let x = baseX0;
    base.fronts.forEach((f, i) => {
      mods.push({ nombre: i === sinkI ? 'Bajo lavaplatos' : i === cookI ? 'Bajo estufa' : f.cells.every((c) => c.kind === 'cajon') ? 'Cajonera' : 'Bajo', tipo: 'bajo', ancho: bw[i], alto: 870, fondo: 560, meson: true, lavaplatos: i === sinkI || undefined, estufa: i === cookI || undefined, posX: x, columnas: [{ partes: partsFor(f, bw[i], v, true, i) }] });
      x += bw[i];
    });
    if (upper) {
      let ux = upperX0;
      upper.fronts.forEach((f, i) => {
        const shortH = Math.min(450, Math.round(upperH * 0.5 / 10) * 10);
        mods.push(f.short
          ? { nombre: 'Alacena sobre nevera', tipo: 'alto', ancho: uw[i], alto: shortH, fondo: 330, alturaPiso: UP_Y + upperH - shortH, posX: ux, columnas: [{ partes: [{ tipo: 'puertas', cantidad: 1, apertura: 'arriba' }] }] }
          : { nombre: 'Alacena', tipo: 'alto', ancho: uw[i], alto: upperH, fondo: 330, alturaPiso: UP_Y, posX: ux, columnas: [{ partes: partsFor(f, uw[i], v, false, i) }] });
        ux += uw[i];
      });
    }
    if (fridge) mods.push({ nombre: 'Nevera', tipo: 'nevera', ancho: FRIDGE, alto: 1800, fondo: 680, posX: fridge.side === 'right' ? baseX0 + runW : 0, columnas: [] });
    return mods;
  };
  const sinTir = /sin tiradores|sin manijas|push|gola/.test(notes);
  const colores = parseDescription(hints.notes ?? '', boards).colores;
  const mk = (titulo: string, detalle: string, v: Variant): DesignOption => ({
    titulo, detalle,
    spec: { tipo: 'personalizado', nombre: 'Cocina del boceto', resumen: `Cocina de ${(W! / 1000).toFixed(2)} m leída del boceto: ${base.fronts.length} bajos${upper ? `, ${upper.fronts.length} alacenas` : ''}${fridge ? ' y nevera' : ''}.`, supuestos, personalizado: modulesFor(v), sinTiradores: (v.sinTiradores ?? sinTir) || undefined, colores },
  });
  const out: DesignOption[] = [];
  push(out, mk('Como el boceto', 'Los mismos frentes del dibujo: puertas, cajones y nichos.', {}));
  push(out, mk('Con más cajones', 'Los bajos de puertas (menos lavaplatos y estufa) como cajoneras.', { cajonera: true }));
  if (upper) push(out, mk('Alacenas con vidrio', 'Puertas de las alacenas en vidrio con marco.', { vidrio: true }));
  push(out, mk(sinTir ? 'Con tiradores' : 'Sin tiradores', sinTir ? 'Tiradores de barra.' : 'Frentes lisos, se abren desde el borde.', { sinTiradores: !sinTir }));
  return { options: out, notice: k.confidence < 0.5 ? 'El dibujo no se leyó del todo claro: revisa los muebles y ajústalos en el editor.' : undefined };
}

export function sketchOptions(grid: SketchGrid | null, hints: SketchHints, boards: Board[], kitchen?: KitchenSketch | null): { options: DesignOption[]; notice?: string } {
  const notes = (hints.notes ?? '').toLowerCase();
  const written = measuresFromNotes(notes);
  hints = { ...hints, width: hints.width ?? written.width, height: hints.height ?? written.height, depth: hints.depth ?? written.depth };
  // cocinas: alacenas arriba y bajos abajo (también en perspectiva)
  const saysKitchen = hints.kind === 'cocina' || (hints.kind === 'auto' && /cocina|lavaplatos|mes[oó]n|estufa/.test(notes));
  if (kitchen?.base && (saysKitchen ? true : hints.kind === 'auto' && looksLikeKitchen(kitchen))) return kitchenSketchOptions(kitchen, hints, boards);
  const aspect = grid?.aspect && grid.aspect > 0.1 && grid.aspect < 6 ? grid.aspect : 1;
  // medidas: las que escribió el carpintero mandan; lo que falta sale de la proporción del dibujo
  let W = hints.width, H = hints.height;
  let kind = hints.kind;
  if (kind === 'auto') {
    if (/cl[oó]set|armario|ropero|vestier/.test(notes)) kind = 'closet';
    else if (/cocina|lavaplatos|mes[oó]n/.test(notes)) kind = 'cocina';
  }
  if (!W && !H) {
    if (kind === 'closet' || (kind === 'auto' && aspect >= 0.9)) H = 2400;
    else if (kind === 'cocina') H = 870;
    else W = 1500;
  }
  if (W && !H) H = W * aspect;
  if (H && !W) W = H / aspect;
  W = clampN(W!, 300, 6000);
  H = clampN(H!, 300, 2700);
  if (kind === 'auto') kind = H >= 1800 && W >= 800 ? 'closet' : H <= 1000 && W >= H ? 'cocina' : 'mueble';
  // los laterales tienen que salir de una hoja (2,44 m): alto máximo de 2,48 m en clóset y 2,40 m en lo demás
  const maxH = kind === 'closet' ? 2480 : 2400;
  const capped = H > maxH;
  if (capped) H = maxH;
  const mk: CustomModule['tipo'] = kind === 'closet' ? 'closet' : kind === 'cocina' ? 'bajo' : H >= 1800 ? 'torre' : 'libre';
  const D = clampN(hints.depth ?? (mk === 'closet' ? 580 : mk === 'bajo' ? 560 : mk === 'torre' ? 560 : 400), 150, 1000);

  const notice = !grid
    ? 'No pude distinguir las líneas del dibujo: armé las opciones con tus medidas y una distribución estándar. Mejora la foto (de frente, con buena luz) o dibuja con marcador.'
    : grid.confidence < 0.5
      ? 'El dibujo no se leyó del todo claro: revisa las divisiones y ajústalas en el editor.'
      : undefined;
  const g = grid && grid.columns.length ? grid : defaultGrid(W, H, mk);

  const base = parseDescription(hints.notes ?? '', boards);
  const common: Partial<DesignSpec> = { sinTiradores: /sin tiradores|sin manijas|push|gola/.test(notes) || undefined, colores: base.colores };
  const supuestos: string[] = [];
  if (!hints.width) supuestos.push(`Ancho calculado con la proporción del dibujo: ${(W / 1000).toFixed(2)} m.`);
  if (!hints.height) supuestos.push(`Alto ${hints.width ? 'calculado con la proporción del dibujo' : 'estándar'}: ${(H / 1000).toFixed(2)} m.`);
  if (!hints.depth) supuestos.push(`Fondo estándar de ${D / 10} cm.`);
  if (capped) supuestos.push(`Alto limitado a ${(H / 1000).toFixed(2)} m para que los laterales salgan de una hoja; si es más alto, agrega un altillo encima.`);
  const closet = mk === 'closet';
  const tall = (h: number) => closet && h > 900;
  const sliding = /corrediz|corredera|deslizante/.test(notes);

  const spec = (titulo: string, resumen: string, mod: CustomModule): DesignSpec => ({ tipo: 'personalizado', nombre: titulo, resumen, supuestos, personalizado: [mod], ...common });
  const out: DesignOption[] = [];

  // 1) Como el boceto: partes bajas = cajones, el resto puertas (dos si hay línea en el medio o es ancho)
  const asDrawn = (c: { w: number; h: number; split: boolean }): CustomPart =>
    c.h < 300 ? { tipo: 'cajones', cantidad: 1 } : { tipo: 'puertas', cantidad: c.split || c.w > 600 ? 2 : 1, tubos: tall(c.h) ? 1 : undefined, estantes: tall(c.h) ? 0 : clampN(c.h / 380 - 1, 0, 4) };
  push(out, { titulo: 'Como el boceto', detalle: 'Cada división del dibujo: partes bajas como cajones y el resto con puertas.', spec: spec('Mueble del boceto', 'Mueble a medida leído del boceto.', moduleFromGrid(g, W, H, D, mk, asDrawn, sliding && closet ? { corredizas: Math.max(2, Math.round(W / 1000)) } : {})) });

  // 2) Abierto: sin puertas, con entrepaños (o tubo en el clóset)
  push(out, { titulo: 'Abierto', detalle: closet ? 'Sin puertas, con tubos para colgar y entrepaños: tipo vestier.' : 'Sin puertas, con entrepaños: más económico.', spec: spec('Mueble abierto', 'Versión abierta del boceto.', moduleFromGrid(g, W, H, D, mk, (c) => (c.h < 300 ? { tipo: 'cajones', cantidad: 1 } : tall(c.h) ? { tipo: 'abierto', tubos: 1 } : { tipo: 'estantes', cantidad: clampN(c.h / 350 - 1, 0, 5) }))) });

  // 3) Más cajones: la parte de abajo de cada columna como cajonera
  push(out, { titulo: 'Con más cajones', detalle: 'La parte de abajo de cada columna con cajones: más orden.', spec: spec('Mueble con cajones', 'Boceto con cajonera abajo.', moduleFromGrid(g, W, H, D, mk, (c) => {
    if (c.bottom && c.h >= 300 && c.h <= 1100) return { tipo: 'cajones', cantidad: clampN(c.h / 220, 2, 5) };
    return asDrawn(c);
  })) });

  // 4) Clóset: corredizas o bisagra (lo contrario de lo pedido); otros: vidrio arriba
  if (closet) {
    const toSliding = !sliding;
    push(out, { titulo: toSliding ? 'Con puertas corredizas' : 'Con puertas de bisagra', detalle: toSliding ? 'Hojas corredizas por fuera: no necesita espacio para abrir.' : 'Puertas de bisagra en cada división.', spec: spec('Clóset del boceto', 'Clóset leído del boceto.', moduleFromGrid(g, W, H, D, mk, (c) => (toSliding ? (c.h < 300 ? { tipo: 'cajones', cantidad: 1 } : tall(c.h) ? { tipo: 'abierto', tubos: 1 } : { tipo: 'estantes', cantidad: clampN(c.h / 350 - 1, 0, 5) }) : asDrawn(c)), toSliding ? { corredizas: Math.max(2, Math.round(W / 1000)) } : {})) });
  } else {
    push(out, { titulo: 'Puertas de vidrio arriba', detalle: 'Las puertas de la parte de arriba en vidrio con marco.', spec: spec('Mueble con vidrio', 'Boceto con vidrio arriba.', moduleFromGrid(g, W, H, D, mk, (c) => {
      const p = asDrawn(c);
      return p.tipo === 'puertas' && c.top && !c.bottom ? { ...p, vidrio: true } : p;
    })) });
  }
  // siempre al menos 2
  if (out.length < 2) push(out, { ...out[0], titulo: common.sinTiradores ? 'Con tiradores' : 'Sin tiradores', spec: { ...structuredClone(out[0].spec), sinTiradores: !common.sinTiradores } });
  return { options: out, notice };
}
