import { useState } from 'react';
import type { Favorite } from '../engine';
import { timeAgo } from '../lib/insights';
import { useStore } from '../store';
import { IconHeart, IconPlus } from './icons';

/** "Usar en un proyecto": proyecto nuevo o agregarlo a uno que ya existe */
export function UseDialog({ title, allowExisting, onNew, onExisting, onClose }: { title: string; allowExisting: boolean; onNew: () => void; onExisting: (projectId: string) => void; onClose: () => void }) {
  const projects = useStore((s) => s.projects).filter((p) => p.status !== 'cancelado').slice(0, 30);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="card modal pad stack" style={{ width: 'min(480px, 100%)', maxHeight: '86vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <h2>Usar «{title}»</h2>
        <button className="btn primary lg" onClick={onNew}><IconPlus size={18} />En un proyecto nuevo</button>
        {allowExisting ? (
          projects.length > 0 && (
            <>
              <div className="kicker" style={{ marginTop: 6 }}>O agrégalo a un proyecto</div>
              <div className="stack" style={{ gap: 0 }}>
                {projects.map((p) => (
                  <button key={p.id} className="plist-row" onClick={() => onExisting(p.id)}>
                    <div className="grow"><b>{p.name}</b><div className="muted small">{p.modules.length} mueble{p.modules.length === 1 ? '' : 's'} · {timeAgo(p.updatedAt)}</div></div>
                    <span className="linkbtn">Agregar</span>
                  </button>
                ))}
              </div>
            </>
          )
        ) : <p className="muted small" style={{ margin: 0 }}>Los ambientes completos se abren como proyecto nuevo, para no mezclarlos con otros muebles.</p>}
        <button className="btn ghost" onClick={onClose}>Cancelar</button>
      </div>
    </div>
  );
}

/** corazón de favorito: guarda una copia; si ya está, lo quita */
export function useFavorite(source: string) {
  const favorites = useStore((s) => s.favorites);
  const add = useStore((s) => s.addFavorite);
  const remove = useStore((s) => s.removeFavorite);
  const fav = favorites.find((f) => f.source === source);
  const toggle = (make: () => Omit<Favorite, 'id' | 'createdAt' | 'uses' | 'tags'>) => (fav ? remove(fav.id) : add({ ...make(), source }));
  return { on: !!fav, toggle };
}

export function HeartButton({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  const [pop, setPop] = useState(false);
  return (
    <button
      className={`heartbtn ${on ? 'on' : ''}`}
      aria-pressed={on}
      aria-label={on ? `Quitar ${label} de favoritos` : `Agregar ${label} a favoritos`}
      title={on ? 'Quitar de favoritos' : 'Agregar a favoritos'}
      onClick={(e) => { e.stopPropagation(); setPop(true); setTimeout(() => setPop(false), 250); onClick(); }}
      style={pop ? { transform: 'scale(1.12)' } : undefined}
    >
      <IconHeart size={20} filled={on} />
    </button>
  );
}
