import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

function shade(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amt)));
  return `#${c.getHexString()}`;
}

/** Textura de veta generada (sin descargar imágenes) */
export function woodTexture(hex: string): THREE.Texture {
  const key = hex.toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const w = 256;
  const h = 1024;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, w, h);
  let seed = 0;
  for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * w;
    const amp = 2 + rnd() * 10;
    const freq = 0.002 + rnd() * 0.01;
    const phase = rnd() * Math.PI * 2;
    ctx.strokeStyle = shade(hex, (rnd() - 0.6) * 0.16);
    ctx.globalAlpha = 0.25 + rnd() * 0.45;
    ctx.lineWidth = 0.6 + rnd() * 2.4;
    ctx.beginPath();
    for (let y = 0; y <= h; y += 8) {
      const xx = x + Math.sin(y * freq + phase) * amp;
      if (y === 0) ctx.moveTo(xx, y);
      else ctx.lineTo(xx, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/** Textura de mármol generada */
export function marbleTexture(hex: string): THREE.Texture {
  const key = `marble:${hex.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const s = 512;
  const cv = document.createElement('canvas');
  cv.width = s;
  cv.height = s;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, s, s);
  const dark = new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l < 0.4;
  let seed = 7;
  for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 14; i++) {
    ctx.strokeStyle = dark ? 'rgba(235,235,235,0.55)' : 'rgba(120,120,125,0.45)';
    ctx.lineWidth = 0.5 + rnd() * 2.2;
    ctx.beginPath();
    let x = rnd() * s;
    let y = 0;
    ctx.moveTo(x, y);
    while (y < s) {
      x += (rnd() - 0.5) * 40;
      y += 10 + rnd() * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cache.set(key, tex);
  return tex;
}
