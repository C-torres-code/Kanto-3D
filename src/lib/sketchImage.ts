// Prepara una foto o boceto para leerlo en el celular: escala de grises de unos 400 px
import { analyzeSketch, type SketchGrid } from '../engine';

export async function readSketch(dataUrl: string): Promise<SketchGrid | null> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const k = Math.min(1, 400 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const gray = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = (rgba[i * 4] * 299 + rgba[i * 4 + 1] * 587 + rgba[i * 4 + 2] * 114) / 1000;
  return analyzeSketch(gray, w, h);
}
