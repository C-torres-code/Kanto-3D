import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DESIGNS, generateCloset, generateKitchen, moduleDecor, findCountertop, assemblySteps, type CabinetModule, normalizePrices, moduleLayout, hardwarePrims, partBoxes, seeThroughRects, subtractRects, moduleObstacles, SAME_BOARD_BACK, designOptions, sketchOptions, analyzeSketch, analyzeKitchenSketch, buildFromSpec, handlePrim, innerDrawerSpacer, col, sec, moduleFootprint, UP_Y,
  buildModule, computeProject, DEFAULT_BACKS, DEFAULT_BOARDS, DEFAULT_PRICES, DEFAULT_SETTINGS, distribute,
  moduleFromTemplate, newProject, optimize, TEMPLATES, compareMachines, planCuts, machineParams, type Catalog, type SheetLayout,
} from '../src/engine/index';

const catalog: Catalog = { boards: DEFAULT_BOARDS, backs: DEFAULT_BACKS, prices: DEFAULT_PRICES, settings: DEFAULT_SETTINGS };
const board = DEFAULT_BOARDS[0];
const back = DEFAULT_BACKS[0];
const tpl = (id: string) => moduleFromTemplate(TEMPLATES.find((t) => t.id === id)!, board.id, back.id);

test('distribute reparte auto y fijos', () => {
  assert.deepEqual(distribute([200, 'auto', 'auto'], 600), [200, 200, 200]);
  assert.deepEqual(distribute([100, 100], 300), [100, 200]);
});

test('bajo 2 puertas: piezas y medidas correctas', () => {
  const m = tpl('bajo-2p');
  const { parts, hardware, warnings } = buildModule(m, board, back, DEFAULT_SETTINGS);
  const lat = parts.filter((p) => p.role === 'lateral');
  assert.equal(lat.length, 2);
  assert.equal(lat[0].cut!.length, 870 - 100 - 36); // entre piso y travesaños (igual que los divisores)
  assert.equal(lat[0].cut!.width, 560 - 3); // fondo menos el fondo de 3 mm
  const piso = parts.find((p) => p.role === 'piso')!;
  assert.equal(piso.cut!.length, 800); // de lado a lado, por fuera de los laterales
  assert.ok(piso.cut!.edges.l1 && piso.cut!.edges.a1 && piso.cut!.edges.a2, 'canto al frente y en las puntas');
  assert.equal(lat[0].pos[1], 100 + 18, 'el lateral se apoya sobre el piso');
  assert.equal(parts.filter((p) => p.role === 'travesano').length, 2);
  const doors = parts.filter((p) => p.role === 'puerta');
  assert.equal(doors.length, 2);
  // dos puertas + luces = ancho total
  const total = doors.reduce((s, d) => s + d.size[0], 0) + 2 * DEFAULT_SETTINGS.doorGap;
  assert.ok(Math.abs(total - 800) < 0.01, `ancho frentes ${total}`);
  assert.equal(hardware.hinges, 4);
  assert.equal(hardware.handles, 2);
  assert.equal(parts.filter((p) => p.role === 'estante').length, 1);
  assert.ok(!warnings.some((w) => w.level === 'error'));
});

test('cajonero: cajas de cajón y correderas', () => {
  const m = tpl('bajo-cajonera');
  const { parts, hardware } = buildModule(m, board, back, DEFAULT_SETTINGS);
  assert.equal(parts.filter((p) => p.role === 'frente_cajon').length, 3);
  assert.equal(parts.filter((p) => p.role === 'cajon_lado').length, 6);
  assert.equal(hardware.slidePairs, 3);
  assert.equal(hardware.slideLengths['500'], 3); // fondo 557 -> corredera de 500
  const side = parts.find((p) => p.role === 'cajon_lado')!;
  assert.equal(side.cut!.length, 500);
  const inner = parts.find((p) => p.role === 'cajon_frente_int')!;
  assert.equal(inner.cut!.length, 500 - 36 - 26 - 36);
  // frentes de cajón apilados: suma + luces = alto del mueble
  const fronts = parts.filter((p) => p.role === 'frente_cajon');
  const sumH = fronts.reduce((s, f) => s + f.size[1], 0) + 3 * DEFAULT_SETTINGS.doorGap;
  assert.ok(Math.abs(sumH - (870 - 100)) < 0.01, `alto frentes ${sumH}`);
});

test('ningún frente se sale del mueble y no se cruzan', () => {
  for (const t of TEMPLATES) {
    const m = moduleFromTemplate(t, board.id, back.id);
    const { parts, warnings } = buildModule(m, board, back, DEFAULT_SETTINGS);
    assert.ok(!warnings.some((w) => w.level === 'error'), `${t.id}: ${JSON.stringify(warnings)}`);
    const fronts = parts.filter((p) => p.role === 'puerta' || p.role === 'frente_cajon');
    for (const f of fronts) {
      assert.ok(f.pos[0] >= 0 && f.pos[0] + f.size[0] <= m.width + 0.01, `${t.id} frente fuera en X`);
      assert.ok(f.pos[1] >= m.plinth - 0.01 && f.pos[1] + f.size[1] <= m.height + 0.01, `${t.id} frente fuera en Y`);
    }
    for (let a = 0; a < fronts.length; a++) for (let b = a + 1; b < fronts.length; b++) {
      const A = fronts[a], B = fronts[b];
      const ox = Math.min(A.pos[0] + A.size[0], B.pos[0] + B.size[0]) - Math.max(A.pos[0], B.pos[0]);
      const oy = Math.min(A.pos[1] + A.size[1], B.pos[1] + B.size[1]) - Math.max(A.pos[1], B.pos[1]);
      assert.ok(!(ox > 0.01 && oy > 0.01), `${t.id}: frentes se cruzan`);
    }
  }
});

test('optimizador: respeta hoja, no se solapan, respeta veta', () => {
  const plan = optimize(
    [
      { key: 'a', name: 'A', length: 800, width: 560, qty: 6 },
      { key: 'b', name: 'B', length: 2000, width: 400, qty: 3 },
      { key: 'c', name: 'C', length: 300, width: 1200, qty: 4 },
    ],
    { sheetLength: 2440, sheetWidth: 1830, kerf: 4, trim: 10, grain: true },
  );
  assert.equal(plan.unplaced.length, 0);
  for (const s of plan.sheets) {
    for (const p of s.placements) {
      assert.ok(!p.rotated, 'con veta no debe girar');
      assert.ok(p.x >= 10 && p.y >= 10 && p.x + p.w <= 2430 + 0.01 && p.y + p.h <= 1820 + 0.01, 'dentro de la hoja');
    }
    for (let i = 0; i < s.placements.length; i++) for (let j = i + 1; j < s.placements.length; j++) {
      const a = s.placements[i], b = s.placements[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      assert.ok(ox < 4 || oy < 4 || ox <= 0 || oy <= 0, 'piezas solapadas');
      // con disco de 4mm la separación mínima debe ser 4
      assert.ok(!(ox > -4 + 0.01 && oy > -4 + 0.01 && ox > 0 && oy > 0));
    }
  }
  const area = 6 * 800 * 560 + 3 * 2000 * 400 + 4 * 300 * 1200;
  assert.ok(plan.sheets.length <= Math.ceil(area / (2420 * 1810)) + 1, `hojas: ${plan.sheets.length}`);
});

test('optimizador: pieza más grande que la hoja queda sin ubicar', () => {
  const plan = optimize([{ key: 'x', name: 'X', length: 3000, width: 500, qty: 1 }], { sheetLength: 2440, sheetWidth: 1830, kerf: 4, trim: 10, grain: true });
  assert.equal(plan.unplaced.length, 1);
});

test('proyecto completo: cocina con presupuesto en 3 gamas', () => {
  const p = newProject('Cocina');
  p.modules = ['bajo-2p', 'bajo-cajonera', 'bajo-lavaplatos', 'torre-horno', 'alacena-2p', 'alacena-2p'].map((id) => tpl(id));
  const r = computeProject(p, catalog);
  assert.ok(r.pieceCount > 40);
  assert.ok(r.plans.length >= 2);
  assert.ok(r.edgeMeters > 10);
  assert.ok(r.budgets.basico.total < r.budgets.estandar.total);
  assert.ok(r.budgets.estandar.total < r.budgets.premium.total);
  assert.equal(r.budgets.estandar.deposit, Math.ceil(r.budgets.estandar.total * 0.5 / 1000) * 1000);
  for (const plan of r.plans) assert.equal(plan.unplaced.length, 0);
  const totalPlaced = r.plans.reduce((s, pl) => s + pl.sheets.reduce((a, sh) => a + sh.placements.length, 0), 0);
  assert.equal(totalPlaced, r.pieceCount);
  console.log('Cocina:', r.pieceCount, 'piezas,', r.plans.map((pl) => `${pl.materialName}: ${pl.sheets.length} hojas (${Math.round(pl.utilization * 100)}%)`).join(' | '), '| canto', r.edgeMeters, 'm | total estándar', r.budgets.estandar.total);
});

test('mergeProjects: gana el más reciente y conserva la aprobación del cliente', async () => {
  const { mergeProjects } = await import('../src/lib/cloud-merge');
  const a = { ...newProject('A'), id: 'a', updatedAt: '2026-01-02T00:00:00.000Z', status: 'enviado' as const };
  const remoteA = { ...a, name: 'A nube', updatedAt: '2026-01-01T00:00:00.000Z', status: 'aprobado' as const, clientResponse: { action: 'aprobar' as const, name: 'Ana', comment: '', tier: 'estandar' as const, frontBoardId: null, total: 1 } };
  const b = { ...newProject('B'), id: 'b', updatedAt: '2026-01-01T00:00:00.000Z' };
  const c = { ...newProject('C'), id: 'c', updatedAt: '2026-01-05T00:00:00.000Z' };
  const { merged, toPush } = mergeProjects([a, b], [remoteA, c]);
  assert.equal(merged.length, 3);
  const ma = merged.find((p) => p.id === 'a')!;
  assert.equal(ma.name, 'A'); // local más nuevo
  assert.equal(ma.status, 'aprobado'); // no pierde la aprobación
  assert.equal(ma.clientResponse?.name, 'Ana');
  assert.deepEqual(toPush.map((p) => p.id).sort(), ['a', 'b']);
  assert.equal(merged[0].id, 'c');
});

test('snapshot del cliente no lleva precios de costo', async () => {
  const { buildSnapshot } = await import('../src/lib/share-snapshot');
  const p = newProject('Cocina');
  p.modules = [tpl('bajo-2p'), tpl('alacena-2p')];
  const snap = buildSnapshot(p, catalog, { name: 'Taller', phone: '3001234567' }, ['tm-nogal', 'dp-wengue']);
  assert.equal(snap.options.length, 3);
  assert.ok(snap.boards.every((b) => b.price === 0));
  assert.ok(snap.backs.every((b) => b.price === 0));
  const json = JSON.stringify(snap);
  assert.ok(!json.includes('laborPercent') && !json.includes('hardware') && !json.includes('edgePerMeter'));
  assert.ok(snap.options[1].totals.estandar > 0);
  assert.equal(snap.options[0].totals.estandar, computeProject(p, catalog).budgets.estandar.total);
});


// cajas que ocupa un módulo en el mundo (aplicando el giro); el esquinero en L ocupa dos
function worldBoxes(m: CabinetModule) {
  const r = (m.position.rotY * Math.PI) / 180;
  return moduleFootprint(m).map(([a, b, c, d]) => {
    const pts: [number, number][] = [[a, b], [c, b], [a, d], [c, d]].map(([x, z]) => [
      m.position.x + x * Math.cos(r) + z * Math.sin(r),
      m.position.z - x * Math.sin(r) + z * Math.cos(r),
    ]);
    const xs = pts.map((p) => p[0]);
    const zs = pts.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), y0: m.position.y, y1: m.position.y + m.height };
  });
}
type Box = ReturnType<typeof worldBoxes>[number];
function overlaps(a: Box, b: Box) {
  const e = 0.5;
  return a.x0 < b.x1 - e && b.x0 < a.x1 - e && a.z0 < b.z1 - e && b.z0 < a.z1 - e && a.y0 < b.y1 - e && b.y0 < a.y1 - e;
}
const hitsAny = (a: Box, bs: Box[]) => bs.some((b) => overlaps(a, b));
const kitchenBase = { height: 2400, fridge: 700, tower: true, uppers: 'normal' as const, uppersToCeiling: false, handle: 'barra' as const, led: true, boardId: 'tm-blanco-rh', backId: 'fondo-blanco-3' };

test('generador de cocinas: llena la pared, sin choques y dentro del espacio', () => {
  const cases = [
    { shape: 'lineal' as const, wallA: 3600 },
    { shape: 'lineal' as const, wallA: 2400, tower: false, fridge: 600 },
    { shape: 'L' as const, wallA: 4000, wallB: 3000 },
    { shape: 'U' as const, wallA: 3600, wallB: 2800, wallC: 2800 },
    { shape: 'L' as const, wallA: 4000, wallB: 3000, corner: 'ciego' as const },
    { shape: 'U' as const, wallA: 3600, wallB: 2800, wallC: 2800, corner: 'ciego' as const },
    { shape: 'paralela' as const, wallA: 3200, wallC: 3200, roomDepth: 2400 },
    { shape: 'isla' as const, wallA: 4800, roomDepth: 3600, islandLength: 2200 },
  ];
  for (const c of cases) {
    const r = generateKitchen({ ...kitchenBase, ...c });
    assert.ok(r.modules.length > 3, `${c.shape} genera módulos`);
    const boxes = r.modules.map(worldBoxes);
    const B = c.wallB ?? 0;
    for (const b of boxes.flat()) {
      assert.ok(b.x0 >= -0.5 && b.x1 <= c.wallA + 0.5, `${c.shape}: dentro en X (${b.x0}..${b.x1})`);
      assert.ok(b.z0 >= -0.5, `${c.shape}: no atraviesa la pared A`);
      if (c.shape === 'L' || c.shape === 'U') assert.ok(b.z1 <= Math.max(B, c.wallC ?? 0) + 0.5, `${c.shape}: dentro en Z`);
      assert.ok(b.y1 <= 2400 + 0.5, `${c.shape}: bajo el techo`);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      assert.ok(!boxes[i].some((b) => hitsAny(b, boxes[j])), `${c.shape}: choque entre ${r.modules[i].name} y ${r.modules[j].name}`);
    }
    // la pared A queda llena en la parte baja
    const baseA = r.modules.filter((m) => (m.wall === 'A') && m.position.y === 0);
    const sum = baseA.reduce((s, m) => s + m.width, 0);
    assert.equal(sum, c.wallA, `${c.shape}: pared A llena (${sum})`);
    assert.ok(r.modules.some((m) => m.extras?.sink), `${c.shape}: tiene lavaplatos`);
    assert.ok(r.modules.some((m) => m.extras?.cooktop), `${c.shape}: tiene estufa`);
    assert.equal(r.warnings.length, 0, `${c.shape}: ${r.warnings.join(' | ')}`);
  }
});

test('generador avisa cuando la pared no alcanza', () => {
  const r = generateKitchen({ ...kitchenBase, shape: 'lineal', wallA: 1500 });
  assert.ok(r.warnings.length > 0);
});

test('generador de clósets reparte el ancho', () => {
  const r = generateCloset({ length: 2500, height: 2400, depth: 580, doors: 'batientes', drawers: true, handle: 'barra', boardId: 'tm-blanco', backId: 'fondo-blanco-3' });
  assert.equal(r.modules.reduce((s, m) => s + m.width, 0), 2500);
  const res = computeProject({ ...newProject('c'), modules: r.modules }, catalog);
  assert.ok(res.hardware.rails > 0);
  assert.ok(!res.warnings.some((w) => w.level === 'error'), JSON.stringify(res.warnings));
});

