import { useState } from 'react';
import { cloudEnabled, supabase } from '../lib/supabase';
import { useStore } from '../store';

const SYNC_LABEL = { off: '', syncing: 'Guardando…', ok: 'Guardado en la nube', error: 'Error al guardar', offline: 'Sin internet: se guarda al volver' };

export function AccountButton() {
  const user = useStore((s) => s.user);
  const sync = useStore((s) => s.sync);
  const setAuthOpen = useStore((s) => s.setAuthOpen);
  if (!cloudEnabled) return <span className="badge" title="Configura Supabase para guardar en la nube">Modo local</span>;
  if (!user) return <button className="btn sm primary" onClick={() => setAuthOpen(true)}>Iniciar sesión</button>;
  return (
    <div className="row" style={{ gap: 6 }}>
      <span className={`syncdot ${sync}`} title={SYNC_LABEL[sync]} />
      <span className="small muted hide-mobile" style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</span>
      <button className="btn sm ghost" onClick={() => supabase?.auth.signOut()}>Salir</button>
    </div>
  );
}

export function AuthModal() {
  const open = useStore((s) => s.authOpen);
  const setOpen = useStore((s) => s.setAuthOpen);
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);
  if (!open || !supabase) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === 'login') {
        const { error } = await supabase!.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setOpen(false);
      } else if (mode === 'signup') {
        const { data, error } = await supabase!.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        if (data.session) setOpen(false);
        else setMsg({ type: 'ok', text: 'Te enviamos un correo para confirmar tu cuenta. Ábrelo y luego inicia sesión.' });
      } else {
        const { error } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (error) throw error;
        setMsg({ type: 'ok', text: 'Te enviamos un correo para cambiar la contraseña.' });
      }
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      setMsg({ type: 'error', text: m.includes('Invalid login') ? 'Correo o contraseña incorrectos.' : m.includes('already registered') ? 'Ese correo ya tiene cuenta: inicia sesión.' : m });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-back" onClick={() => setOpen(false)}>
      <form className="card pad stack" style={{ width: 'min(400px, 100%)' }} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{mode === 'login' ? 'Inicia sesión' : mode === 'signup' ? 'Crea tu cuenta' : 'Recuperar contraseña'}</h2>
        <p className="muted" style={{ margin: 0 }}>Guarda tus proyectos en la nube y úsalos en el celular y en el computador.</p>
        <label className="field"><span>Correo</span><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        {mode !== 'reset' && (
          <label className="field"><span>Contraseña</span><input className="input" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
        )}
        {msg && <div className={`alert ${msg.type === 'error' ? 'error' : 'sugerencia'}`}>{msg.text}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? 'Un momento…' : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Crear cuenta' : 'Enviar correo'}</button>
        <div className="row small" style={{ justifyContent: 'space-between' }}>
          {mode === 'login' ? (
            <>
              <button type="button" className="btn ghost sm" onClick={() => setMode('signup')}>Crear cuenta</button>
              <button type="button" className="btn ghost sm" onClick={() => setMode('reset')}>Olvidé mi contraseña</button>
            </>
          ) : (
            <button type="button" className="btn ghost sm" onClick={() => setMode('login')}>Ya tengo cuenta</button>
          )}
        </div>
      </form>
    </div>
  );
}
