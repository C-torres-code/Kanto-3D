import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_BACKS, DEFAULT_BOARDS, DEFAULT_PRICES, DEFAULT_SETTINGS, moduleFromTemplate, newProject, nextX, normalizePrices, uid, withDefaultBoards,
  type BackBoard, type Board, type CabinetModule, type Catalog, type Favorite, type Prices, type Project, type Room, type Settings, type Template, type Workshop,
} from './engine';

/** Pestaña de la biblioteca que se abre al entrar al editor (accesos rápidos del inicio) */
export type LibTab = 'ia' | 'boceto' | 'generar' | 'closet' | 'disenos' | 'muebles';
export type View =
  | { name: 'home' }
  | { name: 'projects' }
  | { name: 'catalog' }
  | { name: 'favorites' }
  | { name: 'editor'; projectId: string; open?: LibTab }
  | { name: 'settings' };
export type Theme = 'light' | 'dark';
export type SyncStatus = 'off' | 'syncing' | 'ok' | 'error' | 'offline';
export interface CloudUser { id: string; email: string }

interface State {
  theme: Theme;
  view: View;
  projects: Project[];
  deletedIds: string[]; // proyectos borrados aquí: la nube no los vuelve a traer
  boards: Board[];
  backs: BackBoard[];
  prices: Prices;
  settings: Settings;
  workshop: Workshop;
  favorites: Favorite[];
  selectedModuleId: string | null;
  user: CloudUser | null;
  plan: string;
  sync: SyncStatus;
  authOpen: boolean;

  setUser: (u: CloudUser | null) => void;
  setPlan: (p: string) => void;
  setSync: (s: SyncStatus) => void;
  setAuthOpen: (o: boolean) => void;
  replaceProjects: (p: Project[]) => void;
  setTheme: (t: Theme) => void;
  go: (v: View) => void;
  createProject: (name?: string, open?: LibTab) => string;
  addFavorite: (f: Omit<Favorite, 'id' | 'createdAt' | 'uses' | 'tags'> & { tags?: string[] }) => void;
  updateFavorite: (id: string, patch: Partial<Favorite>) => void;
  removeFavorite: (id: string) => void;
  /** usa un favorito: en un proyecto nuevo, o (un mueble) agregado a un proyecto que ya existe */
  useFavorite: (id: string, projectId?: string) => void;
  deleteProject: (id: string) => void;
  duplicateProject: (id: string) => void;
  updateProject: (id: string, patch: Partial<Project>) => void;
  addModule: (projectId: string, t: Template) => void;
  applyLayout: (projectId: string, layout: { modules: CabinetModule[]; room?: Room; countertop?: string; name?: string; referenceImage?: string }) => void;
  createFromLayout: (name: string, layout: { modules: CabinetModule[]; room?: Room; countertop?: string }) => string;
  updateModule: (projectId: string, moduleId: string, patch: Partial<CabinetModule>) => void;
  removeModule: (projectId: string, moduleId: string) => void;
  duplicateModule: (projectId: string, moduleId: string) => void;
  includeProject: (targetId: string, sourceId: string) => void;
  selectModule: (id: string | null) => void;
  setBoards: (b: Board[]) => void;
  setBacks: (b: BackBoard[]) => void;
  setPrices: (p: Prices) => void;
  setSettings: (s: Settings) => void;
  setWorkshop: (w: Workshop) => void;
  resetCatalog: () => void;
}