test('todos los diseños del catálogo se calculan sin errores', () => {
  for (const d of DESIGNS) {
    const r = d.build('fondo-blanco-3');
    const p = { ...newProject(d.name), modules: r.modules, room: r.room };
    const res = computeProject(p, catalog);
    assert.ok(!res.warnings.some((w) => w.level === 'error'), `${d.id}: ${JSON.stringify(res.warnings.filter((w) => w.level === 'error'))}`);
    for (const plan of res.plans) assert.equal(plan.unplaced.length, 0, d.id);
    for (const m of r.modules) assert.ok(DEFAULT_BOARDS.some((b) => b.id === m.boardId), `${d.id}: color ${m.boardId}`);
    for (const m of r.modules) moduleDecor(m, findCountertop(r.countertop));
    for (const m of r.modules) assemblySteps(m, res.partsByModule[m.id]);
    assert.ok(res.budgets.estandar.total > 0);
  }
  console.log('Diseños:', DESIGNS.length);
});

test('puertas de vidrio no se cortan de la hoja y se cobran por m²', () => {
  const m = tpl('alacena-vidrio');
  const { parts, hardware } = buildModule(m, board, back, DEFAULT_SETTINGS);
  const doors = parts.filter((p) => p.role === 'puerta');
  assert.ok(doors.every((d) => d.glass && d.cut === null));
  assert.ok(hardware.glassArea > 0.4);
  const p = { ...newProject('v'), modules: [m] };
  const r = computeProject(p, catalog);
  assert.ok(r.budgets.estandar.lines.some((l) => l.label.includes('vidrio')));
});

test('sin tirador no cuenta tiradores', () => {
  const m = { ...tpl('bajo-2p'), handle: 'sin' as const };
  assert.equal(buildModule(m, board, back, DEFAULT_SETTINGS).hardware.handles, 0);
});

test('cocinas generadas sin avisos de estantes combados', () => {
  for (const d of DESIGNS.filter((x) => x.category === 'Cocinas')) {
    const r = d.build('fondo-blanco-3');
    const res = computeProject({ ...newProject(d.name), modules: r.modules }, catalog);
    const sag = res.warnings.filter((w) => w.message.includes('combarse'));
    assert.equal(sag.length, 0, `${d.id}: ${sag.map((w) => w.moduleName).join(', ')}`);
  }
});

test('un proyecto borrado no vuelve desde la nube', async () => {
  const { mergeProjects } = await import('../src/lib/cloud-merge');
  const x = { ...newProject('X'), id: 'x' };
  const y = { ...newProject('Y'), id: 'y' };
  const { merged, toDelete } = mergeProjects([y], [x, y], ['x']);
  assert.deepEqual(merged.map((p) => p.id), ['y']);
  assert.deepEqual(toDelete, ['x']);
});

test('modo básico entiende descripciones comunes', async () => {
  const { parseDescription, buildFromSpec } = await import('../src/engine/ai-spec');
  const k = parseDescription('Cocina en L de 3,20 x 2,40 con nevera de 70 cm, alacenas con vidrio, frentes verde oliva y mesón de mármol, sin tiradores', DEFAULT_BOARDS);
  assert.equal(k.tipo, 'cocina');
  assert.equal(k.cocina!.forma, 'L');
  assert.equal(k.cocina!.paredA, 3200);
  assert.equal(k.cocina!.paredB, 2400);
  assert.equal(k.cocina!.nevera, 700);
  assert.equal(k.cocina!.alacenas, 'vidrio');
  assert.equal(k.colores!.frentes, 'tn-verde-oliva');
  assert.equal(k.meson, 'marmol-claro');
  assert.equal(k.sinTiradores, true);
  const bk = buildFromSpec(k, DEFAULT_BOARDS, DEFAULT_BACKS);
  assert.ok(bk.modules.length > 8);
  assert.ok(bk.modules.every((m) => m.handle === 'sin'));

  const c = parseDescription('closet de 240 cm de largo, alto 2.40, vestier sin puertas en nogal', DEFAULT_BOARDS);
  assert.equal(c.tipo, 'closet');
  assert.equal(c.closet!.largo, 2400);
  assert.equal(c.closet!.puertas, 'abierto');
  assert.equal(c.colores!.frentes, 'tm-nogal');
  assert.equal(buildFromSpec(c, DEFAULT_BOARDS, DEFAULT_BACKS).modules.reduce((s, m) => s + m.width, 0), 2400);

  const tv = parseDescription('centro de tv de 1.80 con bibliotecas a los lados', DEFAULT_BOARDS);
  assert.equal(tv.tipo, 'muebles');
  assert.deepEqual(tv.muebles!.map((m) => m.plantilla), ['biblioteca', 'centro-tv', 'biblioteca']);
  assert.equal(tv.muebles![1].ancho, 1800);

  const u = parseDescription('cocina en U 3.6 por 2.8 por 2.8 techo de 2.6 sin horno', DEFAULT_BOARDS);
  assert.equal(u.cocina!.forma, 'U');
  assert.equal(u.cocina!.paredC, 2800);
  assert.equal(u.cocina!.alturaTecho, 2600);
  assert.equal(u.cocina!.torreHorno, false);
});

test('la ficha de la IA se valida: medidas locas se limitan', async () => {
  const { buildFromSpec } = await import('../src/engine/ai-spec');
  const r = buildFromSpec({ tipo: 'cocina', nombre: 'x', resumen: '', supuestos: [], cocina: { forma: 'lineal', paredA: 999999, alturaTecho: 10 }, colores: { frentes: 'no-existe' } }, DEFAULT_BOARDS, DEFAULT_BACKS);
  const maxX = Math.max(...r.modules.map((m) => m.position.x + m.width));
  assert.ok(maxX <= 12000);
  assert.ok(r.modules.every((m) => m.frontBoardId === undefined || DEFAULT_BOARDS.some((b) => b.id === m.frontBoardId)));
});

test('modo básico aplica cambios sobre el diseño anterior', async () => {
  const { parseDescription, refineSpec } = await import('../src/engine/ai-spec');
  const a = parseDescription('cocina en L de 3.2 por 2.4 con frentes verde oliva', DEFAULT_BOARDS);
  const b = refineSpec(a, 'agrégale una isla', DEFAULT_BOARDS);
  assert.equal(b.cocina!.forma, 'isla');
  const c = refineSpec(b, 'hazla en nogal oscuro y sin alacenas', DEFAULT_BOARDS);
  assert.equal(c.colores!.frentes, 'tn-nogal-oscuro');
  assert.equal(c.cocina!.alacenas, 'ninguno');
  const d = refineSpec(c, 'alacenas en blanco', DEFAULT_BOARDS);
  assert.equal(d.colores!.alacenas, 'tm-blanco');
  assert.equal(d.colores!.frentes, 'tn-nogal-oscuro');
  const e = refineSpec(d, 'la isla de 2.2 m', DEFAULT_BOARDS);
  assert.equal(e.cocina!.largoIsla, 2200);
  assert.equal(a.cocina!.forma, 'L'); // no modifica la ficha original
});

// caja de una pieza en el mundo
function partWorld(m: CabinetModule, p: { pos: [number, number, number]; size: [number, number, number] }) {
  const r = (m.position.rotY * Math.PI) / 180;
  const xs: number[] = [], zs: number[] = [];
  for (const x of [p.pos[0], p.pos[0] + p.size[0]]) for (const z of [p.pos[2], p.pos[2] + p.size[2]]) {
    xs.push(m.position.x + x * Math.cos(r) + z * Math.sin(r));
    zs.push(m.position.z - x * Math.sin(r) + z * Math.cos(r));
  }
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), y0: m.position.y + p.pos[1], y1: m.position.y + p.pos[1] + p.size[1] };
}

test('esquinas en L y U: ningún frente choca con otro mueble ni queda tapado', () => {
  const cases = [
    { shape: 'L' as const, wallA: 4000, wallB: 3000 },
    { shape: 'U' as const, wallA: 3800, wallB: 2800, wallC: 2800 },
    { shape: 'L' as const, wallA: 4000, wallB: 3000, corner: 'ciego' as const },
    { shape: 'U' as const, wallA: 3800, wallB: 2800, wallC: 2800, corner: 'ciego' as const },
  ];
  for (const c of cases) {
    const r = generateKitchen({ ...kitchenBase, ...c });
    assert.equal(r.warnings.length, 0, r.warnings.join(' | '));
    const res = computeProject({ ...newProject('k'), modules: r.modules }, catalog);
    const bodies = r.modules.map((m) => ({ m, b: worldBoxes(m) }));
    for (const m of r.modules) {
      for (const p of res.partsByModule[m.id]) {
        if (!['puerta', 'frente_cajon', 'tapa_ciega', 'relleno'].includes(p.role)) continue;
        const f = partWorld(m, p);
        for (const o of bodies) {
          if (o.m.id === m.id) continue;
          assert.ok(!hitsAny(f, o.b), `${c.shape}: ${p.name} de ${m.name} choca con ${o.m.name}`);
        }
        // puertas: el espacio frente a ellas (5 cm) debe estar libre de otros muebles para abrir
        if (p.role === 'puerta') {
          const r2 = (m.position.rotY * Math.PI) / 180;
          const [lx, lz] = p.group?.face === 'x-' ? [-1, 0] : p.group?.face === 'x+' ? [1, 0] : [0, 1];
          const nx = lx * Math.cos(r2) + lz * Math.sin(r2), nz = -lx * Math.sin(r2) + lz * Math.cos(r2); // dirección hacia el frente
          const sweep = { ...f, x0: f.x0 + Math.min(0, nx * 50), x1: f.x1 + Math.max(0, nx * 50), z0: f.z0 + Math.min(0, nz * 50), z1: f.z1 + Math.max(0, nz * 50) };
          for (const o of bodies) if (o.m.id !== m.id) assert.ok(!hitsAny(sweep, o.b), `${c.shape}: la ${p.name} de ${m.name} no puede abrir por ${o.m.name}`);
        }
      }
    }
    if (c.corner === 'ciego') {
      assert.ok(r.modules.some((m) => m.name === 'Bajo esquinero'));
      assert.ok(r.modules.some((m) => (m.extras?.fillerLeft ?? 0) > 0));
    } else {
      assert.ok(r.modules.some((m) => m.name === 'Esquinero en L' && m.corner));
      assert.ok(!r.modules.some((m) => (m.extras?.fillerLeft ?? 0) > 0 || (m.extras?.fillerRight ?? 0) > 0), 'sin rellenos con esquinero en L');
    }
  }
});

test('esquinero en L: una sola pieza que llena la esquina, sin espacios', () => {
  const r = generateKitchen({ ...kitchenBase, shape: 'L', wallA: 3600, wallB: 2800 });
  for (const level of [0, UP_Y]) {
    const corner = r.modules.find((m) => m.corner && m.position.y === level)!;
    assert.ok(corner, `hay esquinero en L a ${level}`);
    const cb = worldBoxes(corner);
    // ocupa la esquina: llega a la pared A (z=0) y a la pared B (x=3600)
    assert.ok(cb.some((b) => b.z0 <= 0.5 && b.x1 >= 3600 - 0.5));
    // el tramo que dobla llega hasta donde empieza el primer mueble de la pared B
    const legEnd = Math.max(...cb.map((b) => b.z1));
    const firstB = Math.min(...r.modules.filter((m) => m.wall === 'B' && Math.abs(m.position.y - level) < 400 && !m.extras?.hood).map((m) => Math.min(...worldBoxes(m).map((b) => b.z0))));
    assert.ok(Math.abs(legEnd - firstB) < 0.5, `sin espacio: tramo hasta ${legEnd}, pared B desde ${firstB}`);
    const { parts, warnings } = buildModule(corner, board, back, DEFAULT_SETTINGS);
    assert.equal(warnings.filter((w) => w.level === 'error').length, 0);
    const doors = parts.filter((p) => p.role === 'puerta');
    assert.equal(doors.length, 2, 'una puerta en cada cara');
    assert.ok(doors.some((d) => d.group?.face), 'una puerta mira hacia la otra pared');
    // las dos puertas no se cruzan
    assert.ok(!overlaps(partWorld(corner, doors[0]), partWorld(corner, doors[1])));
  }
  const res = computeProject({ ...newProject('k'), modules: r.modules }, catalog);
  // el mesón cuenta también el tramo que dobla
  const ct = r.modules.filter((m) => m.extras?.countertop).reduce((s, m) => s + m.width + (m.corner ? m.corner.length - m.depth : 0), 0) / 1000;
  assert.ok(Math.abs(res.finishes.countertopMeters - Math.round(ct * 100) / 100) < 0.011);
});

test('frentes bajo mesón empiezan 50 mm más abajo', () => {
  const m = tpl('bajo-lavaplatos');
  const { parts } = buildModule(m, board, back, DEFAULT_SETTINGS);
  const top = Math.max(...parts.filter((p) => p.role === 'puerta').map((p) => p.pos[1] + p.size[1]));
  assert.ok(Math.abs(top - (m.height - board.thickness - 50 - DEFAULT_SETTINGS.doorGap / 2)) < 0.01, `tope ${top}`); // 50 mm bajo el borde de arriba del travesaño
  const sinMeson = tpl('bajo-2p');
  const top2 = Math.max(...buildModule(sinMeson, board, back, DEFAULT_SETTINGS).parts.filter((p) => p.role === 'puerta').map((p) => p.pos[1] + p.size[1]));
  assert.ok(Math.abs(top2 - (sinMeson.height - DEFAULT_SETTINGS.doorGap / 2)) < 0.01);
});

test('puertas corredizas, abatibles hacia arriba y cajones internos', () => {
  const closet = { ...tpl('closet-colgadero'), width: 1800, sliding: 2 };
  const a = buildModule(closet, board, back, DEFAULT_SETTINGS);
  assert.equal(a.parts.filter((p) => p.role === 'corrediza').length, 2);
  assert.equal(a.parts.filter((p) => p.role === 'puerta').length, 0);
  assert.equal(a.hardware.slidingDoors, 2);
  assert.equal(a.hardware.hinges, 0);
  const pw = a.parts.find((p) => p.role === 'corrediza')!.size[0];
  assert.ok(Math.abs(pw * 2 - 30 - 1800) < 0.01);

  const up = tpl('alacena-2p');
  up.columns[0].sections[0].opening = 'arriba';
  up.columns[0].sections[0].count = 1;
  const b = buildModule(up, board, back, DEFAULT_SETTINGS);
  assert.equal(b.hardware.hinges, 0);
  assert.equal(b.hardware.gasPistons, 2);
  assert.equal(b.parts.find((p) => p.role === 'puerta')!.group!.type, 'lift');

  const cl = tpl('closet-colgadero');
  cl.columns[0].sections[0].innerDrawers = 2;
  const c = buildModule(cl, board, back, DEFAULT_SETTINGS);
  assert.equal(c.hardware.slidePairs, 2);
  assert.equal(c.parts.filter((p) => p.name === 'Frente de cajón interno').length, 2);

  const pot = tpl('bajo-estufa');
  pot.columns[0].sections[0].inner = true;
  const d = buildModule(pot, board, back, DEFAULT_SETTINGS);
  assert.equal(d.hardware.slidePairs, 4); // 2 cajones + 2 cajones internos
  assert.ok(d.parts.some((p) => p.name === 'Frente de cajón interno (dentro del cajón)'));
});

