import { useEffect } from 'react';
import { AccountButton, AuthModal } from './components/Account';
import { CloudSync } from './components/CloudSync';
import { Logo } from './components/Logo';
import { ClientPage } from './pages/ClientPage';
import { Editor } from './pages/Editor';
import { Projects } from './pages/Projects';
import { SettingsPage } from './pages/Settings';
import { useStore } from './store';

export default function App() {
  // Página pública del cliente: /p/<token>
  const m = window.location.pathname.match(/^\/p\/([A-Za-z0-9_-]{16,})\/?$/);
  if (m) return <ClientPage token={m[1]} />;
  return <WorkshopApp />;
}

function WorkshopApp() {
  const view = useStore((s) => s.view);
  const go = useStore((s) => s.go);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <div className="app">
      <CloudSync />
      <header className="topbar">
        <button className="btn ghost" style={{ padding: 0 }} onClick={() => go({ name: 'projects' })} aria-label="Inicio">
          <Logo />
        </button>
        <nav>
          <button className={`navbtn ${view.name !== 'settings' ? 'active' : ''}`} onClick={() => go({ name: 'projects' })}>Proyectos</button>
          <button className={`navbtn ${view.name === 'settings' ? 'active' : ''}`} onClick={() => go({ name: 'settings' })}>Mis precios y taller</button>
        </nav>
        <div className="spacer" />
        <AccountButton />
        <button className="btn sm ghost" onClick={() => go({ name: 'settings' })} title="Mis precios y taller">⚙︎</button>
        <button className="btn sm" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} title="Cambiar tema">
          {theme === 'light' ? '☾' : '☀︎'}<span className="hide-mobile">{theme === 'light' ? ' Oscuro' : ' Claro'}</span>
        </button>
      </header>
      {view.name === 'projects' && <Projects />}
      {view.name === 'editor' && <Editor projectId={view.projectId} />}
      {view.name === 'settings' && <SettingsPage />}
      <AuthModal />
    </div>
  );
}
