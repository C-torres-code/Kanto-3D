// Enlace para el cliente: se guarda una copia del proyecto SIN costos ni márgenes.
import type { ClientResponse, Project } from '../engine';
import { supabase } from './supabase';

export * from './share-snapshot';
import type { SharedSnapshot } from './share-snapshot';

export interface SharedPayload {
  snapshot: SharedSnapshot;
  response: ClientResponse | null;
  approved_at: string | null;
}

export function newToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function shareUrl(token: string): string {
  return `${window.location.origin}/p/${token}`;
}

/** Publica (o actualiza) el enlace del cliente. Si ya había una respuesta, se reinicia. */
export async function publishShare(project: Project, snapshot: SharedSnapshot, token: string): Promise<void> {
  if (!supabase) throw new Error('La nube no está configurada');
  const { error } = await supabase
    .from('projects')
    .update({ share_token: token, shared_snapshot: snapshot, shared_at: new Date().toISOString(), client_response: null, approved_at: null })
    .eq('id', project.id);
  if (error) throw error;
}

export async function fetchShared(token: string): Promise<SharedPayload | null> {
  if (!supabase) throw new Error('La nube no está configurada');
  const { data, error } = await supabase.rpc('get_shared_project', { p_token: token });
  if (error) throw error;
  return (data as SharedPayload | null) ?? null;
}

export async function respondShared(token: string, response: ClientResponse): Promise<boolean> {
  if (!supabase) throw new Error('La nube no está configurada');
  const { data, error } = await supabase.rpc('respond_shared_project', { p_token: token, p_response: response });
  if (error) throw error;
  return data === true;
}