test('cajón dentro del cajón: el frente de afuera tapa los dos y el interno llega hasta arriba', () => {
  const m: CabinetModule = { ...tpl('bajo-2p'), width: 800, columns: [col([sec('cajones', 1, 'auto', { inner: true })])] };
  const { parts, hardware, warnings } = buildModule(m, board, back, DEFAULT_SETTINGS);
  assert.ok(!warnings.some((w) => w.level === 'error'));
  assert.equal(hardware.slidePairs, 2);
  const outer = parts.find((p) => p.name === 'Frente de cajón')!;
  const inner = parts.find((p) => p.name === 'Frente de cajón interno (dentro del cajón)')!;
  // el frente de afuera tapa al interno (por delante, más alto y más ancho)
  assert.ok(inner.pos[2] + inner.size[2] <= outer.pos[2]);
  assert.ok(inner.pos[1] >= outer.pos[1] && inner.pos[1] + inner.size[1] <= outer.pos[1] + outer.size[1] + 60);
  assert.ok(inner.size[0] <= outer.size[0]);
  // de todo el ancho del hueco y hasta el tope de arriba (travesaño o techo)
  const lat = parts.filter((p) => p.role === 'lateral');
  assert.ok(inner.size[0] >= lat[1].pos[0] - (lat[0].pos[0] + lat[0].size[0]) - 8);
  const top = Math.min(...parts.filter((p) => ['travesano', 'travesano_frontal', 'techo'].includes(p.role)).map((p) => p.pos[1]));
  assert.ok(top - (inner.pos[1] + inner.size[1]) <= 6, `llega arriba (${top - (inner.pos[1] + inner.size[1])} mm)`);
  // grupos independientes: el interno se abre solo con el de afuera abierto
  assert.notEqual(inner.group!.id, outer.group!.id);
  assert.deepEqual(inner.group!.after, [outer.group!.id]);
  assert.ok(inner.noHandle);
  // las dos cajas no se cruzan
  const boxes = (gid: string) => parts.filter((p) => p.group?.id === gid && p.role === 'cajon_lado');
  const ob = boxes(outer.group!.id), ib = boxes(inner.group!.id);
  assert.ok(Math.max(...ob.map((b) => b.pos[1] + b.size[1])) < Math.min(...ib.map((b) => b.pos[1])));
  // cajones internos del clóset detrás de puertas de bisagra: se abren con la puerta abierta
  const cl = { ...tpl('closet-colgadero') };
  cl.columns[0].sections[0].innerDrawers = 2;
  const c = buildModule(cl, board, back, DEFAULT_SETTINGS);
  const doors = c.parts.filter((p) => p.role === 'puerta').map((p) => p.group!.id);
  for (const f of c.parts.filter((p) => p.name === 'Frente de cajón interno')) assert.ok(f.group!.after!.every((a) => doors.includes(a)) && f.group!.after!.length > 0);
});

test('fondo trasero configurable y travesaños traseros', () => {
  const m = { ...tpl('alacena-2p'), back: 'sin' as const, backRails: 'ambos' as const };
  const { parts } = buildModule(m, board, back, DEFAULT_SETTINGS);
  assert.equal(parts.filter((p) => p.role === 'fondo').length, 0);
  assert.equal(parts.filter((p) => p.role === 'travesano_trasero').length, 2);
  assert.equal(parts.find((p) => p.role === 'lateral')!.cut!.width, m.depth);
  const shelf = parts.find((p) => p.role === 'estante')!;
  assert.ok(shelf.pos[2] >= 18, 'el estante va por delante del travesaño');
});

test('tipos de mano de obra', () => {
  const p = { ...newProject('m'), modules: [tpl('bajo-2p'), tpl('bajo-cajonera')] };
  const pct = computeProject(p, catalog).budgets.basico;
  const metro = computeProject({ ...p, laborMode: 'metro' as const }, catalog).budgets.basico;
  const fijo = computeProject({ ...p, laborMode: 'fijo' as const, laborValue: 500000 }, catalog).budgets.basico;
  assert.equal(pct.materials, metro.materials);
  assert.ok(Math.abs(metro.labor - 1.3 * DEFAULT_PRICES.laborPerMeter) < 1000, `metro ${metro.labor}`);
  assert.ok(Math.abs(fijo.labor - 500000) < 1000, `fijo ${fijo.labor}`);
});

test('clóset con corredizas: un mueble, hojas corredizas y cajones por dentro', () => {
  const r = generateCloset({ length: 2400, height: 2400, depth: 620, doors: 'corredizas', drawers: true, handle: 'barra', boardId: 'tm-blanco', backId: 'fondo-blanco-3' });
  assert.equal(r.modules.length, 1);
  const res = computeProject({ ...newProject('c'), modules: r.modules }, catalog);
  assert.equal(res.hardware.slidingDoors, 3);
  assert.equal(res.hardware.hinges, 0);
  assert.ok(res.hardware.slidePairs >= 3, 'cajones internos');
  assert.ok(!res.warnings.some((w) => w.level === 'error'), JSON.stringify(res.warnings));
  assert.ok(res.budgets.estandar.lines.some((l) => l.label.includes('corrediza')));
  const parts = res.partsByModule[r.modules[0].id];
  // los cajones internos no chocan con las hojas corredizas
  const slideZ = Math.min(...parts.filter((p) => p.role === 'corrediza').map((p) => p.pos[2]));
  const innerZ = Math.max(...parts.filter((p) => p.name === 'Frente de cajón interno').map((p) => p.pos[2] + p.size[2]));
  assert.ok(innerZ < slideZ, `${innerZ} < ${slideZ}`);
});

test('ficha personalizada (como la de un boceto) se construye fiel y validada', async () => {
  const { buildFromSpec } = await import('../src/engine/ai-spec');
  const r = buildFromSpec({
    tipo: 'personalizado', nombre: 'Clóset del boceto', resumen: '', supuestos: [],
    personalizado: [{ nombre: 'Clóset', tipo: 'closet', ancho: 1800, alto: 2400, fondo: 600, columnas: [
      { partes: [{ tipo: 'cajones', cantidad: 3, alto: 560 }, { tipo: 'puertas', cantidad: 2, estantes: 3 }, { tipo: 'puertas', cantidad: 2, alto: 400 }] },
      { ancho: 800, partes: [{ tipo: 'puertas', cantidad: 2, tubos: 1 }, { tipo: 'puertas', cantidad: 2, alto: 400, apertura: 'arriba' }] },
    ] }],
  }, DEFAULT_BOARDS, DEFAULT_BACKS);
  assert.equal(r.modules.length, 1);
  const m = r.modules[0];
  assert.equal(m.columns.length, 2);
  assert.equal(m.columns[1].width, 800);
  const res = computeProject({ ...newProject('b'), modules: r.modules }, catalog);
  assert.ok(!res.warnings.some((w) => w.level === 'error'), JSON.stringify(res.warnings));
  assert.equal(res.hardware.slidePairs, 3);
  assert.ok(res.hardware.gasPistons >= 2);
  assert.ok(res.hardware.rails > 0);
});

test('travesaño delantero arriba: con él los frentes bajan 50 mm; sin él llegan al borde', () => {
  const con = tpl('bajo-lavaplatos'); // tiene mesón: por defecto lleva travesaño
  const a = buildModule(con, board, back, DEFAULT_SETTINGS);
  const rail = a.parts.filter((p) => p.role === 'travesano_frontal');
  assert.equal(rail.length, 1);
  assert.equal(rail[0].cut!.width, 50);
  assert.ok(rail[0].pos[2] + rail[0].size[2] <= con.depth + 0.01, 'queda detrás de las puertas');
  const topA = Math.max(...a.parts.filter((p) => p.role === 'puerta').map((p) => p.pos[1] + p.size[1]));
  assert.ok(Math.abs(topA - (con.height - board.thickness - 50 - DEFAULT_SETTINGS.doorGap / 2)) < 0.01);

  const sin = { ...con, frontRail: false };
  const b = buildModule(sin, board, back, DEFAULT_SETTINGS);
  assert.equal(b.parts.filter((p) => p.role === 'travesano_frontal').length, 0);
  const topB = Math.max(...b.parts.filter((p) => p.role === 'puerta').map((p) => p.pos[1] + p.size[1]));
  assert.ok(Math.abs(topB - (con.height - DEFAULT_SETTINGS.doorGap / 2)) < 0.01, `tope ${topB}`);

  const caj = { ...tpl('bajo-cajonera'), frontRail: true };
  const c = buildModule(caj, board, back, DEFAULT_SETTINGS);
  const topC = Math.max(...c.parts.filter((p) => p.role === 'frente_cajon').map((p) => p.pos[1] + p.size[1]));
  assert.ok(Math.abs(topC - (caj.height - board.thickness - 50 - DEFAULT_SETTINGS.doorGap / 2)) < 0.01, 'cajones también bajan');
});

test('corredizas con rieles por dentro: hojas entre laterales y el interior se corre atrás', () => {
  const r = generateCloset({ length: 2400, height: 2400, depth: 620, doors: 'corredizas', slidingMount: 'interna', drawers: true, handle: 'barra', boardId: 'tm-blanco', backId: 'fondo-blanco-3' });
  const m = r.modules[0];
  assert.equal(m.slidingMount, 'interna');
  const res = computeProject({ ...newProject('i'), modules: r.modules }, catalog);
  assert.ok(!res.warnings.some((w) => w.level === 'error'), JSON.stringify(res.warnings));
  const parts = res.partsByModule[m.id];
  const leaves = parts.filter((p) => p.role === 'corrediza');
  assert.equal(leaves.length, 3);
  for (const p of leaves) {
    assert.ok(p.pos[0] >= 18 - 0.01 && p.pos[0] + p.size[0] <= m.width - 18 + 0.01, 'entre los laterales');
    assert.ok(p.pos[2] + p.size[2] <= m.depth + 0.01, 'no sobresalen del mueble');
    assert.ok(p.pos[1] >= m.plinth + 18 && p.pos[1] + p.size[1] <= m.height - 18, 'entre piso y techo');
  }
  const leafBack = Math.min(...leaves.map((p) => p.pos[2]));
  for (const p of parts.filter((x) => ['divisor', 'estante_fijo', 'estante', 'frente_cajon', 'cajon_lado', 'cajon_frente_int'].includes(x.role))) {
    assert.ok(p.pos[2] + p.size[2] <= leafBack + 0.01, `${p.name} choca con las hojas`);
  }
  // rieles un poco más cortos que por fuera
  const ext = generateCloset({ length: 2400, height: 2400, depth: 620, doors: 'corredizas', drawers: true, handle: 'barra', boardId: 'tm-blanco', backId: 'fondo-blanco-3' });
  const resExt = computeProject({ ...newProject('e'), modules: ext.modules }, catalog);
  assert.ok(res.hardware.slidingRail < resExt.hardware.slidingRail);
});

// ---- Mejoras: herrajes por gama, veta, fondo de melamina, esquinero con bisagra esquinera, puertas sin cruces, cajones internos ----

test('herrajes por gama: gatos, patas y bisagras esquineras; precios viejos se completan', () => {
  const r = generateKitchen({ ...kitchenBase, shape: 'L', wallA: 3600, wallB: 2800 });
  const res = computeProject({ ...newProject('k'), modules: r.modules }, catalog);
  assert.ok(res.hardware.cornerHinges > 0, 'el esquinero cuenta bisagras esquineras');
  for (const t of ['basico', 'estandar', 'premium'] as const) {
    const lines = res.budgets[t].lines;
    const ch = lines.find((l) => l.label === 'Bisagras esquineras')!;
    assert.equal(ch.unitPrice, DEFAULT_PRICES.hardware[t].cornerHinge);
    const legs = lines.find((l) => l.label === 'Patas niveladoras')!;
    assert.equal(legs.unitPrice, DEFAULT_PRICES.hardware[t].leg);
  }
  assert.ok(res.budgets.premium.total > res.budgets.basico.total);
  // precios guardados con la versión anterior (sin los campos nuevos) siguen funcionando
  const old: any = { ...DEFAULT_PRICES, hardware: { basico: { hinge: 1, slidePair: 1, handle: 1, shelfSupport: 777 }, estandar: { hinge: 1, slidePair: 1, handle: 1, shelfSupport: 777 }, premium: { hinge: 1, slidePair: 1, handle: 1, shelfSupport: 777 } } };
  delete old.shelfSupport;
  const n = normalizePrices(old);
  assert.equal(n.shelfSupport, 777);
  assert.equal(n.hardware.premium.gasPiston, DEFAULT_PRICES.hardware.premium.gasPiston);
  assert.equal(n.hardware.basico.hinge, 1);
});

test('veta: a lo ancho gira las piezas; "solo frentes" deja girar las de adentro', () => {
  const pcs = [{ key: 'a', name: 'Lateral', length: 700, width: 500, qty: 2 }];
  const ancho = optimize(pcs, { sheetLength: 2440, sheetWidth: 1830, kerf: 4, trim: 10, grain: true, grainDir: 'ancho' });
  for (const p of ancho.sheets[0].placements) {
    assert.equal(Math.round(p.h), 700, 'el largo de la pieza va a lo ancho de la hoja (sentido de la veta)');
    assert.equal(p.rotated, false, 'no cuenta como girada: sigue la veta');
  }
  const largo = optimize(pcs, { sheetLength: 2440, sheetWidth: 1830, kerf: 4, trim: 10, grain: true, grainDir: 'largo' });
  for (const p of largo.sheets[0].placements) assert.equal(Math.round(p.w), 700);

  const wood = { ...DEFAULT_BOARDS.find((b) => b.grain)!, id: 'wood-x' };
  const cat2: Catalog = { ...catalog, boards: [...catalog.boards, wood] };
  const r = generateKitchen({ ...kitchenBase, shape: 'lineal', wallA: 4200, boardId: wood.id, frontBoardId: wood.id });
  const all = computeProject({ ...newProject('k'), modules: r.modules, grainMode: 'todo' }, cat2);
  const fr = computeProject({ ...newProject('k'), modules: r.modules, grainMode: 'frentes' }, cat2);
  const sheets = (x: typeof all) => x.plans.filter((p) => p.kind === 'board').reduce((s, p) => s + p.sheets.length, 0);
  assert.ok(sheets(fr) <= sheets(all), `solo frentes no usa más hojas (${sheets(fr)} vs ${sheets(all)})`);
  const frontKeys = new Set(fr.cutPieces.filter((c) => c.front).map((c) => c.key));
  for (const pl of fr.plans) for (const sh of pl.sheets) for (const p of sh.placements) if (frontKeys.has(p.pieceKey)) assert.equal(p.rotated, false, 'los frentes siempre siguen la veta');
  for (const pl of all.plans) if (pl.kind === 'board') for (const sh of pl.sheets) for (const p of sh.placements) assert.equal(p.rotated, false);
});

test('fondo de la misma melamina: 18 mm y sale de las hojas del mueble', () => {
  const m = { ...tpl('bajo-2p'), backId: SAME_BOARD_BACK };
  const { parts } = buildModule(m, board, back, DEFAULT_SETTINGS);
  const fondos = parts.filter((p) => p.role === 'fondo');
  assert.ok(fondos.length > 0);
  for (const f of fondos) { assert.equal(f.material, 'board'); assert.equal(f.size[2], board.thickness); }
  const lat = parts.find((p) => p.role === 'lateral')!;
  assert.equal(lat.cut!.width, 560 - board.thickness, 'los laterales se acortan por el fondo grueso');
  const res = computeProject({ ...newProject('k'), modules: [m] }, catalog);
  assert.ok(!res.plans.some((p) => p.kind === 'back'), 'sin cajones no se compra hoja de fondo');
  assert.ok(res.cutPieces.some((c) => c.name.startsWith('Fondo en melamina') && c.materialId === board.id));
  assert.ok(assemblySteps(m, parts).some((s) => s.title.includes('melamina')));
});

/** Caja de una puerta abierta a 90° (en el mundo), girando sobre su eje */
function openDoorWorld(m: CabinetModule, p: { pos: [number, number, number]; size: [number, number, number]; group?: any }) {
  const g = p.group;
  const th = (g.hinge === 'left' ? -90 : 90) * Math.PI / 180;
  const [px, , pz] = g.pivot;
  const xs: number[] = [], zs: number[] = [];
  for (const x of [p.pos[0], p.pos[0] + p.size[0]]) for (const z of [p.pos[2], p.pos[2] + p.size[2]]) {
    const rx = x - px, rz = z - pz;
    xs.push(px + rx * Math.cos(th) + rz * Math.sin(th));
    zs.push(pz - rx * Math.sin(th) + rz * Math.cos(th));
  }
  return partWorld(m, { pos: [Math.min(...xs), p.pos[1], Math.min(...zs)], size: [Math.max(...xs) - Math.min(...xs), p.size[1], Math.max(...zs) - Math.min(...zs)] });
}

