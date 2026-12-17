// Accesorios y acabados que se dibujan pero no se cortan: mesón, lavaplatos, estufa,
// campana, LED, electrodomésticos, butacos y puertas de vidrio. Coordenadas locales del módulo (mm).
import { hingesForDoor, pistonsForDoor, SLIDE_CLEARANCE } from './geometry';
import type { CabinetModule, Part } from './types';

export interface Prim {
  name: string;
  size: [number, number, number];
  pos: [number, number, number]; // esquina mínima
  color: string;
  metal?: boolean;
  emissive?: string;
  opacity?: number;
  texture?: 'marmol' | 'madera';
  light?: boolean; // agrega una luz (LED)
  shape?: 'box' | 'cyl';
  rot?: [number, number, number]; // giro en radianes (x, y, z) alrededor del centro
  hardware?: boolean; // herraje (se resalta en rayos X)
}

export const COUNTERTOP_T = 30;

export function moduleDecor(m: CabinetModule, countertop: { color: string; pattern: 'liso' | 'marmol' | 'madera' }): Prim[] {
  const out: Prim[] = [];
  const x = m.extras ?? {};
  const W = m.width;
  const H = m.height;
  const D = m.depth;

  if (m.kind === 'electro') {
    if (x.appliance === 'lavadora') {
      out.push({ name: 'Lavadora', size: [W - 20, Math.min(H, 850), D - 40], pos: [10, 0, 20], color: '#f1f2f3' });
      out.push({ name: 'Puerta lavadora', size: [Math.min(320, W - 140), Math.min(320, W - 140), 12], pos: [(W - Math.min(320, W - 140)) / 2, 320, D - 20], color: '#5c6670', metal: true, shape: 'cyl' });
    } else {
      out.push({ name: 'Nevera', size: [W - 20, H - 10, D - 30], pos: [10, 0, 10], color: '#c3c8cc', metal: true });
      out.push({ name: 'Línea nevera', size: [W - 20, 6, 4], pos: [10, H * 0.62, D - 20], color: '#8b9196', metal: true });
      out.push({ name: 'Manija nevera', size: [20, H * 0.35, 30], pos: [W - 60, H * 0.68, D - 20], color: '#6f767c', metal: true });
      out.push({ name: 'Manija nevera', size: [20, H * 0.25, 30], pos: [W - 60, H * 0.3, D - 20], color: '#6f767c', metal: true });
    }
    return out;
  }

  if (x.countertop) {
    const over = x.overhang ?? 0;
    out.push({ name: 'Mesón', size: [W, COUNTERTOP_T, D + 20 + over], pos: [0, H, -over], color: countertop.color, texture: countertop.pattern === 'liso' ? undefined : countertop.pattern });
    if (m.corner && m.corner.length > D + 20) {
      // mesón en L: sigue por el tramo que dobla
      const lx = m.corner.side === 'right' ? W - D - 20 : 0;
      out.push({ name: 'Mesón', size: [D + 20, COUNTERTOP_T, m.corner.length - D - 20], pos: [lx, H, D + 20], color: countertop.color, texture: countertop.pattern === 'liso' ? undefined : countertop.pattern });
    }
    const top = H + COUNTERTOP_T;
    if (x.sink) {
      const sw = Math.min(760, W - 140);
      out.push({ name: 'Lavaplatos', size: [sw, 4, 420], pos: [(W - sw) / 2, top, D - 500], color: '#a9b0b5', metal: true });
      out.push({ name: 'Grifería', size: [28, 320, 28], pos: [W / 2 - 14, top, D - 560], color: '#202224', metal: true });
      out.push({ name: 'Grifería', size: [28, 28, 200], pos: [W / 2 - 14, top + 292, D - 560], color: '#202224', metal: true });
    }
    if (x.cooktop) {
      const cw = Math.min(600, W - 100);
      const cx = (W - cw) / 2;
      const cz = D - 560;
      out.push({ name: 'Estufa', size: [cw, 6, 500], pos: [cx, top, cz], color: '#17181a' });
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        out.push({ name: 'Quemador', size: [150, 3, 150], pos: [cx + 50 + i * (cw - 250), top + 6, cz + 50 + j * 250], color: '#3b3d40', shape: 'cyl' });
      }
    }
    if ((x.overhang ?? 0) >= 250) {
      // butacos para la barra
      const n = Math.max(1, Math.floor(W / 550));
      for (let i = 0; i < n; i++) {
        const sx = (W / n) * (i + 0.5) - 200;
        out.push({ name: 'Butaco', size: [400, 40, 400], pos: [sx, 650, -over - 240], color: '#3a3532' });
        out.push({ name: 'Butaco', size: [30, 650, 30], pos: [sx + 185, 0, -over - 55], color: '#1f1f1f', metal: true });
      }
    }
  }

  if (x.hood) {
    const hw = Math.min(600, W - 20);
    out.push({ name: 'Campana', size: [hw, 70, 300], pos: [(W - hw) / 2, -70, D - 330], color: '#b9bfc4', metal: true });
  }

  if (x.led) {
    out.push({ name: 'LED', size: [W - 40, 8, 16], pos: [20, -8, D - 70], color: '#fff4d6', emissive: '#ffe2a8', light: true });
    if (m.corner && m.corner.length > D + 60) {
      const lx = m.corner.side === 'right' ? W - D + 54 : D - 70;
      out.push({ name: 'LED', size: [16, 8, m.corner.length - D - 40], pos: [lx, -8, D + 20], color: '#fff4d6', emissive: '#ffe2a8' });
    }
  }
  return out;
}

