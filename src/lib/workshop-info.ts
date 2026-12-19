// Datos opcionales del taller: solo se muestran los que están llenos.
import type { Workshop } from '../engine';

export const TAX_LABEL: Record<string, string> = { iva: 'Responsable de IVA', no_iva: 'No responsable de IVA' };

const v = (s?: string) => (s ?? '').trim();

/** línea de contacto: teléfono, ciudad y dirección */
export function contactLine(w: Workshop): string {
  return [v(w.phone), v(w.address), v(w.city)].filter(Boolean).join(' · ');
}

/** datos de identificación y contacto, con su etiqueta (sin los vacíos) */
export function idLines(w: Workshop): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  if (v(w.nit)) out.push({ label: 'NIT', value: v(w.nit) });
  if (w.taxRegime && TAX_LABEL[w.taxRegime]) out.push({ label: 'Régimen', value: TAX_LABEL[w.taxRegime] });
  if (v(w.contactName)) out.push({ label: 'Responsable', value: v(w.contactName) });
  if (v(w.email)) out.push({ label: 'Correo', value: v(w.email) });
  if (v(w.website)) out.push({ label: 'Web', value: v(w.website) });
  if (v(w.social)) out.push({ label: 'Redes', value: v(w.social) });
  return out;
}

/** condiciones: cuenta para pagos y garantía (sin los vacíos) */
export function termLines(w: Workshop): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  if (v(w.payment)) out.push({ label: 'Pagos', value: v(w.payment) });
  if (v(w.warranty)) out.push({ label: 'Garantía', value: v(w.warranty) });
  return out;
}

/** solo los campos con algo escrito (para guardar en el enlace del cliente) */
export function filledWorkshop(w: Workshop): Workshop {
  const out: Workshop = { name: w.name, phone: w.phone };
  for (const k of ['city', 'logoDataUrl', 'address', 'nit', 'email', 'contactName', 'payment', 'taxRegime', 'warranty', 'website', 'social'] as const) {
    const val = w[k];
    if (typeof val === 'string' && val.trim()) (out as unknown as Record<string, string>)[k] = val;
  }
  return out;
}