const touch = (p: Project): Project => ({ ...p, updatedAt: new Date().toISOString() });

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      view: { name: 'home' },
      projects: [],
      deletedIds: [],
      boards: DEFAULT_BOARDS,
      backs: DEFAULT_BACKS,
      prices: DEFAULT_PRICES,
      settings: DEFAULT_SETTINGS,
      workshop: { name: '', phone: '', city: '' },
      favorites: [],
      selectedModuleId: null,
      user: null,
      plan: 'basico',
      sync: 'off',
      authOpen: false,

      setUser: (user) => set({ user }),
      setPlan: (plan) => set({ plan }),
      setSync: (sync) => set({ sync }),
      setAuthOpen: (authOpen) => set({ authOpen }),
      replaceProjects: (projects) => set({ projects }),
      setTheme: (theme) => set({ theme }),
      go: (view) => set({ view, selectedModuleId: null }),
      createProject: (name, open) => {
        const p = newProject(name);
        set((s) => ({ projects: [p, ...s.projects], view: { name: 'editor', projectId: p.id, open }, selectedModuleId: null }));
        return p.id;
      },
      addFavorite: (f) => set((s) => ({ favorites: [{ ...structuredClone(f), tags: f.tags ?? [], id: uid('f'), uses: 0, createdAt: new Date().toISOString() }, ...s.favorites] })),
      updateFavorite: (id, patch) => set((s) => ({ favorites: s.favorites.map((f) => (f.id === id ? { ...f, ...patch } : f)) })),
      removeFavorite: (id) => set((s) => ({ favorites: s.favorites.filter((f) => f.id !== id) })),
      useFavorite: (id, projectId) => {
        const s = get();
        const f = s.favorites.find((x) => x.id === id);
        if (!f) return;
        const now = new Date().toISOString();
        const favorites = s.favorites.map((x) => (x.id === id ? { ...x, uses: x.uses + 1, lastUsedAt: now } : x));
        // siempre una copia nueva, con ids nuevos: el favorito queda igual
        const copies = structuredClone(f.modules).map((m) => ({ ...m, id: uid('m') }));
        const target = projectId ? s.projects.find((p) => p.id === projectId) : undefined;
        if (target) {
          const shift = target.modules.length ? nextX(target.modules.filter((x) => x.kind !== 'alto')) - Math.min(...copies.map((m) => m.position.x)) : 0;
          const moved = copies.map((m) => ({ ...m, position: { ...m.position, x: m.position.x + Math.max(0, shift) } }));
          set({ favorites, projects: s.projects.map((p) => (p.id === target.id ? touch({ ...p, modules: [...p.modules, ...moved] }) : p)), view: { name: 'editor', projectId: target.id }, selectedModuleId: null });
          return;
        }
        const p: Project = { ...newProject(f.name), modules: copies, room: f.room ? structuredClone(f.room) : undefined, countertopColor: f.countertop };
        set({ favorites, projects: [p, ...s.projects], view: { name: 'editor', projectId: p.id }, selectedModuleId: null });
      },
      deleteProject: (id) => set((s) => ({ projects: s.projects.filter((p) => p.id !== id), deletedIds: [...s.deletedIds.filter((x) => x !== id), id].slice(-300) })),
      duplicateProject: (id) => {
        const src = get().projects.find((p) => p.id === id);
        if (!src) return;
        const now = new Date().toISOString();
        const copy: Project = { ...structuredClone(src), id: uid('p'), name: `${src.name} (copia)`, status: 'borrador', share: undefined, clientResponse: null, createdAt: now, updatedAt: now };
        copy.modules = copy.modules.map((m) => ({ ...m, id: uid('m') }));
        set((s) => ({ projects: [copy, ...s.projects] }));
      },
      updateProject: (id, patch) => set((s) => ({ projects: s.projects.map((p) => (p.id === id ? touch({ ...p, ...patch }) : p)) })),
      addModule: (projectId, t) => {
        const s = get();
        const p = s.projects.find((x) => x.id === projectId);
        if (!p) return;
        const defaultBoard = s.boards[0]?.id ?? '';
        const last = p.modules[p.modules.length - 1];
        const m = moduleFromTemplate(t, last?.boardId ?? defaultBoard, last?.backId ?? s.backs[0]?.id ?? '', 0);
        if (last?.frontBoardId) m.frontBoardId = last.frontBoardId;
        const sameLevel = p.modules.filter((x) => (x.kind === 'alto') === (m.kind === 'alto'));
        m.position.x = nextX(sameLevel);
        set({ projects: s.projects.map((x) => (x.id === projectId ? touch({ ...x, modules: [...x.modules, m] }) : x)), selectedModuleId: m.id });
      },
      applyLayout: (projectId, layout) =>
        set((s) => ({
          projects: s.projects.map((p) => (p.id === projectId ? touch({ ...p, modules: layout.modules, room: layout.room, countertopColor: layout.countertop ?? p.countertopColor, name: layout.name ?? p.name, referenceImage: layout.referenceImage ?? p.referenceImage }) : p)),
          selectedModuleId: null,
        })),
      createFromLayout: (name, layout) => {
        const p: Project = { ...newProject(name), modules: layout.modules, room: layout.room, countertopColor: layout.countertop };
        set((s) => ({ projects: [p, ...s.projects], view: { name: 'editor', projectId: p.id }, selectedModuleId: null }));
        return p.id;
      },
      updateModule: (projectId, moduleId, patch) =>
        set((s) => ({
          projects: s.projects.map((p) => {
            if (p.id !== projectId) return p;
            const old = p.modules.find((m) => m.id === moduleId);
            if (!old) return p;
            const delta = patch.width !== undefined ? patch.width - old.width : 0;
            const oldRight = old.position.x + old.width;
            const upper = old.kind === 'alto';
            return touch({
              ...p,
              modules: p.modules.map((m) => {
                if (m.id === moduleId) return { ...m, ...patch };
                // al cambiar el ancho, corre los muebles que están a la derecha en el mismo nivel
                if (delta && old.position.rotY === 0 && m.position.rotY === 0 && m.position.z === old.position.z && (m.kind === 'alto') === upper && m.position.x >= oldRight - 1) return { ...m, position: { ...m.position, x: m.position.x + delta } };
                return m;
              }),
            });
          }),
        })),
      removeModule: (projectId, moduleId) =>
        set((s) => ({
          projects: s.projects.map((p) => (p.id === projectId ? touch({ ...p, modules: p.modules.filter((m) => m.id !== moduleId) }) : p)),
          selectedModuleId: s.selectedModuleId === moduleId ? null : s.selectedModuleId,
        })),
      duplicateModule: (projectId, moduleId) => {
        const p = get().projects.find((x) => x.id === projectId);
        const m = p?.modules.find((x) => x.id === moduleId);
        if (!p || !m) return;
        const sameLevel = p.modules.filter((x) => (x.kind === 'alto') === (m.kind === 'alto'));
        const copy: CabinetModule = { ...structuredClone(m), id: uid('m'), position: { ...m.position, x: nextX(sameLevel) } };
        set((s) => ({ projects: s.projects.map((x) => (x.id === projectId ? touch({ ...x, modules: [...x.modules, copy] }) : x)), selectedModuleId: copy.id }));
      },
      includeProject: (targetId, sourceId) => {
        // copia los muebles de otro proyecto (del mismo cliente, por ejemplo) para cotizarlos y cortarlos juntos
        const s = get();
        const target = s.projects.find((x) => x.id === targetId);
        const src = s.projects.find((x) => x.id === sourceId);
        if (!target || !src || !src.modules.length || targetId === sourceId) return;
        const copies = structuredClone(src.modules).map((m) => ({ ...m, id: uid('m'), name: `${m.name} · ${src.name}` }));
        // se ponen a la derecha de lo que ya hay, con 60 cm de espacio, para que no se monten
        const right = target.modules.length ? Math.max(...target.modules.map((m) => m.position.x + (Math.abs(Math.cos((m.position.rotY * Math.PI) / 180)) > 0.5 ? m.width : m.depth))) : 0;
        const shift = target.modules.length ? right + 600 - Math.min(...copies.map((m) => m.position.x)) : 0;
        const moved = copies.map((m) => ({ ...m, position: { ...m.position, x: m.position.x + shift } }));
        set({ projects: s.projects.map((p) => (p.id === targetId ? touch({ ...p, modules: [...p.modules, ...moved] }) : p)), selectedModuleId: null });
      },
      selectModule: (selectedModuleId) => set({ selectedModuleId }),
      setBoards: (boards) => set({ boards }),
      setBacks: (backs) => set({ backs }),
      setPrices: (prices) => set({ prices }),
      setSettings: (settings) => set({ settings }),
      setWorkshop: (workshop) => set({ workshop }),
      resetCatalog: () => set({ boards: DEFAULT_BOARDS, backs: DEFAULT_BACKS, prices: DEFAULT_PRICES, settings: DEFAULT_SETTINGS }),
    }),
    {
      name: 'kanto3d',
      version: 3,
      // versiones anteriores: agrega colores nuevos y completa precios; la v3 estrena la interfaz oscura
      migrate: (persisted: unknown, version: number) => {
        const st = (persisted ?? {}) as Partial<State>;
        return { ...st, theme: version < 3 ? 'dark' : st.theme, favorites: st.favorites ?? [], deletedIds: st.deletedIds ?? [], boards: withDefaultBoards(st.boards), prices: normalizePrices(st.prices) } as State;
      },
      partialize: (s) => ({ theme: s.theme, projects: s.projects, deletedIds: s.deletedIds, boards: s.boards, backs: s.backs, prices: s.prices, settings: s.settings, workshop: s.workshop, favorites: s.favorites }) },
  ),
);

export function useCatalog(): Catalog {
  const boards = useStore((s) => s.boards);
  const backs = useStore((s) => s.backs);
  const prices = useStore((s) => s.prices);
  const settings = useStore((s) => s.settings);
  return { boards, backs, prices, settings };
}
