import { findBack, findBoard, machineParams, smallPieces, type Catalog, type CutPiece, type ProjectResult } from '../engine';

/** Lista de piezas para un centro de corte (distribuidor): se abre en Excel.
 *  Va con punto y coma (Excel en español) y con BOM para que se vean las tildes. */
export function centerCsv(result: ProjectResult, catalog: Catalog): string {
  const small = new Set(smallPieces(result.cutPieces, catalog.settings).map((c) => c.key));
  const mp = machineParams(catalog.settings, 'centro');
  const edge = (on: boolean, cp: CutPiece) => (on ? (cp.edgeType === 'rigido' ? 'Rígido 3 mm' : 'Flexible 1 mm') : '');
  const head = ['Material', 'Espesor (mm)', 'Pieza', 'Mueble', 'Cantidad', 'Largo final (mm)', 'Ancho final (mm)', 'Largo de corte (mm)', 'Ancho de corte (mm)', 'Sigue la veta', 'Canto largo 1', 'Canto largo 2', 'Canto ancho 1', 'Canto ancho 2', 'Observaciones'];
  const rows: (string | number)[][] = [head];
  for (const cp of result.cutPieces) {
    const mat = cp.materialKind === 'back' ? findBack(catalog, cp.materialId) : findBoard(catalog, cp.materialId);
    const name = cp.materialKind === 'back' ? mat.name : `${(mat as ReturnType<typeof findBoard>).brand} ${mat.name}`;
    const notes: string[] = [];
    if (cp.shape) notes.push(cp.edgeMm ? `Pieza con forma: cortar el rectángulo y quitar el sobrante (${cp.edgeMm} mm de canto)` : 'Pieza con forma: cortar el rectángulo y quitar el sobrante');
    else if (cp.edgeMm) notes.push(`${cp.edgeMm} mm de canto`);
    if (small.has(cp.key)) notes.push(`Menor que la medida mínima (${mp.minLength}×${mp.minWidth})`);
    rows.push([
      name, mat.thickness, cp.name, cp.moduleName, cp.qty,
      cp.finishLength ?? cp.length, cp.finishWidth ?? cp.width, cp.length, cp.width,
      cp.grain ? 'Sí' : 'No',
      edge(cp.edges.l1, cp), edge(cp.edges.l2, cp), edge(cp.edges.a1, cp), edge(cp.edges.a2, cp),
      notes.join('. '),
    ]);
  }
  const cell = (v: string | number) => {
    const s = String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
}

export function downloadText(fileName: string, text: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