test('abrir todas las puertas: ninguna se cruza con otra', () => {
  const layouts = [
    generateKitchen({ ...kitchenBase, shape: 'lineal', wallA: 4200 }).modules,
    generateKitchen({ ...kitchenBase, shape: 'L', wallA: 3600, wallB: 2800 }).modules,
    generateKitchen({ ...kitchenBase, shape: 'L', wallA: 4000, wallB: 3000 }).modules,
    generateKitchen({ ...kitchenBase, shape: 'U', wallA: 3800, wallB: 2800, wallC: 2800 }).modules,
    generateKitchen({ ...kitchenBase, shape: 'L', wallA: 4000, wallB: 3000, corner: 'ciego' }).modules,
    generateCloset({ length: 3000, height: 2400, depth: 600, doors: 'batientes', drawers: true, handle: 'barra', boardId: board.id, backId: back.id } as any).modules,
  ];
  for (const mods of layouts) {
    const res = computeProject({ ...newProject('k'), modules: mods }, catalog);
    const doors = mods.flatMap((m) => res.partsByModule[m.id].filter((p) => p.role === 'puerta' && p.group?.type === 'door' && !p.group.face).map((p) => ({ m, p, b: openDoorWorld(m, p) })));
    assert.ok(doors.length > 2);
    for (let i = 0; i < doors.length; i++) for (let j = i + 1; j < doors.length; j++) {
      assert.ok(!overlaps(doors[i].b, doors[j].b), `se cruzan ${doors[i].p.name} de ${doors[i].m.name} ${doors[i].m.position.x},${doors[i].m.position.z} ${doors[i].p.group?.id} y ${doors[j].p.name} de ${doors[j].m.name} ${doors[j].m.position.x},${doors[j].m.position.z} ${doors[j].p.group?.id} ${JSON.stringify(doors[i].b)} ${JSON.stringify(doors[j].b)}`);
    }
  }
});

test('esquinero en L: hojas unidas con bisagra esquinera que abren juntas', () => {
  for (const open of ['largo', 'punta'] as const) for (const side of ['right', 'left'] as const) {
    const m = { ...tpl('bajo-esquinero-l'), corner: { side, length: 950 }, cornerOpen: open };
    const { parts, hardware } = buildModule(m, board, back, DEFAULT_SETTINGS);
    const doors = parts.filter((p) => p.role === 'puerta');
    const root = doors.find((d) => d.group?.type === 'door')!;
    const fold = doors.find((d) => d.group?.type === 'fold')!;
    assert.ok(root && fold, 'una hoja al lateral y otra doblada');
    assert.equal(fold.group!.parent, root.group!.id, 'la hoja doblada va unida a la otra');
    assert.equal((open === 'largo') === !root.group!.face, true, 'abre hacia el lado elegido');
    assert.equal(hardware.cornerHinges, hardware.hinges);
    assert.ok(root.noHandle && !fold.noHandle, 'el tirador va en la hoja libre');
    // simula la apertura: la hoja doblada queda paralela y por delante de la otra, dentro del ancho del mueble
    const th = (fold.group!.hinge === 'left' ? -90 : 90) * Math.PI / 180;
    const [jx, , jz] = fold.group!.pivot!;
    const pts: [number, number][] = [];
    for (const x of [fold.pos[0], fold.pos[0] + fold.size[0]]) for (const z of [fold.pos[2], fold.pos[2] + fold.size[2]]) pts.push([jx + (x - jx) * Math.cos(th) + (z - jz) * Math.sin(th), jz - (x - jx) * Math.sin(th) + (z - jz) * Math.cos(th)]);
    const fx0 = Math.min(...pts.map((p) => p[0])), fx1 = Math.max(...pts.map((p) => p[0]));
    const fz0 = Math.min(...pts.map((p) => p[1])), fz1 = Math.max(...pts.map((p) => p[1]));
    const rb = { x0: root.pos[0], x1: root.pos[0] + root.size[0], z0: root.pos[2], z1: root.pos[2] + root.size[2] };
    const e = 0.5;
    const cross = fx0 < rb.x1 - e && rb.x0 < fx1 - e && fz0 < rb.z1 - e && rb.z0 < fz1 - e;
    assert.ok(!cross, `${open}/${side}: la hoja doblada no se mete en la otra`);
    const parallel = root.group!.face ? fx1 - fx0 < fz1 - fz0 : fx1 - fx0 > fz1 - fz0;
    assert.ok(parallel, `${open}/${side}: queda paralela a la hoja que va al lateral`);
  }
});

test('cajones internos de clóset: frente con reborde y cuelgan desde el estante de arriba', () => {
  const m: CabinetModule = { ...tpl('bajo-2p'), kind: 'closet', height: 2400, width: 900, depth: 600, plinth: 80, columns: [col([sec('puertas', 2, 'auto', { innerDrawers: 2, shelves: 1 }), sec('estantes', 1, 900)])] };
  const { parts, warnings } = buildModule(m, board, back, DEFAULT_SETTINGS);
  assert.ok(!warnings.some((w) => w.level === 'error'), warnings.map((w) => w.message).join(' | '));
  const fixed = parts.find((p) => p.role === 'estante_fijo')!;
  const fronts = parts.filter((p) => p.name === 'Frente de cajón interno').sort((a, b) => b.pos[1] - a.pos[1]);
  assert.equal(fronts.length, 2);
  const topFront = fronts[0].pos[1] + fronts[0].size[1];
  assert.ok(fixed.pos[1] - topFront >= 0 && fixed.pos[1] - topFront < 5, `el primer cajón empieza bajo el estante (${fixed.pos[1] - topFront} mm)`);
  for (const f of fronts) {
    const box = parts.filter((p) => p.group?.id === f.group!.id && p.role === 'cajon_lado');
    const bx0 = Math.min(...box.map((b) => b.pos[0])), bx1 = Math.max(...box.map((b) => b.pos[0] + b.size[0]));
    assert.ok(f.pos[0] < bx0 - 5 && f.pos[0] + f.size[0] > bx1 + 5, 'el frente es más ancho que la caja (tapa las correderas)');
    const lat = parts.filter((p) => p.role === 'lateral');
    assert.ok(f.pos[0] >= lat[0].pos[0] + lat[0].size[0] && f.pos[0] + f.size[0] <= lat[1].pos[0], 'queda por dentro de los laterales');
    assert.ok(f.noHandle);
  }
  // los estantes de las puertas quedan debajo de los cajones
  const shelf = parts.filter((p) => p.role === 'estante' && p.pos[1] < fixed.pos[1]);
  for (const s of shelf) assert.ok(s.pos[1] + s.size[1] < fronts[1].pos[1]);
});

test('corredizas: las de la izquierda corren a la derecha y las de la derecha a la izquierda; el centro elige', () => {
  const two: CabinetModule = { ...tpl('bajo-2p'), kind: 'closet', width: 1800, height: 2400, depth: 600, plinth: 80, sliding: 2, columns: [col([sec('estantes', 3, 'auto')])] };
  const leaves2 = buildModule(two, board, back, DEFAULT_SETTINGS).parts.filter((p) => p.role === 'corrediza').sort((a, b) => a.pos[0] - b.pos[0]);
  assert.ok(leaves2[0].group!.shift! > 0 && leaves2[1].group!.shift! < 0);
  assert.notEqual(leaves2[0].group!.track, leaves2[1].group!.track, 'van por rieles distintos');
  // tirador en el borde contrario hacia donde corre
  assert.ok(handlePrim(leaves2[0], false).pos[0] < leaves2[0].pos[0] + leaves2[0].size[0] / 2);
  assert.ok(handlePrim(leaves2[1], false).pos[0] > leaves2[1].pos[0] + leaves2[1].size[0] / 2);
  for (const center of ['izquierda', 'derecha'] as const) {
    const three = { ...two, width: 2700, sliding: 3, slidingCenter: center };
    const l3 = buildModule(three, board, back, DEFAULT_SETTINGS).parts.filter((p) => p.role === 'corrediza').sort((a, b) => a.pos[0] - b.pos[0]);
    assert.ok(l3[0].group!.shift! > 0 && l3[2].group!.shift! < 0);
    assert.equal(l3[1].group!.shift! > 0, center === 'derecha');
  }
});

test('cajones internos con corredizas: regleta de ajuste de 60 mm a cada lado', () => {
  const r = generateCloset({ length: 2400, height: 2400, depth: 600, doors: 'corredizas', slidingMount: 'externa', drawers: true, handle: 'barra', boardId: board.id, backId: back.id } as any);
  const m = r.modules[0];
  const { parts, warnings } = buildModule(m, board, back, DEFAULT_SETTINGS);
  assert.ok(!warnings.some((w) => w.level === 'error'), warnings.map((w) => w.message).join(' | '));
  const sup = parts.filter((p) => p.name.startsWith('Suplemento lateral'));
  const reg = parts.filter((p) => p.name.startsWith('Regleta de ajuste'));
  assert.ok(sup.length >= 2 && reg.length === sup.length, 'suplemento y regleta a cada lado');
  for (const f of parts.filter((p) => p.name === 'Frente de cajón interno')) {
    const left = sup.filter((s) => s.pos[0] + s.size[0] <= f.pos[0] + 0.5).sort((a, b) => b.pos[0] - a.pos[0])[0];
    const right = sup.filter((s) => s.pos[0] >= f.pos[0] + f.size[0] - 0.5).sort((a, b) => a.pos[0] - b.pos[0])[0];
    assert.ok(left && right, 'el cajón queda entre las regletas');
    const lat = parts.filter((p) => p.role === 'lateral' || p.role === 'divisor' && p.name === 'Divisor');
    const wall = lat.filter((l) => l.pos[0] + l.size[0] <= left.pos[0]).sort((a, b) => b.pos[0] - a.pos[0])[0];
    assert.equal(Math.round(left.pos[0] + left.size[0] - (wall.pos[0] + wall.size[0])), 60, 'regleta de 60 mm');
  }
  assert.equal(innerDrawerSpacer({ ...m, sliding: undefined, kind: 'closet' }), 45);
  assert.equal(innerDrawerSpacer({ ...m, drawerSpacer: 0 }), 0);
});

test('veta vertical u horizontal: cambia el sentido de las medidas de corte', () => {
  const wood = { ...DEFAULT_BOARDS.find((b) => b.grain)!, id: 'wood-y' };
  const cat2: Catalog = { ...catalog, boards: [...catalog.boards, wood] };
  const m = { ...tpl('bajo-2p'), boardId: wood.id, frontBoardId: wood.id };
  const door = (look: 'vertical' | 'horizontal') => computeProject({ ...newProject('k'), modules: [m], grainLook: look }, cat2).cutPieces.find((c) => c.name === 'Puerta')!;
  const v = door('vertical'), h = door('horizontal');
  assert.equal(v.length, h.width);
  assert.equal(v.width, h.length);
  assert.ok(v.length > v.width, 'puerta alta: con veta vertical el largo es la altura');
});

test('suplemento lateral justo detrás de la regleta, del alto de los cajones y colgado del estante', () => {
  const r = generateCloset({ length: 1600, height: 2400, depth: 600, doors: 'corredizas', slidingMount: 'externa', drawers: true, handle: 'barra', boardId: board.id, backId: back.id } as any);
  const { parts } = buildModule(r.modules[0], board, back, DEFAULT_SETTINGS);
  const sup = parts.filter((p) => p.name.startsWith('Suplemento lateral'));
  const reg = parts.filter((p) => p.name.startsWith('Regleta de ajuste'));
  const fronts = parts.filter((p) => p.name === 'Frente de cajón interno');
  const top = Math.max(...fronts.map((f) => f.pos[1] + f.size[1]));
  const bottom = Math.min(...fronts.map((f) => f.pos[1]));
  assert.equal(sup.length, reg.length);
  for (const s of sup) {
    // del alto de los cajones y llega al estante de arriba
    assert.ok(s.pos[1] <= bottom + 0.5 && s.pos[1] >= bottom - 20, 'empieza a la altura del último cajón');
    assert.ok(parts.some((p) => ['techo', 'estante_fijo'].includes(p.role) && Math.abs(p.pos[1] - (s.pos[1] + s.size[1])) < 0.5), 'atornillado al estante de arriba');
    assert.ok(s.pos[1] + s.size[1] >= top);
    // justo detrás de una regleta: dentro de su ancho y tocando su cara de atrás
    const r2 = reg.find((x) => s.pos[0] >= x.pos[0] - 0.5 && s.pos[0] + s.size[0] <= x.pos[0] + x.size[0] + 0.5 && Math.abs(s.pos[2] + s.size[2] - x.pos[2]) < 0.5 && Math.abs(x.pos[1] - s.pos[1]) < 0.5);
    assert.ok(r2, 'el suplemento queda detrás de la regleta');
    // alineado con el borde de adentro de la regleta (ahí van las correderas)
    assert.ok(Math.abs(s.pos[0] - r2!.pos[0]) < 0.5 || Math.abs(s.pos[0] + s.size[0] - (r2!.pos[0] + r2!.size[0])) < 0.5);
  }
  // con veta horizontal las hojas corredizas (más altas que el ancho de la hoja) no caben: esa opción no es válida
  const wood = { ...DEFAULT_BOARDS.find((b) => b.grain)!, id: 'wood-z' };
  const cat2: Catalog = { ...catalog, boards: [...catalog.boards, wood] };
  const mods = r.modules.map((m) => ({ ...m, frontBoardId: wood.id }));
  const h = computeProject({ ...newProject('k'), modules: mods, grainLook: 'horizontal' }, cat2);
  assert.ok(h.plans.some((p) => p.unplaced.length > 0));
  const v = computeProject({ ...newProject('k'), modules: mods, grainLook: 'vertical' }, cat2);
  assert.ok(v.plans.every((p) => p.unplaced.length === 0));
});

test('diseñador propio: de 2 a 4 opciones por descripción, todas fabricables', () => {
  const texts = ['cocina en L de 3,20 por 2,40 con nevera de 70', 'cocina de 2,40', 'clóset de 2 metros con corredizas', 'vestier de 3 metros', 'centro de tv de 1,80', 'mueble de baño', 'escritorio', 'algo raro sin sentido'];
  for (const t of texts) {
    const opts = designOptions(t, catalog.boards);
    assert.ok(opts.length >= 2 && opts.length <= 4, `${t}: ${opts.length} opciones`);
    const keys = new Set(opts.map((o) => JSON.stringify(o.spec)));
    assert.equal(keys.size, opts.length, 'opciones distintas');
    for (const o of opts) {
      const b = buildFromSpec(o.spec, catalog.boards, catalog.backs);
      assert.ok(b.modules.length > 0, `${t} / ${o.titulo}`);
      const res = computeProject({ ...newProject('k'), modules: b.modules }, catalog);
      assert.ok(!res.warnings.some((w) => w.level === 'error'), `${t} / ${o.titulo}: ${res.warnings.filter((w) => w.level === 'error').map((w) => w.message).join(' | ')}`);
    }
  }
  // un cambio sobre la opción elegida
  const first = designOptions('cocina lineal de 3 metros', catalog.boards)[0].spec;
  const changed = designOptions('con isla', catalog.boards, first);
  assert.equal(changed[0].spec.cocina!.forma, 'isla');
});

