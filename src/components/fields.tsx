import { useEffect, useState } from 'react';

/** Campo numérico que aplica el valor al salir o con Enter (evita recalcular con valores a medio escribir). */
export function NumField({ label, value, onChange, min = 0, max = 100000, suffix, allowAuto = false }: {
  label?: string;
  value: number | 'auto';
  onChange: (v: number | 'auto') => void;
  min?: number;
  max?: number;
  suffix?: string;
  allowAuto?: boolean;
}) {
  const [txt, setTxt] = useState(String(value === 'auto' ? '' : value));
  useEffect(() => setTxt(String(value === 'auto' ? '' : value)), [value]);
  const commit = () => {
    const t = txt.trim();
    if (allowAuto && (t === '' || t.toLowerCase() === 'auto')) { onChange('auto'); return; }
    const n = Number(t.replace(',', '.'));
    if (!Number.isFinite(n)) { setTxt(String(value === 'auto' ? '' : value)); return; }
    onChange(Math.min(max, Math.max(min, Math.round(n))));
  };
  const input = (
    <input
      className="input num"
      inputMode="numeric"
      value={txt}
      placeholder={allowAuto ? 'auto' : ''}
      onChange={(e) => setTxt(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
    />
  );
  if (!label) return input;
  return (
    <label className="field">
      <span>{label}{suffix ? <span style={{ fontWeight: 400 }}> ({suffix})</span> : null}</span>
      {input}
    </label>
  );
}