/** Puerta de vidrio: marco de aluminio negro + vidrio ahumado */
export function glassDoorPrims(p: Part): Prim[] {
  const [w, h] = p.size;
  const [x, y, z] = p.pos;
  const f = 22;
  const t = 20;
  const frame = '#1c1d1f';
  return [
    { name: 'Marco', size: [w, f, t], pos: [x, y, z], color: frame, metal: true },
    { name: 'Marco', size: [w, f, t], pos: [x, y + h - f, z], color: frame, metal: true },
    { name: 'Marco', size: [f, h - 2 * f, t], pos: [x, y + f, z], color: frame, metal: true },
    { name: 'Marco', size: [f, h - 2 * f, t], pos: [x + w - f, y + f, z], color: frame, metal: true },
    { name: 'Vidrio', size: [w - 2 * f, h - 2 * f, 5], pos: [x + f, y + f, z + 8], color: '#30393f', opacity: 0.42 },
  ];
}

/** Tirador de puerta, cajón, puerta abatible o corrediza */
export function handlePrim(p: Part, upper = false): Prim {
  const [sx, sy, sz] = p.size;
  const z = p.pos[2] + sz + 8;
  const color = '#8d969c';
  // puerta hacia arriba o cajón: tirador horizontal
  if (p.role === 'frente_cajon' || p.group?.type === 'lift') {
    const len = Math.min(160, sx * 0.4);
    const y = p.group?.type === 'lift' ? p.pos[1] + 40 : p.pos[1] + sy - Math.min(56, sy / 3);
    return { name: 'Tirador', size: [len, 12, 12], pos: [p.pos[0] + sx / 2 - len / 2, y, z], color, metal: true };
  }
  const len = Math.min(p.role === 'corrediza' ? 400 : 160, sy * 0.4);
  if (p.group?.face) {
    // puerta del tramo que dobla (esquinero en L): tirador en su cara, junto a la esquina
    const hx = p.group.face === 'x-' ? p.pos[0] - 20 : p.pos[0] + sx + 8;
    const y = upper ? p.pos[1] + 40 : p.pos[1] + sy / 2 - len / 2;
    // va en la punta libre de la hoja (lejos de la esquina, donde se une con la otra)
    return { name: 'Tirador', size: [12, len, 12], pos: [hx, y, p.pos[2] + sz - 46], color, metal: true };
  }
  // corrediza: tirador en el borde contrario hacia donde corre (queda a la vista al abrir); batiente: en el lado contrario a la bisagra
  // hoja que se dobla (esquinero): el tirador va en el borde libre, lejos de la unión
  const atRight = p.role === 'corrediza' ? (p.group?.shift ?? 0) < 0 : p.group?.type === 'fold' && p.group.pivot ? p.group.pivot[0] < p.pos[0] + sx / 2 : p.group?.hinge === 'left';
  const x = atRight ? p.pos[0] + sx - 46 : p.pos[0] + 34;
  const y = upper ? p.pos[1] + 40 : p.pos[1] + sy / 2 - len / 2;
  return { name: 'Tirador', size: [12, len, 12], pos: [x, y, z], color, metal: true };
}

