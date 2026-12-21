import { useEffect, useState } from 'react';
import { AccountButton, AuthModal } from './components/Account';
import { CloudSync } from './components/CloudSync';
import { IconFolder, IconGear, IconGrid, IconHeart, IconHome, IconDownload, IconMoon, IconSun } from './components/icons';
import { LogoMark } from './components/Logo';
import { installHelp, useInstall } from './lib/install';
import { Catalog } from './pages/Catalog';
import { ClientPage } from './pages/ClientPage';
import { Editor } from './pages/Editor';
import { Favorites } from './pages/Favorites';
import { Home } from './pages/Home';
import { Projects } from './pages/Projects';
import { SettingsPage } from './pages/Settings';
import { useStore, type View } from './store';

export default function App() {
  // Página pública del cliente: /p/<token>
  const m = window.location.pathname.match(/^\/p\/([A-Za-z0-9_-]{16,})\/?$/);
  if (m) return <ClientPage token={m[1]} />;
  return <WorkshopApp />;
}

type Mod = 'home' | 'projects' | 'catalog' | 'favorites' | 'settings';
const MODULES: { id: Mod; label: string; short: string; Icon: typeof IconHome }[] = [
  { id: 'home', label: 'Inicio', short: 'Inicio', Icon: IconHome },
  { id: 'projects', label: 'Proyectos', short: 'Proyectos', Icon: IconFolder },
  { id: 'catalog', label: 'Catálogo', short: 'Catálogo', Icon: IconGrid },
  { id: 'favorites', label: 'Favoritos', short: 'Favoritos', Icon: IconHeart },
  { id: 'settings', label: 'Configuraciones', short: 'Ajustes', Icon: IconGear },
];

/** módulo activo del menú (el editor cuenta como Proyectos) */
const activeOf = (v: View): Mod => (v.name === 'editor' ? 'projects' : v.name);

export function useInstallButton() {
  const { installed, install } = useInstall();
  const [help, setHelp] = useState(false);
  const onClick = async () => { if ((await install()) === 'manual') setHelp(true); };
  const dialog = help ? (
    <div className="modal-back" onClick={() => setHelp(false)}>
      <div className="card modal pad stack" style={{ width: 'min(440px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <h2>Instalar Kanto 3D</h2>
        <p style={{ margin: 0, lineHeight: 1.5 }}>{installHelp()}</p>
        <p className="muted small" style={{ margin: 0 }}>Una vez instalada se abre como una app y funciona sin internet en el taller y en la obra.</p>
        <button className="btn primary" onClick={() => setHelp(false)}>Entendido</button>
      </div>
    </div>
  ) : null;
  return { installed, onClick, dialog };
}

function WorkshopApp() {
  const view = useStore((s) => s.view);
  const go = useStore((s) => s.go);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const workshop = useStore((s) => s.workshop);
  const inst = useInstallButton();
  const active = activeOf(view);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => { window.scrollTo(0, 0); }, [view.name]);

  const initials = (workshop.name || 'Kanto').split(/\s+/).filter((w) => w.length > 2 || /^[A-ZÁÉÍÓÚ]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'K';

  return (
    <div className={`app ${view.name === 'editor' ? 'in-editor' : ''}`}>
      <CloudSync />
      <header className="gnav">
        <nav className="gnav-links" aria-label="Módulos">
          {MODULES.filter((m) => m.id !== 'settings').map((m) => (
            <button key={m.id} className={`gnav-link ${active === m.id ? 'on' : ''}`} aria-current={active === m.id ? 'page' : undefined} onClick={() => go({ name: m.id })}>{m.label}</button>
          ))}
        </nav>
        <button className="gnav-brand" onClick={() => go({ name: 'home' })} aria-label="Ir al inicio">
          <LogoMark size={32} />
          <span>KANTO<span className="b3d">3D</span></span>
        </button>
        <div className="gnav-right">
          <button className={`gnav-link hide-mobile ${active === 'settings' ? 'on' : ''}`} onClick={() => go({ name: 'settings' })}>Configuraciones</button>
          {!inst.installed && <button className="btn sm outline-accent hide-mobile" onClick={inst.onClick}><IconDownload size={16} />Descargar app</button>}
          <button className="themebtn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'} title={theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}>
            {theme === 'dark' ? <IconSun size={19} /> : <IconMoon size={19} />}
          </button>
          <AccountButton />
          <button className="avatar" onClick={() => go({ name: 'settings' })} title={workshop.name || 'Tu taller'} aria-label="Tu taller">
            {workshop.logoDataUrl ? <img src={workshop.logoDataUrl} alt="" /> : initials}
          </button>
        </div>
      </header>
      {view.name === 'home' && <Home />}
      {view.name === 'projects' && <Projects />}
      {view.name === 'catalog' && <Catalog />}
      {view.name === 'favorites' && <Favorites />}
      {view.name === 'editor' && <Editor key={view.projectId} projectId={view.projectId} open={view.open} />}
      {view.name === 'settings' && <SettingsPage />}
      {view.name !== 'editor' && (
        <nav className="pillnav" aria-label="Menú principal">
          {MODULES.map(({ id, short, Icon }) => {
            const on = active === id;
            return (
              <button key={id} className={`pill ${on ? 'on' : ''}`} aria-label={short} aria-current={on ? 'page' : undefined} onClick={() => go({ name: id })}>
                <Icon size={23} filled={on} />
                {on && <span>{short}</span>}
              </button>
            );
          })}
        </nav>
      )}
      {inst.dialog}
      <AuthModal />
    </div>
  );
}
