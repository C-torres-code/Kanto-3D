// Íconos de línea de la interfaz (los de la barra del celular se rellenan cuando están activos)
type P = { size?: number; filled?: boolean; className?: string };

const svg = (d: string, { size = 20, filled = false, className }: P, strokeWidth = 2) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

export const IconHome = (p: P) => svg('M4 11 12 4l8 7v9h-5v-6H9v6H4z', p);
export const IconFolder = (p: P) => svg('M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z', p);
export const IconGrid = (p: P) => svg('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', p);
export const IconHeart = (p: P) => svg('M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z', p);
export const IconGear = (p: P) => svg('M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM19.4 13.5l1.6 1.2-1.8 3.1-1.9-.7a7 7 0 0 1-1.7 1l-.3 2H10.7l-.3-2a7 7 0 0 1-1.7-1l-1.9.7-1.8-3.1 1.6-1.2a7 7 0 0 1 0-2l-1.6-1.2 1.8-3.1 1.9.7a7 7 0 0 1 1.7-1l.3-2h3.6l.3 2a7 7 0 0 1 1.7 1l1.9-.7 1.8 3.1-1.6 1.2a7 7 0 0 1 0 2z', p);
export const IconPlus = (p: P) => svg('M12 5v14M5 12h14', p, 2.6);
export const IconSearch = (p: P) => svg('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5', p);
export const IconDownload = (p: P) => svg('M12 3v12M7 10l5 5 5-5M4 21h16', p);
export const IconArrow = (p: P) => svg('M5 12h14M13 6l6 6-6 6', p, 2.4);
export const IconCopy = (p: P) => svg('M9 9h11v11H9zM5 15H4V4h11v1', p);
export const IconTrash = (p: P) => svg('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', p);
export const IconCalendar = (p: P) => svg('M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', p);
export const IconSketch = (p: P) => svg('M4 20l4-1 11-11-3-3L5 16zM14 6l3 3', p);
export const IconSparkle = (p: P) => svg('M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6', p);
export const IconKitchen = (p: P) => svg('M3 5h18v5H3zM3 13h18v7H3zM12 13v7', p);
export const IconCloset = (p: P) => svg('M5 3h14v18H5zM12 3v18M9 11v2M15 11v2', p);
export const IconClock = (p: P) => svg('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', p);
export const IconTag = (p: P) => svg('M3 12V4h8l10 10-8 8zM7.5 7.5h.01', p);
export const IconSun = (p: P) => svg('M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4', p);
export const IconMoon = (p: P) => svg('M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z', p);
export const IconClose = (p: P) => svg('M6 6l12 12M18 6 6 18', p);
