import { contactLine, idLines, termLines } from './workshop-info';
import { edgeLabel, findBack, findBoard, formatMoney, sheetCount, sheetsLabel, TIER_LABELS, type Catalog, type Project, type ProjectResult, type Tier, type Workshop } from '../engine';

export function normalizePhone(phone: string): string {
  const d = phone.replace(/\D/g, '');
  if (d.length === 10 && d.startsWith('3')) return `57${d}`; // celular colombiano
  return d;
}

export function openWhatsApp(phone: string, text: string) {
  const p = normalizePhone(phone);
  const url = `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener');
}

export function materialName(catalog: Catalog, id: string): string {
  const b = catalog.boards.find((x) => x.id === id);
  if (b) return `${b.brand} ${b.name} ${b.thickness} mm`;
  return findBack(catalog, id).name;
}

export function cutListText(project: Project, result: ProjectResult, catalog: Catalog, workshop: Workshop): string {
  const lines: string[] = [];
  lines.push(`*Pedido de corte${workshop.name ? ` · ${workshop.name}` : ''}*`);
  lines.push(`Proyecto: ${project.name}`);
  lines.push('Medidas en mm: largo × ancho (el largo va en el sentido de la veta). Canto: L = lado largo, A = lado ancho.');
  const byMat = new Map<string, typeof result.cutPieces>();
  for (const cp of result.cutPieces) byMat.set(cp.materialId, [...(byMat.get(cp.materialId) ?? []), cp]);
  for (const [matId, pieces] of byMat) {
    const plan = result.plans.find((p) => p.materialId === matId);
    lines.push('');
    lines.push(`*${materialName(catalog, matId)}* — ${plan ? sheetsLabel(sheetCount(plan)) : '?'}`);
    // agrupar piezas iguales entre muebles
    const merged = new Map<string, { qty: number; length: number; width: number; edges: string; names: Set<string> }>();
    for (const p of pieces) {
      const e = edgeLabel(p.edges);
      const k = `${p.length}|${p.width}|${e}`;
      const ex = merged.get(k);
      if (ex) { ex.qty += p.qty; ex.names.add(p.name); } else merged.set(k, { qty: p.qty, length: p.length, width: p.width, edges: e, names: new Set([p.name]) });
    }
    let i = 1;
    for (const v of [...merged.values()].sort((a, b) => b.length - a.length || b.width - a.width)) {
      const canto = findBoard(catalog, matId).id === matId && v.edges !== 'sin canto' ? ` · canto ${v.edges}` : '';
      lines.push(`${i++}) ${v.qty} × ${v.length} × ${v.width}${canto} (${[...v.names].join(', ')})`);
    }
  }
  lines.push('');
  if (result.edgeByType?.flexible > 0 && result.edgeByType?.rigido > 0) lines.push(`Cubrecanto aprox.: ${result.edgeByType.flexible} m flexible (1 mm) y ${result.edgeByType.rigido} m rígido (3 mm)`);
  else lines.push(`Cubrecanto ${result.edgeByType?.rigido > 0 ? 'rígido (3 mm)' : 'flexible (1 mm)'} total aprox.: ${result.edgeMeters} m`);
  return lines.join('\n');
}

export function budgetText(project: Project, result: ProjectResult, tier: Tier, workshop: Workshop, catalog: Catalog): string {
  const b = result.budgets[tier];
  const s = catalog.settings;
  const lines: string[] = [];
  lines.push(`*Presupuesto · ${workshop.name || 'Carpintería'}*`);
  lines.push(`Para: ${project.client.name || 'Cliente'}`);
  lines.push(`Proyecto: ${project.name}`);
  lines.push('');
  project.modules.forEach((m, i) => {
    const front = findBoard(catalog, m.frontBoardId ?? m.boardId);
    lines.push(`${i + 1}. ${m.name}: ${m.width} × ${m.height} × ${m.depth} mm · ${front.name}`);
  });
  lines.push('');
  lines.push(`Gama: ${TIER_LABELS[tier]}`);
  lines.push('Incluye: melamina con cubrecanto, herrajes, fabricación e instalación.');
  lines.push(`*Total: ${formatMoney(b.total, s.currency)}*`);
  lines.push(`Anticipo (${s.depositPercent}%): ${formatMoney(b.deposit, s.currency)}`);
  lines.push(`Entrega: ${s.deliveryDays} días hábiles desde el anticipo. Válido por ${s.validityDays} días.`);
  for (const l of termLines(workshop)) lines.push(`${l.label}: ${l.value}`);
  const contact = contactLine(workshop);
  if (contact) lines.push(`Contacto: ${contact}`);
  for (const l of idLines(workshop)) lines.push(`${l.label}: ${l.value}`);
  return lines.join('\n');
}