const STEEL = '#aab2b8';
const ZINC = '#8f979d';

/** Herrajes que se dibujan: bisagras, correderas, soportes, patas, pistones y rieles.
 *  "group" indica que el herraje se mueve con esa puerta o cajón. */
export function hardwarePrims(m: CabinetModule, parts: Part[]): { prim: Prim; group?: string }[] {
  const out: { prim: Prim; group?: string }[] = [];
  const hw = (prim: Omit<Prim, 'hardware'>, group?: string) => out.push({ prim: { ...prim, hardware: true }, group });

  for (const p of parts) {
    const [x, y, z] = p.pos;
    const [w, h, d] = p.size;
    if (p.role === 'puerta' && p.group?.type === 'fold' && p.group.pivot) {
      // bisagras esquineras: unen las dos hojas del esquinero por dentro, en la esquina
      const n = hingesForDoor(h);
      const ft = Math.min(w, d);
      const [px, , pz] = p.group.pivot;
      for (let k = 0; k < n; k++) {
        const hy = n === 1 ? y + h / 2 : y + 100 + (k * (h - 200)) / (n - 1);
        hw({ name: 'Bisagra esquinera', size: [34, 48, 34], pos: [px - 17, hy - 24, pz - ft - 36], color: STEEL, metal: true }, p.group.id);
      }
      continue;
    }
    if (p.role === 'puerta' && p.group?.type === 'door' && p.group.face) {
      // puerta del tramo que dobla: bisagras en la punta, por dentro
      const n = hingesForDoor(h);
      const inner = p.group.face === 'x-' ? x + w : x - 4;
      for (let k = 0; k < n; k++) {
        const hy = n === 1 ? y + h / 2 : y + 100 + (k * (h - 200)) / (n - 1);
        hw({ name: 'Bisagra', size: [4, 35, 35], pos: [inner, hy - 17.5, z + d - 40], color: STEEL, metal: true }, p.group.id);
      }
      continue;
    }
    if (p.role === 'puerta' && p.group?.type === 'door') {
      // bisagras de cazoleta: taza en la puerta + brazo hacia el lateral
      const n = hingesForDoor(h);
      const left = p.group.hinge === 'left';
      const cx = left ? x + 22 : x + w - 22;
      for (let k = 0; k < n; k++) {
        const hy = n === 1 ? y + h / 2 : y + 100 + (k * (h - 200)) / (n - 1);
        hw({ name: 'Bisagra', size: [35, 35, 4], pos: [cx - 17.5, hy - 17.5, z - 4], color: STEEL, metal: true, shape: 'cyl' }, p.group.id);
        hw({ name: 'Brazo de bisagra', size: [44, 16, 12], pos: [left ? x - 8 : x + w - 36, hy - 8, z - 16], color: STEEL, metal: true }, p.group.id);
      }
    }
    if (p.role === 'puerta' && p.group?.type === 'lift') {
      // pistón (gato hidráulico) inclinado desde el lateral hasta la puerta
      const n = pistonsForDoor(w);
      for (let k = 0; k < n; k++) {
        const px = n === 1 ? x + 30 : k === 0 ? x + 30 : x + w - 50;
        hw({ name: 'Gato hidráulico', size: [18, Math.min(260, h * 0.8), 18], pos: [px, y + h * 0.2, z - 120], color: '#3d4247', metal: true, shape: 'cyl', rot: [-0.6, 0, 0] });
      }
    }
    if (p.role === 'cajon_lado' && p.group) {
      // corredera: parte móvil pegada al cajón y parte fija en el mueble
      const outside = p.pos[0] < (parts.find((q) => q.group?.id === p.group!.id && q.role === 'cajon_lado' && q.name === p.name && q !== p)?.pos[0] ?? Infinity);
      const rx = outside ? x - SLIDE_CLEARANCE + 1 : x + w + 1;
      hw({ name: 'Corredera', size: [SLIDE_CLEARANCE - 2, 35, d - 10], pos: [rx, y + 12, z + 5], color: ZINC, metal: true }, p.group.id);
      hw({ name: 'Corredera (fija)', size: [SLIDE_CLEARANCE - 2, 40, d - 10], pos: [rx, y + 10, z + 5], color: '#6f777d', metal: true });
    }
    if (p.role === 'estante') {
      // 4 soportes de estante
      for (const sx of [x + 2, x + w - 8]) for (const sz of [z + 40, z + d - 50]) {
        hw({ name: 'Soporte de estante', size: [6, 10, 10], pos: [sx, y - 10, sz], color: STEEL, metal: true });
      }
    }
    if (p.role === 'corrediza' && p.group) {
      hw({ name: 'Rueda corrediza', size: [40, 30, 12], pos: [x + 60, y - 18, z + 3], color: '#2f3337', metal: true }, p.group.id);
      hw({ name: 'Rueda corrediza', size: [40, 30, 12], pos: [x + w - 100, y - 18, z + 3], color: '#2f3337', metal: true }, p.group.id);
    }
  }

  // rieles de puertas corredizas (arriba y abajo)
  if ((m.sliding ?? 0) > 0) {
    const t = 18;
    if (m.slidingMount === 'interna') {
      // por dentro: bajo el techo y sobre el piso, entre los laterales
      hw({ name: 'Riel superior', size: [m.width - 2 * t, 20, 2 * t + 18], pos: [t, m.height - t - 20, m.depth - 2 * t - 15], color: ZINC, metal: true });
      hw({ name: 'Riel inferior', size: [m.width - 2 * t, 8, 2 * t + 18], pos: [t, m.plinth + t, m.depth - 2 * t - 15], color: ZINC, metal: true });
    } else {
      hw({ name: 'Riel superior', size: [m.width, 20, 2 * t + 20], pos: [0, m.height - 20, m.depth], color: ZINC, metal: true });
      hw({ name: 'Riel inferior', size: [m.width, 12, 2 * t + 20], pos: [0, m.plinth, m.depth], color: ZINC, metal: true });
    }
  }

  // base del mueble: patas niveladoras (detrás del zócalo) o losa de cemento
  if (m.plinth > 0 && (m.kind === 'bajo' || m.kind === 'torre' || m.kind === 'closet')) {
    const P = m.plinth;
    const legAt = (lx: number, lz: number) => {
      // pata niveladora: platina arriba, cuerpo, tornillo y pie redondo
      hw({ name: 'Pata niveladora', size: [56, 5, 56], pos: [lx - 8, P - 5, lz - 8], color: '#2b2b2b' });
      hw({ name: 'Pata niveladora', size: [34, Math.max(10, P * 0.55), 34], pos: [lx + 3, P - 5 - Math.max(10, P * 0.55), lz + 3], color: '#2b2b2b', shape: 'cyl' });
      hw({ name: 'Pata niveladora', size: [12, Math.max(4, P * 0.45 - 10), 12], pos: [lx + 14, 8, lz + 14], color: ZINC, metal: true, shape: 'cyl' });
      hw({ name: 'Pata niveladora', size: [48, 8, 48], pos: [lx - 4, 0, lz - 4], color: '#2b2b2b', shape: 'cyl' });
    };
    const zf = m.depth - 50; // la losa queda retirada como el zócalo
    if ((m.support ?? 'patas') === 'losa') {
      // losa de cemento: la hace el maestro de obra; se dibuja para ver cómo queda (no entra en el despiece)
      out.push({ prim: { name: 'Losa de cemento', size: [m.width, P, zf], pos: [0, 0, 0], color: '#b8b4ac' } });
      if (m.corner && m.corner.length > m.depth) {
        const x0 = m.corner.side === 'right' ? m.width - m.depth : 0;
        out.push({ prim: { name: 'Losa de cemento', size: [m.depth - 50, P, m.corner.length - zf], pos: [m.corner.side === 'right' ? x0 + 50 : x0, 0, zf], color: '#b8b4ac' } });
      }
    } else {
      const xs = m.width > 1000 ? [60, m.width / 2 - 20, m.width - 100] : [60, m.width - 100];
      for (const lx of xs) for (const lz of [60, m.depth - 130]) legAt(lx, lz);
      if (m.corner && m.corner.length > m.depth + 200) {
        const x0 = m.corner.side === 'right' ? m.width - m.depth : 0;
        for (const lx of [x0 + 100, x0 + m.depth - 100]) legAt(lx, m.corner.length - 100);
      }
    }
  }
  return out;
}