/** Dibuja un boceto a mano alzada en una imagen gris */
function drawSketch(w: number, h: number, lines: [number, number, number, number][]) {
  const g = new Uint8Array(w * h).fill(232);
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (const [x0, y0, x1, y1] of lines) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const wob = Math.round((rnd() - 0.5) * 3);
      const x = Math.round(x0 + ((x1 - x0) * i) / n) + (x0 === x1 ? wob : 0);
      const y = Math.round(y0 + ((y1 - y0) * i) / n) + (y0 === y1 ? wob : 0);
      for (let d = 0; d < 2; d++) { const xx = x + (x0 === x1 ? d : 0), yy = y + (y0 === y1 ? d : 0); if (xx >= 0 && xx < w && yy >= 0 && yy < h) g[yy * w + xx] = 35; }
    }
  }
  for (let i = 0; i < 300; i++) g[Math.floor(rnd() * w * h)] = 70; // manchas del papel
  return g;
}

test('lee un boceto: marco, columnas, cajones y puertas dobles', () => {
  // clóset: 3 columnas; la del medio con 3 cajones abajo y entrepaño; la izquierda con dos puertas
  const g = drawSketch(400, 400, [
    [100, 30, 340, 30], [100, 370, 340, 370], [100, 30, 100, 370], [340, 30, 340, 370],
    [180, 30, 180, 370], [260, 30, 260, 370],
    [180, 300, 260, 300], [180, 335, 260, 335], [180, 265, 260, 265], [180, 120, 260, 120],
    [140, 50, 140, 350],
  ]);
  const grid = analyzeSketch(g, 400, 400)!;
  assert.ok(grid, 'leyó el dibujo');
  assert.ok(Math.abs(grid.aspect - 340 / 240) < 0.05, `proporción ${grid.aspect}`);
  assert.equal(grid.columns.length, 3);
  assert.equal(grid.columns[1].cells.length, 5);
  assert.ok(grid.columns[0].cells[0].split, 'dos puertas a la izquierda');
  assert.ok(!grid.columns[2].cells[0].split);
  const r = sketchOptions(grid, { kind: 'auto', notes: '1,80 de ancho, clóset' }, catalog.boards);
  assert.ok(r.options.length >= 2 && r.options.length <= 4);
  for (const o of r.options) {
    const b = buildFromSpec(o.spec, catalog.boards, catalog.backs);
    const m = b.modules[0];
    assert.equal(m.width, 1800);
    assert.ok(Math.abs(m.height - Math.min(2480, Math.round(1800 * grid.aspect))) <= 1, `alto por proporción ${m.height}`);
    assert.equal(m.kind, 'closet');
    const res = computeProject({ ...newProject('k'), modules: b.modules }, catalog);
    assert.ok(!res.warnings.some((w) => w.level === 'error'), `${o.titulo}: ${res.warnings.filter((w) => w.level === 'error').map((w) => w.message).join(' | ')}`);
  }
  const drawn = buildFromSpec(r.options[0].spec, catalog.boards, catalog.backs).modules[0];
  assert.equal(drawn.columns.length, 3);
  assert.ok(drawn.columns[1].sections.some((s) => s.kind === 'cajones' && s.count >= 2), 'cajones en la columna del medio');
  // sin dibujo legible: igual da opciones con las medidas
  const blank = sketchOptions(analyzeSketch(new Uint8Array(200 * 200).fill(240), 200, 200), { kind: 'cocina', width: 2400 }, catalog.boards);
  assert.ok(blank.options.length >= 2 && blank.notice);
});

test('lee un boceto de cocina: alacenas, bajos con cajonera y nevera', () => {
  // dibujo de frente (rgba): alacenas arriba (3 frentes, la última corta sobre la nevera), bajos (3 frentes, el último con 3 cajones), nevera a la derecha
  const w = 400, h = 400;
  const rgba = new Uint8Array(w * h * 4).fill(236);
  const ln = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) { const k = ((y + dy) * w + x + dx) * 4; rgba[k] = rgba[k + 1] = rgba[k + 2] = 40; }
    }
  };
  // alacenas
  ln(40, 40, 360, 40); ln(40, 140, 260, 140); ln(40, 40, 40, 140); ln(120, 40, 120, 140); ln(260, 40, 260, 140); ln(360, 40, 360, 90); ln(260, 90, 360, 90);
  // bajos (mesón arriba) y nevera
  ln(40, 230, 270, 230); ln(40, 236, 270, 236); ln(40, 360, 270, 360);
  ln(40, 236, 40, 360); ln(140, 236, 140, 360); ln(220, 236, 220, 360); ln(270, 236, 270, 360);
  ln(220, 278, 270, 278); ln(220, 320, 270, 320);
  ln(275, 95, 355, 95); ln(275, 95, 275, 365); ln(355, 95, 355, 365); ln(275, 365, 355, 365); ln(275, 200, 355, 200);
  const k = analyzeKitchenSketch(rgba, w, h)!;
  assert.ok(k && k.base && k.upper, 'leyó las dos filas');
  assert.equal(k.fridge?.side, 'right');
  assert.equal(k.base.fronts.length, 3);
  assert.ok(k.base.fronts[2].cells.length === 3 && k.base.fronts[2].cells.every((c) => c.kind === 'cajon'), 'cajonera de 3');
  assert.equal(k.upper.fronts.length, 3);
  assert.ok(k.upper.fronts[2].short, 'alacena corta sobre la nevera');
  const r = sketchOptions(null, { kind: 'auto', notes: '2,40 de ancho' }, catalog.boards, k);
  assert.ok(r.options.length >= 2 && r.options.length <= 4);
  const b = buildFromSpec(r.options[0].spec, catalog.boards, catalog.backs);
  const bases = b.modules.filter((m) => m.kind === 'bajo'), uppers = b.modules.filter((m) => m.kind === 'alto');
  assert.equal(bases.length, 3);
  assert.equal(uppers.length, 3);
  assert.ok(b.modules.some((m) => m.kind === 'electro'));
  assert.equal(bases.reduce((s, m) => s + m.width, 0) + 700, 2400, 'bajos + nevera = ancho total');
  assert.ok(bases.some((m) => m.extras?.sink));
  const over = uppers.find((m) => m.name === 'Alacena sobre nevera')!;
  assert.equal(over.width, 700);
  assert.equal(over.position.x, bases.reduce((s, m) => s + m.width, 0));
  const res = computeProject({ ...newProject('k'), modules: b.modules }, catalog);
  assert.ok(!res.warnings.some((w) => w.level === 'error'), res.warnings.map((w) => w.message).join(' | '));
});

test('travesaño delantero: del color y veta de los frentes; el cajón interno empieza debajo', () => {
  const m: CabinetModule = { ...tpl('bajo-2p'), width: 800, frontRail: true, columns: [col([sec('cajones', 2, 'auto', { inner: true, innerAt: [1] })])] };
  const { parts } = buildModule(m, board, back, DEFAULT_SETTINGS);
  const rail = parts.find((p) => p.role === 'travesano_frontal')!;
  assert.equal(rail.material, 'front');
  const inners = parts.filter((p) => p.name === 'Frente de cajón interno (dentro del cajón)');
  assert.equal(inners.length, 1, 'solo en el cajón elegido');
  assert.ok(inners[0].pos[1] + inners[0].size[1] <= rail.pos[1] + 0.5, 'debajo del travesaño');
  const box = parts.filter((p) => p.group?.id === inners[0].group!.id && p.role === 'cajon_lado');
  assert.ok(Math.max(...box.map((b) => b.pos[1] + b.size[1])) <= rail.pos[1] + 0.5);
  // con veta solo en frentes, el travesaño también la sigue
  const wood = { ...DEFAULT_BOARDS.find((b) => b.grain)!, id: 'wood-r' };
  const cat2: Catalog = { ...catalog, boards: [...catalog.boards, wood] };
  const res = computeProject({ ...newProject('k'), modules: [{ ...m, frontBoardId: wood.id }], grainMode: 'frentes' }, cat2);
  assert.ok(res.cutPieces.find((c) => c.name === 'Travesaño delantero')!.front);
});

test('laterales entre piso y techo: del mismo alto que los divisores', () => {
  for (const id of ['closet-colgadero', 'bajo-2p', 'alacena-2p', 'bajo-esquinero-l']) {
    const m = tpl(id);
    const { parts } = buildModule(m, board, back, DEFAULT_SETTINGS);
    const lat = parts.filter((p) => p.role === 'lateral');
    const piso = parts.filter((p) => p.role === 'piso');
    for (const l of lat) {
      assert.ok(piso.some((p) => Math.abs(p.pos[1] + p.size[1] - l.pos[1]) < 0.5), `${id}: lateral sobre el piso`);
      const div = parts.find((p) => p.role === 'divisor' && p.name === 'Divisor');
      if (div) assert.equal(l.size[1], div.size[1], `${id}: lateral del alto del divisor`);
    }
    // piso de lado a lado
    assert.ok(Math.min(...piso.map((p) => p.pos[0])) <= 0.5, `${id}: piso desde el borde`);
  }
  const lay = moduleLayout({ ...tpl('closet-colgadero') }, board, DEFAULT_SETTINGS)!;
  assert.ok(lay.columns.length >= 1 && lay.columns[0].sections.length >= 1);
  const total = lay.columns.reduce((s, c) => s + c.width, 0) + (lay.columns.length + 1) * board.thickness;
  assert.ok(Math.abs(total - tpl('closet-colgadero').width) < 1, 'las columnas suman el ancho');
});

test('base: patas niveladoras o losa, con o sin zócalo', () => {
  const m = tpl('bajo-2p');
  const legs = buildModule(m, board, back, DEFAULT_SETTINGS);
  assert.ok(legs.hardware.legs > 0 && legs.parts.some((p) => p.role === 'zocalo'));
  const losa = buildModule({ ...m, support: 'losa' }, board, back, DEFAULT_SETTINGS);
  assert.equal(losa.hardware.legs, 0, 'sobre losa no lleva patas');
  assert.ok(hardwarePrims({ ...m, support: 'losa' }, losa.parts).some((h) => h.prim.name === 'Losa de cemento'));
  assert.ok(!hardwarePrims({ ...m, support: 'losa' }, losa.parts).some((h) => h.prim.name === 'Pata niveladora'));
  const noZ = buildModule({ ...m, plinthBoard: false }, board, back, DEFAULT_SETTINGS);
  assert.ok(!noZ.parts.some((p) => p.role === 'zocalo') && noZ.hardware.legs > 0);
});

test('travesaño delantero completo: de lateral a lateral y divisores con destaje', () => {
  const base = tpl('bajo-mixto');
  const normal = buildModule({ ...base, frontRail: true }, board, back, DEFAULT_SETTINGS).parts;
  assert.equal(normal.filter((p) => p.role === 'travesano_frontal').length, 2, 'normal: una pieza por columna');
  const dvN = normal.find((p) => p.role === 'divisor')!;
  for (const r of normal.filter((p) => p.role === 'travesano_frontal')) assert.ok(r.pos[0] + r.size[0] <= dvN.pos[0] + 0.5 || r.pos[0] >= dvN.pos[0] + dvN.size[0] - 0.5, 'no atraviesa el divisor');
  assert.ok(!normal.some((p) => p.cutouts?.length));
  const full = buildModule({ ...base, frontRailFull: true, frontRailHeight: 70 }, board, back, DEFAULT_SETTINGS).parts;
  const rails = full.filter((p) => p.role === 'travesano_frontal');
  assert.equal(rails.length, 1, 'completo: una sola pieza');
  assert.equal(rails[0].size[0], base.width - 2 * board.thickness);
  assert.equal(rails[0].size[1], 70, 'alto escogido');
  const dv = full.find((p) => p.role === 'divisor')!;
  assert.equal(dv.cutouts?.length, 1);
  assert.deepEqual(dv.cutouts![0].size, [board.thickness, 70, board.thickness]);
  assert.match(dv.name, /destaje/);
  const boxes = partBoxes(dv);
  assert.equal(boxes.length, 2);
  // el destaje queda justo donde pasa el travesaño
  assert.ok(Math.abs(boxes[1].pos[1] - rails[0].pos[1]) < 0.5 && Math.abs(boxes[1].pos[2] + boxes[1].size[2] - rails[0].pos[2]) < 0.5);
  // los frentes bajan con el alto del travesaño
  const topFront = Math.max(...full.filter((p) => p.role === 'puerta' || p.role === 'frente_cajon').map((p) => p.pos[1] + p.size[1]));
  assert.ok(topFront <= base.height - 70 + 0.5, 'los frentes empiezan 70 mm más abajo');
});

test('espacios sin fondo: el fondo se recorta y se ve de lado a lado', () => {
  const m = tpl('closet-vestier');
  const full = buildModule(m, board, back, DEFAULT_SETTINGS).parts.filter((p) => p.role === 'fondo');
  const open = { ...m, columns: m.columns.map((c, i) => (i === 1 ? { ...c, sections: c.sections.map((s) => ({ ...s, noBack: true })) } : c)) };
  const cut = buildModule(open, board, back, DEFAULT_SETTINGS).parts.filter((p) => p.role === 'fondo');
  const area = (ps: typeof full) => ps.reduce((s, p) => s + p.size[0] * p.size[1], 0);
  assert.ok(area(cut) < area(full) * 0.8, 'se quita el fondo de esa columna');
  assert.ok(cut.every((p) => p.size[0] >= 40 && p.size[1] >= 40), 'sin tiras delgadas');
  assert.equal(seeThroughRects(open, board.thickness).length, 1);
  assert.equal(seeThroughRects(m, board.thickness).length, 0);
  assert.ok(seeThroughRects({ ...m, back: 'sin' }, board.thickness).length >= 3, 'sin fondo: todo el mueble');
  const r = subtractRects({ x: 0, y: 0, w: 1000, h: 1000 }, [{ x: 200, y: 200, w: 300, h: 300 }]);
  assert.equal(r.reduce((s, q) => s + q.w * q.h, 0), 1000 * 1000 - 300 * 300);
});

test('horno: espacio de referencia, hueco en bajo con aviso de medidas, y lavaplatos/estufa por columna', () => {
  const h = TEMPLATES.find((t) => t.id === 'horno')!.make();
  assert.equal(h.kind, 'electro');
  assert.deepEqual([h.width, h.height], [594, 594]);
  assert.ok(moduleDecor(h, { color: '#fff', pattern: 'liso' }).some((p) => p.name === 'Horno'));
  const torre = tpl('torre-horno');
  assert.ok(moduleDecor(torre, { color: '#fff', pattern: 'liso' }, 18).some((p) => p.name === 'Horno'), 'la torre dibuja el horno');
  assert.equal(buildModule(torre, board, back, DEFAULT_SETTINGS).warnings.filter((w) => w.level === 'error').length, 0);
  const narrow = { ...tpl('bajo-mixto'), columns: [col([sec('cajones', 1, 'auto'), { ...sec('hueco', 1, 590), label: 'Horno' }], 450), col([sec('puertas', 1)])] };
  assert.ok(buildModule(narrow, board, back, DEFAULT_SETTINGS).warnings.some((w) => /560 a 568/.test(w.message)), 'avisa que el hueco es angosto');
  const two = { ...tpl('bajo-mixto'), extras: { countertop: true }, columns: [{ ...col([sec('puertas', 1)], 'auto'), appliances: ['lavaplatos' as const] }, { ...col([sec('cajones', 2)], 'auto'), appliances: ['estufa' as const] }] };
  const d = moduleDecor(two, { color: '#fff', pattern: 'liso' }, 18);
  const sink = d.find((p) => p.name === 'Lavaplatos')!, cook = d.find((p) => p.name === 'Estufa')!;
  assert.ok(sink && cook);
  assert.ok(sink.pos[0] + sink.size[0] <= cook.pos[0] + 1, 'no quedan uno sobre otro');
});

