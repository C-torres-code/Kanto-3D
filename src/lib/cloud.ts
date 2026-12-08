// Sincronización con Supabase: los datos viven en el navegador (funciona sin internet)
// y se copian a la nube cuando hay sesión y conexión.
import type { BackBoard, Board, ClientResponse, Prices, Project, Settings, Workshop } from '../engine';
import { supabase } from './supabase';

export interface CloudCatalog { boards: Board[]; backs: BackBoard[]; prices: Prices; settings: Settings }

interface ProjectRow {
  id: string;
  name: string;
  status: Project['status'];
  data: Project;
  updated_at: string;
  share_token: string | null;
  shared_at: string | null;
  client_response: ClientResponse | null;
  approved_at: string | null;
}

function rowToProject(r: ProjectRow): Project {
  return {
    ...r.data,
    id: r.id,
    status: r.status,
    updatedAt: r.updated_at,
    clientResponse: r.client_response,
    share: r.share_token ? { token: r.share_token, sharedAt: r.shared_at ?? r.updated_at, colorIds: r.data.share?.colorIds ?? [] } : undefined,
  };
}

export async function pullProjects(): Promise<Project[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('projects')
    .select('id,name,status,data,updated_at,share_token,shared_at,client_response,approved_at')
    .eq('deleted', false)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data as ProjectRow[]).map(rowToProject);
}

export async function pushProject(p: Project): Promise<void> {
  if (!supabase) return;
  // la respuesta del cliente y el enlace se guardan en sus propias columnas
  const { clientResponse: _cr, ...data } = p;
  void _cr;
  const { error } = await supabase.from('projects').upsert({ id: p.id, name: p.name, status: p.status, data, updated_at: p.updatedAt, deleted: false });
  if (error) throw error;
}

export async function deleteProjectCloud(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('projects').update({ deleted: true, share_token: null, shared_snapshot: null }).eq('id', id);
  if (error) throw error;
}

export async function pullProfile(): Promise<{ workshop: Workshop | null; catalog: CloudCatalog | null; plan: string } | null> {
  if (!supabase) return null;
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data, error } = await supabase.from('profiles').select('workshop,catalog,plan').eq('id', u.user.id).maybeSingle();
  if (error) throw error;
  if (!data) return { workshop: null, catalog: null, plan: 'basico' };
  const ws = data.workshop as Workshop | null;
  return { workshop: ws && Object.keys(ws).length ? ws : null, catalog: (data.catalog as CloudCatalog | null) ?? null, plan: data.plan as string };
}

export async function pushProfile(workshop: Workshop, catalog: CloudCatalog): Promise<void> {
  if (!supabase) return;
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return;
  const { error } = await supabase.from('profiles').upsert({ id: u.user.id, workshop, catalog });
  if (error) throw error;
}

export { mergeProjects } from './cloud-merge';
