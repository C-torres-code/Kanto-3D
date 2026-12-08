import type { Project } from '../engine';

/** Une proyectos locales y de la nube: gana el más reciente */
export function mergeProjects(local: Project[], remote: Project[], deletedIds: string[] = []): { merged: Project[]; toPush: Project[]; toDelete: string[] } {
  const byId = new Map<string, Project>();
  const toPush: Project[] = [];
  const gone = new Set(deletedIds);
  // lo que se borró en este equipo no vuelve, aunque la nube todavía lo tenga
  const toDelete = remote.filter((r) => gone.has(r.id)).map((r) => r.id);
  for (const r of remote) if (!gone.has(r.id)) byId.set(r.id, r);
  for (const l of local) {
    if (gone.has(l.id)) continue;
    const r = byId.get(l.id);
    if (!r) { byId.set(l.id, l); toPush.push(l); continue; }
    if (new Date(l.updatedAt).getTime() > new Date(r.updatedAt).getTime()) {
      // lo local es más nuevo, pero conserva lo que respondió el cliente en la nube
      const keep: Project = { ...l, clientResponse: r.clientResponse ?? l.clientResponse, share: l.share ?? r.share, status: r.clientResponse?.action === 'aprobar' && (l.status === 'borrador' || l.status === 'enviado') ? 'aprobado' : l.status };
      byId.set(l.id, keep);
      toPush.push(keep);
    }
  }
  const merged = [...byId.values()].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  return { merged, toPush, toDelete };
}