test('4 opciones: sin herrajes no cobra herrajes', () => {
  const p = { ...newProject('x'), modules: [tpl('bajo-mixto')] };
  const r = computeProject(p, catalog);
  assert.ok(r.budgets.sin_herrajes, 'existe la opción sin herrajes');
  assert.ok(r.budgets.sin_herrajes.total < r.budgets.basico.total);
  assert.ok(!r.budgets.sin_herrajes.lines.some((l) => /Bisagras|Correderas|Tiradores|Patas/.test(l.label)));
  assert.ok(r.budgets.sin_herrajes.lines.some((l) => /Hojas/.test(l.label)));
});

test('piso de cajón: por dentro del mismo tablero, o lámina en ranura a 15 mm con refuerzo si pasa de 550', () => {
  const m = { ...tpl('bajo-mixto'), width: 1300, columns: [col([sec('cajones', 2)])] };
  const dentro = buildModule(m, board, back, DEFAULT_SETTINGS).parts;
  const piso = dentro.find((p) => p.role === 'cajon_fondo')!;
  const lado = dentro.find((p) => p.role === 'cajon_lado')!;
  assert.equal(piso.material, 'board');
  assert.equal(piso.size[1], board.thickness, 'mismo grosor del tablero');
  assert.ok(Math.abs(piso.pos[1] - lado.pos[1]) < 0.01, 'a ras del borde de abajo, por dentro');
  assert.ok(piso.pos[0] >= lado.pos[0] + board.thickness - 0.01, 'entre los laterales');
  const ranura = buildModule(m, board, back, { ...DEFAULT_SETTINGS, drawerBottom: 'ranura' }).parts;
  const lam = ranura.find((p) => p.role === 'cajon_fondo' && /ranura/.test(p.name))!;
  const ld = ranura.find((p) => p.role === 'cajon_lado')!;
  assert.equal(lam.size[1], back.thickness);
  assert.equal(Math.round(lam.pos[1] - ld.pos[1]), 15, 'a 15 mm del borde');
  assert.ok(ranura.some((p) => /Refuerzo central/.test(p.name)), 'cajón ancho lleva refuerzo');
  const narrow = buildModule({ ...m, width: 500 }, board, back, { ...DEFAULT_SETTINGS, drawerBottom: 'ranura' }).parts;
  assert.ok(!narrow.some((p) => /Refuerzo central/.test(p.name)));
});

test('alacena con fondo en ranura y colgador de chaflán', () => {
  const a = tpl('alacena-2p');
  const g = buildModule({ ...a, backGroove: true }, board, back, DEFAULT_SETTINGS).parts;
  const f = g.find((p) => p.role === 'fondo')!;
  const lat = g.find((p) => p.role === 'lateral')!;
  assert.equal(lat.pos[2], 0, 'los laterales llegan a la pared');
  assert.equal(lat.size[2], a.depth);
  assert.ok(f.pos[2] > 0 && f.name === 'Fondo en ranura');
  assert.ok(f.size[0] > a.width - 2 * board.thickness, 'el fondo entra en las ranuras');
  const c = buildModule({ ...a, backGroove: true, cleat: true }, board, back, DEFAULT_SETTINGS).parts;
  const cl = c.filter((p) => /Colgador de chaflán/.test(p.name));
  assert.equal(cl.length, 2, 'una mitad en el mueble y otra en la pared');
  assert.equal(cl.filter((p) => p.cut).length, 1, 'se corta como una sola tira');
  assert.ok(c.find((p) => p.role === 'fondo')!.pos[2] >= board.thickness, 'el fondo se corre para que quepa el colgador');
});

test('travesaños traseros: divisor hasta el fondo con destaje; travesaños de arriba opcionales', () => {
  const m = { ...tpl('bajo-mixto'), backRails: 'ambos' as const };
  const parts = buildModule(m, board, back, DEFAULT_SETTINGS).parts;
  const dv = parts.find((p) => p.role === 'divisor')!;
  assert.equal(dv.cutouts?.length, 2, 'arriba y abajo atrás');
  assert.match(dv.name, /arriba atrás/);
  assert.equal(parts.filter((p) => p.role === 'travesano_trasero').length, 2, 'de lateral a lateral (uno arriba, uno abajo)');
  assert.ok(partBoxes(dv).length >= 3);
  const sin = buildModule({ ...tpl('bajo-mixto'), topRails: false }, board, back, DEFAULT_SETTINGS).parts;
  assert.equal(sin.filter((p) => p.role === 'travesano').length, 0);
  const rib = buildModule({ ...tpl('bajo-mixto'), width: 1300, columns: [col([sec('cajones', 2)])] }, board, back, { ...DEFAULT_SETTINGS, drawerBottom: 'ranura', drawerRibWidth: 60 }).parts.find((p) => /Refuerzo central/.test(p.name))!;
  assert.equal(rib.size[0], 60);
  assert.equal(rib.cut!.width, 60);
  const ribDef = buildModule({ ...tpl('bajo-mixto'), width: 1300, columns: [col([sec('cajones', 2)])] }, board, back, { ...DEFAULT_SETTINGS, drawerBottom: 'ranura' }).parts.find((p) => /Refuerzo central/.test(p.name))!;
  assert.equal(ribDef.size[0], 40, '40 mm por defecto');
});

test('mueble en L: travesaño completo en el tramo corto, vertical de soporte, láminas atrás y abierto sin puertas', () => {
  const m = { ...tpl('bajo-esquinero-l'), extras: { countertop: true } };
  const parts = buildModule(m, board, back, DEFAULT_SETTINGS).parts;
  const rails = parts.filter((p) => p.role === 'travesano_frontal');
  const corto = rails.find((p) => /completo/.test(p.name))!;
  const L = m.corner!.length;
  assert.equal(Math.round(corto.size[2]), L - m.depth, 'va de la esquina a la punta');
  assert.ok(parts.some((p) => /vertical de soporte/.test(p.name)));
  const conEstantes = parts.filter((p) => /vertical de soporte/.test(p.name)).length;
  assert.equal(conEstantes, parts.filter((p) => p.role === 'estante').length + 1, 'partido en cada entrepaño');
  const lam = buildModule({ ...m, cornerBackBoard: { long: true, short: true } }, board, back, DEFAULT_SETTINGS).parts;
  assert.equal(lam.filter((p) => p.role === 'fondo' && p.material === 'board').length, 2);
  assert.equal(lam.find((p) => p.role === 'lateral' && p.name === 'Lateral')!.pos[2], 0, 'el lateral llega atrás');
  const open = { ...tpl('alacena-esquinera-l'), columns: [col([sec('abierto', 1)])] };
  assert.equal(buildModule(open, board, back, DEFAULT_SETTINGS).parts.filter((p) => p.role === 'puerta').length, 0);
});

test('columna en la pared: lateral hasta la columna, tapas por dentro y recortes', () => {
  const room = { shape: 'lineal' as const, walls: [{ id: 'A', length: 3000 }], height: 2400, columns: [{ id: 'c1', wall: 'A' as const, x: 1000 - 300, width: 300, depth: 200 }] };
  const m = { ...tpl('bajo-2p'), width: 1000, position: { x: 0, y: 0, z: 0, rotY: 0 } };
  const obs = moduleObstacles(m, room);
  assert.deepEqual(obs.map((o) => [o.x, o.w, o.d]), [[700, 300, 200]]);
  const parts = buildModule({ ...m, obstacles: obs }, board, back, DEFAULT_SETTINGS).parts;
  const right = parts.filter((p) => p.role === 'lateral').sort((a, b) => b.pos[0] - a.pos[0])[0];
  assert.equal(right.pos[2], 200, 'el lateral derecho empieza en la cara de la columna');
  assert.equal(right.cut!.width, m.depth - 200);
  const front = parts.find((p) => p.name === 'Tapa del frente de la columna')!;
  assert.equal(Math.round(front.size[0]), 300, 'ancho de la columna dentro del mueble + grosor del tablero');
  const side = parts.find((p) => p.name === 'Tapa del costado de la columna')!;
  assert.equal(side.pos[0], 700 - board.thickness);
  assert.ok(parts.filter((p) => p.role === 'piso').every((p) => p.cutouts?.length), 'el piso lleva destaje');
  assert.ok(parts.filter((p) => p.role === 'fondo').every((p) => p.pos[0] + p.size[0] <= 700 + 0.5), 'el fondo no pasa por la columna');
  // columna en medio del mueble: dos tapas de costado
  const mid = moduleObstacles({ ...m, width: 1600 }, { ...room, columns: [{ id: 'c2', wall: 'A', x: 600, width: 300, depth: 200 }] });
  const pm = buildModule({ ...m, width: 1600, obstacles: mid }, board, back, DEFAULT_SETTINGS).parts;
  assert.equal(pm.filter((p) => p.name === 'Tapa del costado de la columna').length, 2);
  assert.ok(pm.filter((p) => p.role === 'fondo').length >= 2, 'el fondo se parte a los dos lados');
  // la columna se tiene en cuenta en el proyecto
  const r = computeProject({ ...newProject('x'), modules: [m], room }, catalog);
  assert.ok(r.partsByModule[m.id].some((p) => p.name === 'Tapa del frente de la columna'));
});

test('bajo sin travesaños de arriba: laterales y divisores suben hasta arriba (solo se descuenta el piso)', () => {
  const t = board.thickness;
  const base = { ...tpl('bajo-mixto'), height: 800 };
  const plinth = (m: CabinetModule) => {
    const l = buildModule(m, board, back, DEFAULT_SETTINGS).parts.find((p) => p.role === 'lateral')!;
    return l;
  };
  const con = plinth(base), sin = plinth({ ...base, topRails: false });
  assert.equal(Math.round(sin.size[1] - con.size[1]), t, 'sube el grosor del travesaño');
  assert.equal(Math.round(sin.pos[1] + sin.size[1]), 800, 'llega a la altura del mueble');
  const dv = buildModule({ ...base, topRails: false }, board, back, DEFAULT_SETTINGS).parts.find((p) => p.role === 'divisor');
  if (dv) assert.equal(Math.round(dv.pos[1] + dv.size[1]), 800);
});

test('tapa columnas opcional: sin tapas el mueble solo se recorta', () => {
  const room = { shape: 'lineal' as const, walls: [{ id: 'A', length: 3000 }], height: 2400, columns: [{ id: 'c1', wall: 'A' as const, x: 600, width: 300, depth: 200, cover: false }] };
  const m = { ...tpl('bajo-2p'), width: 1600, position: { x: 0, y: 0, z: 0, rotY: 0 } };
  const obs = moduleObstacles(m, room);
  assert.equal(obs[0].cover, false);
  const parts = buildModule({ ...m, obstacles: obs }, board, back, DEFAULT_SETTINGS).parts;
  assert.equal(parts.filter((p) => p.role === 'relleno' && /columna/.test(p.name)).length, 0, 'sin tapas');
  assert.ok(parts.filter((p) => p.role === 'piso').every((p) => p.cutouts?.length), 'el piso sí lleva destaje');
});

test('esquinero en L con columna: en el fondo largo y en el fondo del lado', () => {
  const m0 = { ...tpl('bajo-esquinero-l'), position: { x: 0, y: 0, z: 0, rotY: 0 } };
  const W = m0.width, L = m0.corner!.length;
  const room = { shape: 'lineal' as const, walls: [{ id: 'A', length: W }, { id: 'B', length: 3000 }], height: 2400, columns: [
    { id: 'a', wall: 'A' as const, x: 300, width: 300, depth: 150 },
    { id: 'b', wall: 'B' as const, x: L - 400, width: 250, depth: 150 },
  ] };
  const obs = moduleObstacles(m0, room);
  assert.equal(obs.length, 2);
  const oa = obs.find((o) => o.face !== 'B')!, ob = obs.find((o) => o.face === 'B')!;
  assert.deepEqual([oa.x, oa.w, oa.d], [300, 300, 150]);
  assert.deepEqual([ob.x, ob.w, ob.d], [L - 400, 250, 150]);
  for (const side of ['right', 'left'] as const) {
    const m = { ...m0, corner: { ...m0.corner!, side } };
    // en la L izquierda el tramo corto va contra la pared C (x = 0)
    const rm = side === 'right' ? room : { ...room, columns: [{ ...room.columns[0], x: W - 600 }, { ...room.columns[1], wall: 'C' as const }] };
    const parts = buildModule({ ...m, obstacles: moduleObstacles(m, rm) }, board, back, DEFAULT_SETTINGS).parts;
    assert.equal(parts.filter((p) => p.name === 'Tapa del frente de la columna').length, 2, side);
    assert.ok(parts.filter((p) => p.role === 'piso').some((p) => (p.cutouts?.length ?? 0) >= 2), 'el piso lleva los dos destajes');
    // la tapa del lado B queda contra la pared del lado (x = W - 150 - t en la L derecha)
    const fb = parts.filter((p) => p.name === 'Tapa del frente de la columna').find((p) => p.size[0] <= board.thickness + 0.5)!;
    const t = board.thickness;
    assert.equal(Math.round(fb.pos[0]), side === 'right' ? W - 150 - t : 150, side);
    assert.equal(Math.round(fb.size[2]), 250 + 2 * t);
  }
});

test('L: piso, techo y entrepaños en una sola pieza; abierto con frente en diagonal o curvo', () => {
  const m = { ...tpl('bajo-esquinero-l') };
  const parts = buildModule(m, board, back, DEFAULT_SETTINGS).parts;
  const pisos = parts.filter((p) => p.role === 'piso');
  assert.equal(pisos.length, 1, 'una sola pieza');
  const L = m.corner!.length, X = m.width - m.depth;
  assert.equal(pisos[0].cut!.width, L - back.thickness, 'se corta el rectángulo completo');
  assert.equal(pisos[0].cutouts!.length, 1, 'se le quita el sobrante');
  assert.ok(partBoxes(pisos[0]).length >= 2);
  assert.equal(parts.filter((p) => p.role === 'techo').length, 1);
  assert.ok(Math.abs(pisos[0].cut!.edgeMm! - (X + (L - m.depth) + 2 * (m.depth - back.thickness))) < 1, 'canto: frentes y puntas');
  const al = { ...tpl('alacena-esquinera-l'), columns: [col([sec('abierto', 1)])] };
  const diag = buildModule({ ...al, cornerFront: 'diagonal' }, board, back, DEFAULT_SETTINGS).parts.find((p) => p.role === 'estante')!;
  assert.ok(diag.outline && diag.outline.length === 5, 'pentágono');
  assert.match(diag.name, /diagonal/);
  const curva = buildModule({ ...al, cornerFront: 'curva' }, board, back, DEFAULT_SETTINGS).parts.find((p) => p.role === 'estante')!;
  assert.ok(curva.outline!.length > 10);
  assert.ok(curva.cut!.edgeMm! > diag.cut!.edgeMm!, 'la curva lleva más canto que la diagonal');
  // la L izquierda refleja la forma
  const left = buildModule({ ...al, corner: { ...al.corner!, side: 'left' }, cornerFront: 'diagonal' }, board, back, DEFAULT_SETTINGS).parts.find((p) => p.role === 'estante')!;
  assert.deepEqual(left.outline!.map(([x, z]) => [Math.round(al.width - x), Math.round(z)]).sort(), diag.outline!.map(([x, z]) => [Math.round(x), Math.round(z)]).sort());
  // con puertas no cambia el frente
  assert.equal(buildModule({ ...tpl('alacena-esquinera-l'), cornerFront: 'diagonal' }, board, back, DEFAULT_SETTINGS).parts.find((p) => p.role === 'estante')!.outline, undefined);
});

