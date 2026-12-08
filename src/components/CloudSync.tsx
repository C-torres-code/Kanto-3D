import { useEffect, useRef } from 'react';
import type { Project } from '../engine';
import { deleteProjectCloud, mergeProjects, pullProfile, pullProjects, pushProfile, pushProject } from '../lib/cloud';
import { supabase } from '../lib/supabase';
import { normalizePrices, withDefaultBoards } from '../engine';
import { useStore } from '../store';

/** Mantiene sincronizados los datos locales con Supabase. No dibuja nada. */
export function CloudSync() {
  const user = useStore((s) => s.user);
  const applyingRemote = useRef(false);

  // Sesión
  useEffect(() => {
    if (!supabase) return;
    const { setUser } = useStore.getState();
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      setUser(u ? { id: u.id, email: u.email ?? '' } : null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const u = session?.user;
      const cur = useStore.getState().user;
      if ((u?.id ?? null) !== (cur?.id ?? null)) setUser(u ? { id: u.id, email: u.email ?? '' } : null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Descarga inicial y al volver a la pestaña (para ver si el cliente aprobó)
  useEffect(() => {
    if (!supabase || !user) {
      useStore.getState().setSync(supabase ? 'off' : 'off');
      return;
    }
    let cancelled = false;
    const pull = async (first: boolean) => {
      const st = useStore.getState();
      if (!navigator.onLine) { st.setSync('offline'); return; }
      st.setSync('syncing');
      try {
        const [remote, profile] = await Promise.all([pullProjects(), first ? pullProfile() : Promise.resolve(null)]);
        if (cancelled) return;
        const { merged, toPush, toDelete } = mergeProjects(useStore.getState().projects, remote, useStore.getState().deletedIds);
        applyingRemote.current = true;
        useStore.getState().replaceProjects(merged);
        if (profile) {
          const s = useStore.getState();
          s.setPlan(profile.plan);
          if (profile.workshop && !s.workshop.name) s.setWorkshop(profile.workshop);
          if (profile.catalog) {
            s.setBoards(withDefaultBoards(profile.catalog.boards));
            s.setBacks(profile.catalog.backs);
            s.setPrices(normalizePrices(profile.catalog.prices));
            s.setSettings(profile.catalog.settings);
          } else {
            await pushProfile(s.workshop, { boards: s.boards, backs: s.backs, prices: s.prices, settings: s.settings });
          }
        }
        applyingRemote.current = false;
        for (const id of toDelete) await deleteProjectCloud(id);
        for (const p of toPush) await pushProject(p);
        useStore.getState().setSync('ok');
      } catch (e) {
        applyingRemote.current = false;
        console.error('Sincronización', e);
        useStore.getState().setSync('error');
      }
    };
    pull(true);
    const onFocus = () => pull(false);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    return () => { cancelled = true; window.removeEventListener('focus', onFocus); window.removeEventListener('online', onFocus); };
  }, [user]);

  // Subir cambios (con espera de 1,2 s para no enviar cada tecla)
  useEffect(() => {
    if (!supabase || !user) return;
    const pendingProjects = new Map<string, Project>();
    const pendingDeletes = new Set<string>();
    let profileDirty = false;
    let timer: number | undefined;

    const flush = async () => {
      if (!navigator.onLine) { useStore.getState().setSync('offline'); return; }
      const st = useStore.getState();
      st.setSync('syncing');
      try {
        for (const id of pendingDeletes) await deleteProjectCloud(id);
        pendingDeletes.clear();
        for (const p of pendingProjects.values()) await pushProject(p);
        pendingProjects.clear();
        if (profileDirty) {
          profileDirty = false;
          const s = useStore.getState();
          await pushProfile(s.workshop, { boards: s.boards, backs: s.backs, prices: s.prices, settings: s.settings });
        }
        useStore.getState().setSync('ok');
      } catch (e) {
        console.error('Sincronización', e);
        useStore.getState().setSync('error');
      }
    };
    const schedule = () => { window.clearTimeout(timer); timer = window.setTimeout(flush, 1200); };

    const unsub = useStore.subscribe((s, prev) => {
      if (applyingRemote.current) return;
      if (s.projects !== prev.projects) {
        const prevById = new Map(prev.projects.map((p) => [p.id, p]));
        const nowIds = new Set(s.projects.map((p) => p.id));
        for (const p of s.projects) if (prevById.get(p.id) !== p) pendingProjects.set(p.id, p);
        let deleted = false;
        for (const p of prev.projects) if (!nowIds.has(p.id)) { pendingDeletes.add(p.id); pendingProjects.delete(p.id); deleted = true; }
        if (deleted) { window.clearTimeout(timer); flush(); } else schedule(); // los borrados se suben de inmediato
      }
      if (s.workshop !== prev.workshop || s.boards !== prev.boards || s.backs !== prev.backs || s.prices !== prev.prices || s.settings !== prev.settings) {
        profileDirty = true;
        schedule();
      }
    });
    return () => { unsub(); window.clearTimeout(timer); flush(); };
  }, [user]);

  return null;
}
