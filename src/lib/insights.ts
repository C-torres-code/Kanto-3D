// Datos del taller para el Inicio y Proyectos: totales, resumen del mes, cotizaciones por vencer, entregas.
import { computeProject, sheetCount, type Catalog, type Project, type ProjectStatus } from '../engine';

export type StatusGroup = 'borrador' | 'enviado' | 'aprobado' | 'produccion' | 'entregado' | 'cancelado';
export const GROUP_LABEL: Record<StatusGroup, string> = { borrador: 'Borrador', enviado: 'Enviado', aprobado: 'Aprobado', produccion: 'En producción', entregado: 'Entregado', cancelado: 'Cancelado' };
export const GROUP_PILL: Record<StatusGroup, string> = { borrador: '', enviado: 'warn', aprobado: 'ok', produccion: 'accent', entregado: 'ok', cancelado: 'err' };

export function groupOf(s: ProjectStatus): StatusGroup {
  if (s === 'en_corte' || s === 'en_armado') return 'produccion';
  if (s === 'instalado') return 'entregado';
  return s;
}

const WON: ProjectStatus[] = ['aprobado', 'en_corte', 'en_armado', 'instalado'];

export interface ProjectFigures { total: number; sheets: number; pieces: number; linear: number }

const cache = new WeakMap<Project, { c: Catalog; fig: ProjectFigures }>();
const sameCatalog = (a: Catalog, b: Catalog) => a.boards === b.boards && a.backs === b.backs && a.prices === b.prices && a.settings === b.settings;
/** total, hojas y piezas de un proyecto (se guarda mientras el proyecto y los precios no cambien) */
export function figures(p: Project, catalog: Catalog): ProjectFigures {
  const hit = cache.get(p);
  if (hit && sameCatalog(hit.c, catalog)) return hit.fig;
  let fig: ProjectFigures = { total: 0, sheets: 0, pieces: 0, linear: 0 };
  if (p.modules.length) {
    const r = computeProject(p, catalog);
    fig = { total: r.budgets[p.tier].total, sheets: r.plans.filter((x) => x.kind === 'board').reduce((s, x) => s + sheetCount(x), 0), pieces: r.pieceCount, linear: r.finishes.linearMeters };
  }
  cache.set(p, { c: catalog, fig });
  return fig;
}

const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;
const quotedAt = (p: Project) => new Date(p.share?.sharedAt ?? p.updatedAt);

export interface MonthSummary {
  quoted: number; approved: number; sentCount: number; sheets: number; upcoming: number;
  series: { quoted: number[]; approved: number[]; sheets: number[]; upcoming: number[] };
  prevQuoted: number;
}

/** resumen del mes actual y de los últimos 6 meses (para las barras) */
export function monthSummary(projects: Project[], catalog: Catalog, now = new Date()): MonthSummary {
  const months = Array.from({ length: 6 }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)));
  const series = { quoted: months.map(() => 0), approved: months.map(() => 0), sheets: months.map(() => 0), upcoming: months.map(() => 0) };
  let sentCount = 0;
  for (const p of projects) {
    if (p.status === 'borrador' || p.status === 'cancelado') continue;
    const i = months.indexOf(monthKey(quotedAt(p)));
    if (i < 0) continue;
    const f = figures(p, catalog);
    series.quoted[i] += f.total;
    if (i === 5) sentCount++;
    if (WON.includes(p.status)) { series.approved[i] += 1; series.sheets[i] += f.sheets; }
  }
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  for (const p of projects) {
    if (!p.deliveryDate || p.status === 'cancelado' || p.status === 'instalado') continue;
    const d = new Date(`${p.deliveryDate}T00:00:00`);
    const i = months.indexOf(monthKey(d));
    if (i >= 0) series.upcoming[i] += 1;
  }
  const upcoming = projects.filter((p) => p.deliveryDate && p.status !== 'cancelado' && p.status !== 'instalado' && new Date(`${p.deliveryDate}T00:00:00`).getTime() >= today).length;
  return { quoted: series.quoted[5], approved: series.approved[5], sentCount, sheets: series.sheets[5], upcoming, series, prevQuoted: series.quoted[4] };
}

/** cotizaciones enviadas que vencen en 2 días o menos (o ya vencieron) */
export function expiringQuotes(projects: Project[], validityDays: number, now = new Date()) {
  return projects
    .filter((p) => p.status === 'enviado')
    .map((p) => {
      const exp = new Date(quotedAt(p).getTime() + validityDays * 86400000);
      const days = Math.ceil((exp.getTime() - now.getTime()) / 86400000);
      return { p, days, exp };
    })
    .filter((x) => x.days <= 2)
    .sort((a, b) => a.days - b.days);
}

/** próximas entregas con fecha */
export function upcomingDeliveries(projects: Project[], now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return projects
    .filter((p) => p.deliveryDate && p.status !== 'cancelado' && p.status !== 'instalado')
    .map((p) => ({ p, date: new Date(`${p.deliveryDate}T00:00:00`) }))
    .filter((x) => x.date.getTime() >= today - 86400000 * 3)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

export function initials(name: string): string {
  const w = name.replace(/[·()]/g, ' ').split(/\s+/).filter((x) => x.length > 2);
  return ((w[0]?.[0] ?? name[0] ?? 'P') + (w[1]?.[0] ?? '')).toUpperCase();
}

const TINTS = ['#e0b07a', '#c7ccd2', '#8fb3ff', '#9be0bd', '#f5c542', '#f0a6c0', '#b8a6f0'];
export const tint = (id: string) => TINTS[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % TINTS.length];

export function timeAgo(iso: string, now = new Date()): string {
  const m = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (m < 2) return 'hace un momento';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  if (d === 1) return 'ayer';
  if (d < 7) return `hace ${d} días`;
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
}

/** "$18,4 M" para tarjetas pequeñas */
export function shortMoney(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M`;
  if (v >= 1000) return `$${Math.round(v / 1000).toLocaleString('es-CO')} mil`;
  return `$${Math.round(v).toLocaleString('es-CO')}`;
}