test('cubrecanto: flexible, rígido o separado (puertas y resto)', () => {
  const m = { ...tpl('bajo-2p'), position: { x: 0, y: 0, z: 0, rotY: 0 } };
  const run = (edgeBand?: CabinetModule['edgeBand']) => computeProject({ ...newProject('x'), modules: [{ ...m, edgeBand }] }, catalog);
  const base = run();
  assert.equal(base.edgeByType.rigido, 0);
  assert.equal(base.edgeByType.flexible, base.edgeMeters);
  const rig = run({ all: 'rigido' });
  assert.equal(rig.edgeByType.flexible, 0);
  assert.equal(rig.edgeByType.rigido, base.edgeMeters);
  assert.ok(rig.budgets.estandar.lines.some((l) => /rígido/.test(l.label)));
  const sp = run({ split: true, doors: 'rigido', rest: 'flexible' });
  assert.ok(sp.edgeByType.flexible > 0 && sp.edgeByType.rigido > 0);
  assert.ok(sp.cutPieces.filter((c) => c.edgeType === 'rigido').every((c) => /Puerta/.test(c.name)));
  assert.ok(Math.abs(sp.edgeByType.flexible + sp.edgeByType.rigido - base.edgeMeters) <= 0.2);
});

test('travesaño delantero: la puerta empieza 50 mm bajo su borde de arriba, sea cual sea su alto (configurable)', () => {
  const t = board.thickness;
  const doorTop = (m: CabinetModule, st = DEFAULT_SETTINGS) => Math.max(...buildModule(m, board, back, st).parts.filter((p) => p.role === 'puerta').map((p) => p.pos[1] + p.size[1])) + st.doorGap / 2;
  const railOf = (m: CabinetModule) => buildModule(m, board, back, DEFAULT_SETTINGS).parts.find((p) => p.role === 'travesano_frontal')!;
  const m = { ...tpl('bajo-lavaplatos'), frontRailHeight: 80 };
  const rail = railOf(m);
  const railTop = rail.pos[1] + rail.size[1];
  assert.equal(Math.round(railTop - doorTop(m)), 50, 'la puerta empieza 50 mm bajo el borde de arriba');
  assert.equal(Math.round(doorTop(m) - rail.pos[1]), 30, 'tapa 30 mm del travesaño de 80');
  assert.equal(Math.round(m.height - doorTop(m)), t + 50);
  assert.equal(Math.round(railTop - doorTop({ ...m, railDoorDrop: 35 })), 35, 'por mueble');
  assert.equal(Math.round(railTop - doorTop(m, { ...DEFAULT_SETTINGS, counterTopGap: 60 })), 60, 'en Configuraciones');
  // sin travesaños de arriba el travesaño llega al borde del mueble
  const sinTop = { ...m, topRails: false };
  assert.equal(Math.round(sinTop.height - doorTop(sinTop)), 50);
});

test('medidas de corte: se descuenta el grosor del cubrecanto (flexible 1 mm, rígido 3 mm)', () => {
  const m = { ...tpl('bajo-2p'), position: { x: 0, y: 0, z: 0, rotY: 0 } };
  const run = (edgeBand?: CabinetModule['edgeBand'], st = DEFAULT_SETTINGS) => computeProject({ ...newProject('x'), modules: [{ ...m, edgeBand }] }, { ...catalog, settings: st });
  const door = (r: ReturnType<typeof run>) => r.cutPieces.find((c) => /Puerta/.test(c.name))!;
  const parts = buildModule(m, board, back, DEFAULT_SETTINGS).parts.find((p) => p.role === 'puerta')!;
  const fin = [parts.cut!.length, parts.cut!.width].sort((a, b) => b - a);
  const sz = (c: { length: number; width: number }) => [c.length, c.width].sort((a, b) => b - a);
  assert.deepEqual(sz(door(run())), fin.map((v) => Math.round(v) - 2), 'flexible: 1 mm por lado (4 lados)');
  assert.deepEqual(sz(door(run({ all: 'rigido' }))), fin.map((v) => Math.round(v) - 6), 'rígido: 3 mm por lado');
  assert.deepEqual(sz(door(run(undefined, { ...DEFAULT_SETTINGS, edgeDeduct: false }))), fin.map((v) => Math.round(v)), 'se puede apagar');
  assert.equal(run().edgeMeters, run(undefined, { ...DEFAULT_SETTINGS, edgeDeduct: false }).edgeMeters, 'los metros de canto no cambian');
});

test('bajo sin travesaños de arriba y sin travesaño delantero: las puertas llegan al borde, no se pasan', () => {
  const m = { ...tpl('bajo-2p'), topRails: false };
  const top = Math.max(...buildModule(m, board, back, DEFAULT_SETTINGS).parts.filter((p) => p.role === 'puerta').map((p) => p.pos[1] + p.size[1]));
  assert.ok(Math.abs(top - (m.height - DEFAULT_SETTINGS.doorGap / 2)) < 0.01, `tope ${top}`);
});

/** ¿se puede sacar todo con cortes rectos de lado a lado? (se busca un corte que no atraviese ninguna pieza y se sigue en cada lado) */
function isGuillotine(rects: { x: number; y: number; w: number; h: number }[], x0: number, y0: number, x1: number, y1: number, depth = 0): boolean {
  if (rects.length <= 1) return true;
  if (depth > 60) return false;
  for (const ax of ['x', 'y'] as const) {
    const lo = (r: typeof rects[0]) => (ax === 'x' ? r.x : r.y), hi = (r: typeof rects[0]) => (ax === 'x' ? r.x + r.w : r.y + r.h);
    const cands = [...new Set(rects.map(hi))].sort((a, b) => a - b);
    for (const c of cands) {
      if (rects.some((r) => lo(r) < c - 0.01 && hi(r) > c + 0.01)) continue;
      const A = rects.filter((r) => hi(r) <= c + 0.01), B = rects.filter((r) => lo(r) >= c - 0.01);
      if (!A.length || !B.length) continue;
      return ax === 'x' ? isGuillotine(A, x0, y0, c, y1, depth + 1) && isGuillotine(B, c, y0, x1, y1, depth + 1) : isGuillotine(A, x0, y0, x1, c, depth + 1) && isGuillotine(B, x0, c, x1, y1, depth + 1);
    }
  }
  return false;
}
function noOverlap(s: SheetLayout, k: number) {
  const P = s.placements;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const a = P[i], b = P[j];
    if (a.x < b.x + b.w + k - 0.01 && b.x < a.x + a.w + k - 0.01 && a.y < b.y + b.h + k - 0.01 && b.y < a.y + a.h + k - 0.01) return false;
  }
  return true;
}

