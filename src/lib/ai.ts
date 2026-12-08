// Cliente del asistente de IA. Si la IA no está disponible, se usa el modo básico.
import { parseDescription, refineSpec, TEMPLATES, type Board, type DesignSpec } from '../engine';
import { supabase } from './supabase';

export interface AiAnswer { spec: DesignSpec; source: 'ia' | 'basico'; notice?: string; remaining?: number }

export async function designFromText(text: string, boards: Board[], opts: { previous?: DesignSpec; previousText?: string; image?: { mediaType: string; data: string }; loggedIn: boolean }): Promise<AiAnswer> {
  if (supabase && opts.loggedIn) {
    try {
      const { data, error } = await supabase.functions.invoke('disenar-ia', {
        body: {
          text,
          previous: opts.previous,
          image: opts.image,
          boards: boards.map((b) => ({ id: b.id, name: b.name, brand: b.brand, rh: b.rh })),
          templates: TEMPLATES.map((t) => ({ id: t.id, name: t.name, description: t.description })),
        },
      });
      if (error) {
        // el servidor responde con { error } en español
        let msg = '';
        try { msg = (await (error as { context?: Response }).context?.json())?.error ?? ''; } catch { /* sin detalle */ }
        throw new Error(msg || 'El asistente de IA no está disponible.');
      }
      if (data?.spec) return { spec: data.spec as DesignSpec, source: 'ia', remaining: data.remaining };
      throw new Error(data?.error ?? 'Respuesta vacía de la IA');
    } catch (e) {
      return { spec: basic(text, boards, opts.previous), source: 'basico', notice: `${e instanceof Error ? e.message : 'IA no disponible'} Usé el modo básico.` };
    }
  }
  const spec = basic(text, boards, opts.previous);
  return { spec, source: 'basico', notice: opts.image ? 'Las fotos y bocetos necesitan la IA conectada.' : undefined };
}

/** Reduce la foto para enviarla rápido (máx. 1280 px, JPEG) */
export async function imageToBase64(file: File): Promise<{ mediaType: string; data: string; preview: string }> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * k);
  cv.height = Math.round(bmp.height * k);
  cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
  const url = cv.toDataURL('image/jpeg', 0.82);
  // copia más liviana (900 px) para guardarla en el proyecto como referencia
  const k2 = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const small = document.createElement('canvas');
  small.width = Math.round(bmp.width * k2);
  small.height = Math.round(bmp.height * k2);
  small.getContext('2d')!.drawImage(bmp, 0, 0, small.width, small.height);
  return { mediaType: 'image/jpeg', data: url.split(',')[1], preview: small.toDataURL('image/jpeg', 0.72) };
}

function basic(text: string, boards: Board[], previous?: DesignSpec): DesignSpec {
  return previous ? refineSpec(previous, text, boards) : parseDescription(text, boards);
}
