// Logo Kanto 3D (opción B: K hecha de tableros con cubrecanto naranja)
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" aria-hidden>
      <rect x="0" y="0" width="128" height="128" rx="28" fill="#1F2A30" />
      <rect x="30" y="24" width="20" height="80" rx="3" fill="#E9C9A0" />
      <rect x="30" y="24" width="5" height="80" fill="#F26B1D" />
      <polygon points="56,64 88,24 106,24 74,64" fill="#C8935A" />
      <polygon points="56,64 74,64 106,104 88,104" fill="#E9C9A0" />
      <polygon points="88,24 106,24 104,28 86,28" fill="#F26B1D" />
    </svg>
  );
}

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <div className="row" style={{ gap: 10 }}>
      <LogoMark size={size} />
      <span style={{ fontFamily: 'var(--display)', fontWeight: 800, fontSize: size * 0.72, letterSpacing: '-0.03em' }}>
        kanto<span style={{ color: 'var(--accent)' }}>3D</span>
      </span>
    </div>
  );
}