test('escuadradora: planos de guillotina (cortes de lado a lado), con el grosor del disco y cortes numerados', () => {
  const pcs = [
    { key: 'lat', name: 'Lateral', length: 720, width: 560, qty: 8 },
    { key: 'piso', name: 'Piso', length: 864, width: 560, qty: 6 },
    { key: 'est', name: 'Entrepaño', length: 862, width: 520, qty: 5 },
    { key: 'pta', name: 'Puerta', length: 717, width: 447, qty: 8 },
    { key: 'tv', name: 'Travesaño', length: 864, width: 100, qty: 10 },
    { key: 'z', name: 'Zócalo', length: 900, width: 100, qty: 4 },
  ];
  for (const stages of [2, 3] as const) for (const grain of [true, false]) {
    const plan = optimize(pcs, { sheetLength: 2440, sheetWidth: 1830, kerf: 4, trim: 10, grain, mode: 'guillotina', stages });
    assert.equal(plan.unplaced.length, 0);
    assert.equal(plan.sheets.reduce((s, sh) => s + sh.placements.length, 0), pcs.reduce((s, p) => s + p.qty, 0), 'todas las piezas');
    for (const sh of plan.sheets) {
      assert.ok(noOverlap(sh, 4), 'no se montan y dejan el disco');
      assert.ok(sh.placements.every((p) => p.x >= 10 - 0.01 && p.y >= 10 - 0.01 && p.x + p.w <= 2430 + 0.01 && p.y + p.h <= 1820 + 0.01), 'dentro del refilado');
      assert.ok(isGuillotine(sh.placements.map((p) => ({ x: p.x, y: p.y, w: p.w + 4, h: p.h + 4 })), 0, 0, 2440, 1830), `guillotina (${stages} etapas)`);
      assert.ok(sh.cuts && sh.cuts.length > 0, 'cortes');
      assert.deepEqual(sh.cuts!.map((c) => c.n), sh.cuts!.map((_, i) => i + 1), 'numerados en orden');
      assert.ok(sh.cuts!.every((c, i) => i === 0 || c.stage >= sh.cuts![i - 1].stage), 'primero las tiras, luego las columnas, luego los apilados');
      if (stages === 2) assert.ok(sh.cuts!.every((c) => c.stage < 3 || /mm \(/.test(c.label)));
      if (grain) assert.ok(sh.placements.every((p) => !p.rotated), 'con veta no se gira');
    }
  }
  // el MaxRects (CNC) puede dar planos que no son de guillotina; el de guillotina siempre lo es
  const free = optimize(pcs, { sheetLength: 2440, sheetWidth: 1830, kerf: 4, trim: 10, grain: false, mode: 'libre' });
  assert.ok(free.sheets.length <= optimize(pcs, { sheetLength: 2440, sheetWidth: 1830, kerf: 4, trim: 10, grain: false, mode: 'guillotina', stages: 3 }).sheets.length + 1);
});

test('máquina de corte: escuadradora por defecto, parámetros por máquina y planos con cortes', () => {
  assert.equal(machineParams(DEFAULT_SETTINGS).kerf, DEFAULT_SETTINGS.kerf, 'la escuadradora usa el disco de siempre');
  assert.equal(machineParams(DEFAULT_SETTINGS, 'cnc').kerf, 6, 'fresa de 6 mm');
  assert.equal(machineParams({ ...DEFAULT_SETTINGS, machines: { cnc: { kerf: 10 } } }, 'cnc').kerf, 10);
  const p = { ...newProject('m'), modules: [tpl('bajo-2p'), tpl('bajo-cajonera'), tpl('alacena-2p')] };
  const r = computeProject(p, catalog);
  assert.equal(r.plans[0].machine, 'escuadradora');
  assert.ok(r.plans.every((pl) => pl.sheets.every((s) => (s.cuts?.length ?? 0) > 0)), 'escuadradora: con orden de cortes');
  const cnc = computeProject(p, { ...catalog, settings: { ...DEFAULT_SETTINGS, machine: 'cnc' } });
  assert.ok(cnc.plans.every((pl) => pl.sheets.every((s) => !s.cuts)), 'la CNC no tiene orden de cortes');
  const cmp = compareMachines(r, catalog, p);
  assert.deepEqual(cmp.map((c) => c.machine), ['escuadradora', 'vertical', 'cnc']);
  assert.ok(cmp.every((c) => c.sheets > 0 && c.utilization > 0 && c.utilization <= 1));
});

test('CNC: la pieza en L se dibuja con su forma y en su sobrante caben otras piezas', () => {
  const m = { ...tpl('bajo-esquinero-l'), position: { x: 0, y: 0, z: 0, rotY: 0 } };
  const p = { ...newProject('L'), modules: [m] };
  const st = { ...DEFAULT_SETTINGS, machine: 'cnc' as const };
  const r = computeProject(p, { ...catalog, settings: st });
  const piso = r.cutPieces.find((c) => /Piso en L/.test(c.name))!;
  assert.ok(piso.shape && piso.shape.length === 6, 'L de 6 puntas');
  assert.ok(piso.hole && piso.hole.w > 300 && piso.hole.h > 300, 'sobrante grande');
  const pl = r.plans.find((x) => x.kind === 'board')!;
  const lp = pl.sheets.flatMap((s) => s.placements).filter((q) => /Piso en L|Techo en L|Entrepaño en L/.test(q.name));
  assert.ok(lp.every((q) => q.shape && q.shape.length === 6));
  // algo cae dentro del rectángulo de una pieza en L (en su sobrante)
  const inside = pl.sheets.some((s) => s.placements.some((a) => a.shape && s.placements.some((b) => b !== a && b.x >= a.x - 0.5 && b.y >= a.y - 0.5 && b.x + b.w <= a.x + a.w + 0.5 && b.y + b.h <= a.y + a.h + 0.5)));
  assert.ok(inside, 'se aprovecha el sobrante de la L');
  // con sierra la L es un rectángulo y nada cae dentro
  const saw = computeProject(p, catalog).plans.find((x) => x.kind === 'board')!;
  assert.ok(saw.sheets.flatMap((s) => s.placements).every((q) => !q.shape));
});

test('centro de corte: aviso de piezas por debajo de la medida mínima', () => {
  const p = { ...newProject('c'), modules: [tpl('bajo-cajonera')] };
  const r = computeProject(p, { ...catalog, settings: { ...DEFAULT_SETTINGS, machine: 'centro', machines: { centro: { minLength: 250, minWidth: 120 } } } });
  assert.ok(r.warnings.some((w) => /medida mínima del centro de corte/.test(w.message)));
});

test('clóset empotrado: marcos a la pared, sin fondo, maletero corrido y aparte', () => {
  const m = tpl('emp-3c');
  const t = board.thickness;
  const parts = buildModule(m, board, back, DEFAULT_SETTINGS).parts;
  const marcos = parts.filter((p) => /Marco a la pared/.test(p.name));
  assert.equal(marcos.length, 2, 'un marco a cada pared');
  assert.ok(marcos.every((p) => p.size[2] === 100 && Math.abs(p.pos[2] + p.size[2] - m.depth) < 0.5), 'angosto, al frente');
  assert.ok(marcos.every((p) => Math.abs(p.pos[1] + p.size[1] - (m.height - t)) < 0.5), 'suben hasta el techo del maletero');
  assert.equal(parts.filter((p) => p.role === 'fondo').length, 0, 'sin fondo: la pared hace de fondo');
  const pm = parts.find((p) => /Piso del maletero/.test(p.name))!;
  assert.equal(Math.round(pm.pos[1] + t), m.height - 450, 'piso del maletero a 450 del techo');
  assert.ok(pm.pos[0] >= t - 0.5 && pm.pos[0] + pm.size[0] <= m.width - t + 0.5, 'entre los laterales');
  const md = parts.filter((p) => p.name === 'Puerta del maletero');
  const below = parts.filter((p) => p.name === 'Puerta');
  assert.ok(md.length >= 2);
  assert.ok(md.every((d) => below.some((b) => Math.abs(b.pos[0] - d.pos[0]) < 0.5 && Math.abs(b.size[0] - d.size[0]) < 0.5)), 'alineadas con las de abajo');
  assert.ok(Math.abs(Math.max(...md.map((d) => d.pos[1] + d.size[1])) - (m.height - DEFAULT_SETTINGS.doorGap / 2)) < 0.5);
  assert.equal(parts.filter((p) => p.name === 'Divisor del maletero').length, 2);
  assert.ok(parts.some((p) => /Listón de apoyo a la pared/.test(p.name)));
  // si la columna de la pared tiene cajones, se deja el lateral
  const r2 = buildModule({ ...tpl('emp-2c'), builtIn: { left: true, right: true } }, board, back, DEFAULT_SETTINGS);
  assert.ok(r2.parts.some((p) => p.role === 'lateral' && !/Marco/.test(p.name)));
  assert.ok(r2.warnings.some((w) => /va el lateral completo/.test(w.message)));
  // aparte: caja independiente
  const ap = tpl('emp-maletero-aparte');
  const pa = buildModule(ap, board, back, DEFAULT_SETTINGS).parts;
  assert.ok(pa.some((p) => p.name === 'Piso del maletero') && pa.some((p) => p.name === 'Techo del maletero'));
  assert.ok(pa.filter((p) => /Marco a la pared \(lateral/.test(p.name) && !/maletero/.test(p.name)).every((p) => p.pos[1] + p.size[1] <= ap.height - ap.trunk!.height - t + 0.5), 'los marcos de abajo no suben');
  // los planos de todos los empotrados se arman sin errores
  for (const id of ['emp-2c', 'emp-3c', 'emp-zapatera', 'emp-doble', 'emp-peinadora', 'emp-corredizas', 'emp-maletero-aparte']) {
    const r = buildModule(tpl(id), board, back, DEFAULT_SETTINGS);
    assert.ok(!r.warnings.some((w) => w.level === 'error'), id);
  }
  // generador
  const g = generateCloset({ length: 2600, height: 2400, depth: 600, doors: 'batientes', drawers: true, empotrado: true, handle: 'barra', boardId: board.id, backId: back.id });
  assert.equal(g.modules.length, 1);
  assert.equal(g.modules[0].trunk?.mode, 'corrido');
  const g2 = generateCloset({ length: 2600, height: 2750, depth: 600, doors: 'corredizas', drawers: true, empotrado: true, handle: 'barra', boardId: board.id, backId: back.id });
  assert.equal(g2.modules[0].trunk?.mode, 'aparte');
});

test('maletero: divisiones propias, puertas normales, corredizas o abatibles, entrepaño; rieles donde termina la puerta', () => {
  const t = board.thickness;
  const m = tpl('emp-corredizas'); // corredizas abajo
  const yTop = m.height - m.trunk!.height;
  const def = buildModule(m, board, back, DEFAULT_SETTINGS).parts;
  const tDiv = def.filter((p) => p.role === 'divisor' && p.pos[1] >= yTop - t - 1);
  const tDoors = def.filter((p) => p.role === 'puerta' && p.pos[1] >= yTop);
  assert.equal(tDiv.length, m.columns.length - 1, 'divisiones como las columnas de abajo');
  // cada puerta del maletero queda entre divisores (no tapa un divisor por la mitad)
  const bounds = [0, ...tDiv.map((d) => d.pos[0] + t / 2), m.width].sort((a, b) => a - b);
  assert.ok(tDoors.every((d) => bounds.some((b, i) => i < bounds.length - 1 && d.pos[0] >= b - 1 && d.pos[0] + d.size[0] <= bounds[i + 1] + 1)), 'puertas dentro de su división');
  // divisiones propias y corredizas
  const sl = buildModule({ ...m, trunk: { ...m.trunk!, divisions: 2, doorType: 'corrediza', shelf: true } }, board, back, DEFAULT_SETTINGS);
  assert.equal(sl.parts.filter((p) => p.role === 'divisor' && p.pos[1] >= yTop - t - 1).length, 1);
  assert.ok(sl.parts.some((p) => p.role === 'corrediza' && p.pos[1] >= yTop), 'hojas corredizas en el maletero');
  assert.ok(sl.parts.some((p) => p.role === 'estante' && p.pos[1] > yTop), 'entrepaño en el maletero');
  // rieles: los de abajo donde terminan las hojas de abajo, los del maletero arriba
  const hp = hardwarePrims({ ...m, trunk: { ...m.trunk!, doorType: 'corrediza' } }, sl.parts).map((h) => h.prim);
  const sup = hp.filter((h) => h.name === 'Riel superior');
  assert.equal(sup.length, 1);
  assert.ok(Math.abs(sup[0].pos[1] + sup[0].size[1] - yTop) < 0.5, 'riel de abajo debajo del maletero');
  assert.ok(hp.some((h) => h.name === 'Riel superior del maletero' && Math.abs(h.pos[1] + h.size[1] - m.height) < 0.5));
  // abatibles hacia arriba
  const ab = buildModule({ ...m, trunk: { ...m.trunk!, doorType: 'abatible' } }, board, back, DEFAULT_SETTINGS);
  assert.ok(ab.parts.some((p) => p.name.startsWith('Puerta abatible') && p.pos[1] >= yTop));
  assert.ok(ab.hardware.gasPistons > 0);
});

test('empotrado: listones de carga y tabla para rieles en la pared en vez del lateral', () => {
  const t = board.thickness;
  const m = { ...tpl('emp-2c'), builtIn: { left: true, right: true, support: 'listones' as const } };
  const r = buildModule(m, board, back, DEFAULT_SETTINGS);
  const right = r.parts.filter((p) => p.role === 'lateral' && p.pos[0] > m.width / 2);
  assert.ok(right.every((p) => /Marco/.test(p.name)), 'a la derecha solo el marco');
  const sh = r.parts.filter((p) => (p.role === 'estante' || p.role === 'estante_fijo') && p.pos[0] + p.size[0] >= m.width - 0.5);
  assert.ok(sh.length > 0, 'los entrepaños llegan a la pared');
  const cleats = r.parts.filter((p) => /Listón de carga/.test(p.name));
  assert.equal(cleats.length, sh.length, 'un listón por entrepaño');
  assert.ok(cleats.every((c) => sh.some((s) => Math.abs(c.pos[1] + c.size[1] - s.pos[1]) < 0.5)), 'debajo de cada entrepaño');
  const tab = r.parts.filter((p) => /Tabla para los rieles/.test(p.name));
  assert.equal(tab.length, 1);
  assert.equal(Math.round(tab[0].pos[0]), m.width - t);
  assert.ok(!r.warnings.some((w) => /lateral completo/.test(w.message)));
});

test('empotrado: lo de adentro retirado del frente (corredizas y puertas normales); sin tabla de rieles con corredizas', () => {
  const t = board.thickness;
  // con puertas normales el retiro no aplica (solo con corredizas)
  const m = { ...tpl('emp-3c'), builtIn: { left: true, right: true, setback: 100 } };
  const p = buildModule(m, board, back, DEFAULT_SETTINGS).parts;
  assert.ok(p.filter((q) => q.role === 'divisor').every((q) => q.pos[2] + q.size[2] >= m.depth - 1), 'sin retiro');
  // corredizas: todo lo de adentro, también los cajones internos
  const c = { ...tpl('emp-corredizas'), builtIn: { left: true, right: true, setback: 100, support: 'listones' as const } };
  const pc = buildModule(c, board, back, DEFAULT_SETTINGS).parts;
  assert.ok(pc.filter((q) => q.role === 'cajon_lado' || q.role === 'frente_cajon' || q.role === 'cajon_frente_int').every((q) => q.pos[2] + q.size[2] <= c.depth - 100 + 0.5), 'cajones internos retirados');
  assert.ok(pc.filter((q) => q.role === 'corrediza').every((q) => q.pos[2] >= c.depth - 0.5), 'hojas en el frente');
  assert.ok(pc.filter((q) => q.role === 'lateral' && !/Marco/.test(q.name)).every((q) => q.pos[2] + q.size[2] >= c.depth - 0.5));
  const yTop = c.height - c.trunk!.height;
  assert.ok(!pc.some((q) => /Marco del divisor/.test(q.name)), 'sin marcos en los divisores');
  assert.ok(pc.filter((q) => q.role === 'puerta' && q.pos[1] >= yTop).every((q) => Math.abs(q.pos[2] - c.depth) < 0.5), 'el frente del maletero en la misma línea');
  // los entrepaños retirados que ya no tocan el marco no llevan destaje
  const shelves = pc.filter((q) => q.role === 'estante' || q.role === 'estante_fijo');
  const frames = pc.filter((q) => /Marco a la pared/.test(q.name));
  for (const sh of shelves) {
    const touches = frames.some((f) => sh.pos[2] + sh.size[2] > f.pos[2] + 0.5 && Math.min(sh.pos[0] + sh.size[0], f.pos[0] + f.size[0]) - Math.max(sh.pos[0], f.pos[0]) > 0.5);
    assert.equal(!!sh.cutouts?.some((c) => c.pos[2] >= c.pos[2] && /para el marco/.test(sh.name)), touches, sh.name);
  }
  assert.ok(!pc.some((q) => /Tabla para los rieles/.test(q.name)), 'con corredizas no va la tabla de rieles');
  // con puertas normales sí va la tabla
  const b2 = buildModule({ ...tpl('emp-2c'), builtIn: { left: true, right: true, support: 'listones' as const } }, board, back, DEFAULT_SETTINGS).parts;
  assert.ok(b2.some((q) => /Tabla para los rieles/.test(q.name)));
});

test('maletero partido, maletero de solo frente en travesaño y corredizas sin piso', () => {
  const t = board.thickness;
  const base = tpl('emp-3c');
  const yTop = base.height - base.trunk!.height;
  // partido: el marco de la pared llega al piso del maletero y otro sigue encima
  const pp = buildModule({ ...base, trunk: { ...base.trunk!, mode: 'partido' } }, board, back, DEFAULT_SETTINGS).parts;
  const frames = pp.filter((q) => /Marco a la pared/.test(q.name) && q.pos[0] < 1);
  assert.equal(frames.length, 2, 'dos marcos del lado izquierdo');
  const [lo, hi] = frames.sort((a, b) => a.pos[1] - b.pos[1]);
  assert.ok(Math.abs(lo.pos[1] + lo.size[1] - (yTop - t)) < 0.5, 'el de abajo llega al piso del maletero');
  assert.ok(Math.abs(hi.pos[1] - yTop) < 0.5 && Math.abs(hi.pos[1] + hi.size[1] - (base.height - t)) < 0.5, 'el de arriba va del piso al techo del maletero');
  const pm = pp.filter((q) => q.role === 'techo' && q.pos[1] < yTop);
  assert.ok(pm.some((q) => q.pos[0] < 0.5) && pm.some((q) => q.pos[0] + q.size[0] > base.width - 0.5), 'piso del maletero de lado a lado');
  // frente en travesaño (abierto)
  const fr = buildModule({ ...base, trunk: { height: 450, mode: 'frente', open: true } }, board, back, DEFAULT_SETTINGS).parts;
  const rail = fr.filter((q) => q.name === 'Travesaño del frente del maletero');
  assert.equal(rail.length, 1);
  assert.equal(rail[0].size[2], 100, 'del ancho del marco');
  assert.ok(Math.abs(rail[0].pos[1] - (base.height - t)) < 0.5);
  assert.equal(fr.filter((q) => q.name === 'Travesaño del medio del maletero').length, 2, 'por defecto, uno por divisor');
  assert.ok(!fr.some((q) => q.pos[1] >= yTop && (q.role === 'puerta' || q.role === 'techo')), 'sin puertas ni techo');
  const posts = (k: number) => buildModule({ ...base, trunk: { height: 450, mode: 'frente', open: true, posts: k } }, board, back, DEFAULT_SETTINGS).parts.filter((q) => q.name === 'Travesaño del medio del maletero').map((q) => q.pos[0]).sort((a, b) => a - b);
  assert.equal(posts(0).length, 0);
  assert.ok(Math.abs(posts(1)[0] + t / 2 - base.width / 2) < 0.5, 'uno solo: al centro');
  const p3 = posts(3);
  const gaps = [p3[0] - t, p3[1] - p3[0] - t, p3[2] - p3[1] - t, base.width - t - p3[2] - t];
  assert.ok(Math.max(...gaps) - Math.min(...gaps) < 1, 'repartidos a la misma distancia');
  // frente en travesaño con puertas
  const fd = buildModule({ ...base, trunk: { height: 450, mode: 'frente', posts: 1 } }, board, back, DEFAULT_SETTINGS);
  const tdoors = fd.parts.filter((q) => q.role === 'puerta' && q.pos[1] >= yTop);
  assert.ok(tdoors.length >= 2, 'puertas normales');
  assert.ok(tdoors.every((d) => d.pos[0] + d.size[0] <= base.width / 2 + 1 || d.pos[0] >= base.width / 2 - 1), 'no tapan el travesaño del medio por la mitad');
  const fa = buildModule({ ...base, trunk: { height: 450, mode: 'frente', doorType: 'abatible' } }, board, back, DEFAULT_SETTINGS);
  assert.ok(fa.hardware.gasPistons > 0);
  const fs = buildModule({ ...base, trunk: { height: 450, mode: 'frente', doorType: 'corrediza' } }, board, back, DEFAULT_SETTINGS);
  assert.ok(fs.parts.some((q) => q.role === 'corrediza' && q.pos[1] >= yTop));
  // caja completa: laterales de frente a fondo aunque haya pared
  const cj = buildModule({ ...base, trunk: { height: 450, mode: 'caja' } }, board, back, DEFAULT_SETTINGS).parts;
  const cl = cj.filter((q) => q.role === 'lateral' && q.pos[1] >= yTop);
  assert.equal(cl.length, 2);
  assert.ok(cl.every((q) => q.size[2] > 400 && !/Marco/.test(q.name)), 'laterales completos');
  assert.ok(cj.some((q) => q.role === 'piso' && q.pos[1] >= yTop - 0.5) && cj.some((q) => q.role === 'techo' && q.pos[1] > yTop));
  // corredizas sin piso
  const c = tpl('emp-corredizas');
  for (const setback of [undefined, 100]) {
    const pc = buildModule({ ...c, builtIn: { left: true, right: true, floorRail: true, setback } }, board, back, DEFAULT_SETTINGS).parts;
    assert.ok(!pc.some((q) => q.role === 'piso'), 'sin piso');
    const tr = pc.filter((q) => /Travesaño del piso/.test(q.name));
    assert.equal(tr.length, 1);
    assert.ok(Math.abs(tr[0].pos[2] + tr[0].size[2] - c.depth) < 0.5, 'al frente');
    // nada se monta sobre el travesaño del piso: los marcos van encima y lo demás tiene destaje
    const boxes = (q: typeof tr[0]) => partBoxes(q);
    const inter = (a: { pos: number[]; size: number[] }, b: { pos: number[]; size: number[] }) => [0, 1, 2].every((k) => Math.min(a.pos[k] + a.size[k], b.pos[k] + b.size[k]) - Math.max(a.pos[k], b.pos[k]) > 0.5);
    for (const q of pc.filter((x) => x.role === 'lateral' || x.role === 'divisor')) assert.ok(!boxes(q).some((bx) => inter(bx, tr[0])), `${q.name} no se monta sobre el travesaño`);
    assert.ok(pc.filter((q) => q.name === 'Divisor').every((q) => Math.abs(q.pos[1] - Math.max(0, c.plinth)) < 0.5), 'divisores hasta la base');
  }
});

test('media hoja: si la última hoja cabe en media, se compra media (a lo ancho o a lo largo)', () => {
  const p = { ...newProject('m'), modules: [tpl('bajo-2p'), tpl('bajo-cajonera')] };
  const b0 = catalog.boards.find((b) => b.id === p.modules[0].boardId)!;
  const full = computeProject(p, catalog);
  const pf = full.plans.find((x) => x.kind === 'board')!;
  for (const cut of ['ancho', 'largo'] as const) {
    const cat = { ...catalog, boards: catalog.boards.map((b) => (b.id === b0.id ? { ...b, half: { cut } } : b)) };
    const r = computeProject(p, cat);
    const pl = r.plans.find((x) => x.kind === 'board')!;
    const halves = pl.sheets.filter((s) => s.half);
    assert.ok(halves.length <= 1);
    if (halves.length) {
      const h = halves[0];
      assert.deepEqual([h.sheetLength, h.sheetWidth], cut === 'ancho' ? [b0.sheetLength / 2, b0.sheetWidth] : [b0.sheetLength, b0.sheetWidth / 2]);
      assert.ok(h.placements.every((q) => q.x + q.w <= h.sheetLength && q.y + q.h <= h.sheetWidth), 'cabe en la media hoja');
      assert.equal(pl.sheets.reduce((s, x) => s + x.placements.length, 0), pf.sheets.reduce((s, x) => s + x.placements.length, 0), 'todas las piezas');
      const line = r.budgets.estandar.lines.find((l) => l.label.startsWith('Media hoja'))!;
      assert.equal(line.unitPrice, Math.round(b0.price / 2));
      assert.ok(r.budgets.estandar.total < full.budgets.estandar.total, 'sale más económico');
    }
  }
  // al menos una de las dos formas da media hoja en este proyecto
  const anyHalf = (['ancho', 'largo'] as const).some((cut) => computeProject(p, { ...catalog, boards: catalog.boards.map((b) => (b.id === b0.id ? { ...b, half: { cut } } : b)) }).plans.some((x) => x.sheets.some((s) => s.half)));
  assert.ok(anyHalf);
});
