import type { Warning } from '../engine';

const ICON = { error: '⛔', aviso: '⚠️', sugerencia: '💡' };

export function Warnings({ warnings }: { warnings: Warning[] }) {
  if (!warnings.length) return <div className="alert sugerencia">✅ Todo en orden: no encontramos problemas antes de cortar.</div>;
  const order = { error: 0, aviso: 1, sugerencia: 2 };
  return (
    <div className="stack">
      {[...warnings].sort((a, b) => order[a.level] - order[b.level]).map((w, i) => (
        <div key={i} className={`alert ${w.level}`}>
          <span>{ICON[w.level]}</span>
          <div><b>{w.moduleName}</b><div>{w.message}</div></div>
        </div>
      ))}
    </div>
  );
}
