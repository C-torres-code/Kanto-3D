// Kanto 3D · Asistente de diseño con IA (Supabase Edge Function)
// Recibe la descripción del carpintero (y opcionalmente una foto o boceto) y devuelve
// una "ficha de diseño" que la app convierte en muebles con su motor de cálculo.
// La clave de la IA vive aquí como secreto: nunca llega al navegador.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const SCHEMA = {
  type: 'object',
  required: ['tipo', 'nombre', 'resumen', 'supuestos'],
  properties: {
    tipo: { type: 'string', enum: ['cocina', 'closet', 'muebles', 'personalizado'], description: 'cocina y closet usan el generador automático; "muebles" usa plantillas; "personalizado" reproduce un mueble específico (por ejemplo el de una foto o boceto) columna por columna' },
    nombre: { type: 'string', description: 'Nombre corto del proyecto, en español' },
    resumen: { type: 'string', description: 'Una o dos frases para el carpintero explicando el diseño propuesto' },
    supuestos: { type: 'array', items: { type: 'string' }, description: 'Medidas o decisiones que asumiste porque no estaban en la descripción' },
    cocina: {
      type: 'object',
      required: ['forma', 'paredA'],
      properties: {
        forma: { type: 'string', enum: ['lineal', 'L', 'U', 'paralela', 'isla'] },
        paredA: { type: 'number', description: 'Pared del fondo en mm' },
        paredB: { type: 'number', description: 'Pared derecha en mm (L y U)' },
        paredC: { type: 'number', description: 'Pared izquierda (U) o pared de enfrente (paralela), en mm' },
        fondoCocina: { type: 'number', description: 'Distancia de la pared A a la pared opuesta, en mm (paralela e isla)' },
        largoIsla: { type: 'number', description: 'mm' },
        alturaTecho: { type: 'number', description: 'mm' },
        nevera: { type: 'number', description: 'Ancho del espacio de nevera en mm; 0 = sin nevera' },
        torreHorno: { type: 'boolean' },
        alacenas: { type: 'string', enum: ['normal', 'vidrio', 'ninguno'] },
        alacenasHastaTecho: { type: 'boolean' },
        led: { type: 'boolean' },
      },
    },
    closet: {
      type: 'object',
      required: ['largo'],
      properties: {
        largo: { type: 'number', description: 'mm' },
        alto: { type: 'number', description: 'mm' },
        fondo: { type: 'number', description: 'mm' },
        puertas: { type: 'string', enum: ['batientes', 'abierto', 'corredizas'] },
        cajonera: { type: 'boolean' },
      },
    },
    muebles: {
      type: 'array',
      description: 'Solo si tipo = muebles. De izquierda a derecha.',
      items: {
        type: 'object',
        required: ['plantilla'],
        properties: {
          plantilla: { type: 'string', description: 'id de una plantilla de la lista' },
          ancho: { type: 'number' }, alto: { type: 'number' }, fondo: { type: 'number' },
          alturaPiso: { type: 'number', description: 'Altura desde el piso en mm (para muebles colgados)' },
        },
      },
    },
    personalizado: {
      type: 'array',
      description: 'Solo si tipo = personalizado. Muebles de izquierda a derecha, tal como se ven de frente.',
      items: {
        type: 'object',
        required: ['nombre', 'tipo', 'ancho', 'alto', 'fondo', 'columnas'],
        properties: {
          nombre: { type: 'string' },
          tipo: { type: 'string', enum: ['bajo', 'alto', 'torre', 'closet', 'libre'], description: 'bajo = de cocina con zócalo; alto = colgado; torre; closet; libre = otros' },
          ancho: { type: 'number', description: 'mm' }, alto: { type: 'number', description: 'mm' }, fondo: { type: 'number', description: 'mm' },
          zocalo: { type: 'number', description: 'alto del zócalo en mm (0 = sin zócalo)' },
          alturaPiso: { type: 'number', description: 'mm desde el piso (muebles colgados)' },
          corredizas: { type: 'number', description: 'número de hojas corredizas que tapan todo el frente (0 = no)' },
          meson: { type: 'boolean' },
          columnas: {
            type: 'array',
            description: 'De izquierda a derecha',
            items: {
              type: 'object',
              required: ['partes'],
              properties: {
                ancho: { type: 'number', description: 'Ancho libre interno en mm; omítelo para repartir automático' },
                partes: {
                  type: 'array',
                  description: 'De ABAJO hacia ARRIBA',
                  items: {
                    type: 'object',
                    required: ['tipo'],
                    properties: {
                      tipo: { type: 'string', enum: ['puertas', 'cajones', 'estantes', 'abierto', 'hueco', 'ciego'] },
                      cantidad: { type: 'number', description: 'puertas: 1 o 2; cajones: cuántos; estantes: cuántos' },
                      alto: { type: 'number', description: 'Alto libre en mm; omítelo para repartir automático' },
                      estantes: { type: 'number', description: 'Estantes detrás de las puertas' },
                      tubos: { type: 'number', description: 'Tubos de colgar (clósets)' },
                      vidrio: { type: 'boolean' },
                      apertura: { type: 'string', enum: ['lateral', 'arriba'] },
                      cajonesInternos: { type: 'number', description: 'Cajones internos detrás de las puertas' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    sinTiradores: { type: 'boolean' },
    colores: {
      type: 'object',
      properties: {
        cuerpo: { type: 'string', description: 'id de color de la lista' },
        frentes: { type: 'string', description: 'id de color para puertas y cajones' },
        alacenas: { type: 'string', description: 'id de color para las puertas de las alacenas (cocinas)' },
      },
    },
    meson: { type: 'string', enum: ['cuarzo-blanco', 'marmol-claro', 'marmol-negro', 'granito-gris', 'cemento', 'madera'] },
  },
};

const SYSTEM = `Eres el asistente de diseño de Kanto 3D, una app para carpinteros de Colombia que fabrican muebles en melamina.
Convierte lo que describe el carpintero en una ficha de diseño llamando a la herramienta crear_diseno.
Reglas:
- Todas las medidas en milímetros. "3,20" o "3.20 m" = 3200; "70 cm" = 700.
- Si falta una medida, usa medidas estándar de Colombia (techo 2400, muebles bajos 870 con zócalo, fondo 560, alacenas a 1450 del piso, clóset 2400 × 580) y anótalo en "supuestos".
- Cocinas: usa tipo "cocina". El generador ubica solo nevera, torre, lavaplatos, estufa, cajonero y alacenas. Elige la forma (lineal, L, U, paralela, isla) que pide el carpintero o la que mejor aproveche el espacio.
- En cocinas y baños, el cuerpo debe ser un color RH (resistente a la humedad) si hay uno disponible.
- Clósets y vestieres: tipo "closet".
- Otros muebles: tipo "muebles", eligiendo plantillas SOLO de la lista.
- Colores: usa SOLO ids de la lista de colores. Si pide un color que no existe, elige el más parecido y dilo en supuestos.
- Si recibes una ficha anterior y un pedido de cambio, devuelve la ficha completa con el cambio aplicado.
- Si hay una imagen:
  * Si es un BOCETO o FOTO de un mueble concreto (clóset, centro de TV, mueble de baño, cocina dibujada de frente…), usa tipo "personalizado" y reprodúcelo fiel: cuenta los cuerpos/columnas de izquierda a derecha y, en cada columna, las partes de abajo hacia arriba (puertas, cajones, estantes abiertos, colgaderos con tubo, maletero). Lee todas las cotas escritas; si una cota no está, estímala por proporción respecto a las que sí están.
  * Si es una FOTO DEL ESPACIO vacío con medidas, usa "cocina" o "closet" con esas medidas.
  * Describe en "resumen" lo que viste en la imagen (por ejemplo: "Vi un clóset de 3 cuerpos: colgadero, cajonera y entrepaños").
- Las indicaciones escritas por el carpintero (ancho total, alto, tipo) tienen prioridad sobre lo que estimes de la imagen.
- Escribe "resumen" y "supuestos" en español claro, como hablando con un carpintero.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    if (!apiKey) return json({ error: 'Falta configurar la clave de la IA (ANTHROPIC_API_KEY).' }, 500);

    // Solo carpinteros con sesión
    const userClient = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Inicia sesión para usar el asistente.' }, 401);

    // Límite diario por carpintero
    const admin = createClient(url, service);
    const limit = Number(Deno.env.get('AI_DAILY_LIMIT') ?? '40');
    const { data: used, error: usageError } = await admin.rpc('ai_use', { p_user: user.id, p_day: new Date().toISOString().slice(0, 10) });
    if (usageError) return json({ error: 'No se pudo registrar el uso. ¿Ejecutaste el SQL actualizado?' }, 500);
    if ((used as number) > limit) return json({ error: `Llegaste al límite de ${limit} diseños con IA por hoy.` }, 429);

    const body = await req.json();
    const text = String(body.text ?? '').slice(0, 2000);
    if (!text.trim() && !body.image) return json({ error: 'Escribe qué mueble quieres diseñar.' }, 400);
    const boards = (Array.isArray(body.boards) ? body.boards : []).slice(0, 200);
    const templates = (Array.isArray(body.templates) ? body.templates : []).slice(0, 100);

    const context = [
      'COLORES DISPONIBLES (id · nombre · marca · RH):',
      ...boards.map((b: { id: string; name: string; brand: string; rh: boolean }) => `- ${b.id} · ${b.name} · ${b.brand}${b.rh ? ' · RH' : ''}`),
      '',
      'PLANTILLAS DE MUEBLES (id · nombre · descripción):',
      ...templates.map((t: { id: string; name: string; description: string }) => `- ${t.id} · ${t.name} · ${t.description}`),
      '',
      body.previous ? `FICHA ANTERIOR:\n${JSON.stringify(body.previous).slice(0, 6000)}\n\nCAMBIO PEDIDO: ${text}` : `DESCRIPCIÓN DEL CARPINTERO: ${text}`,
    ].join('\n');

    const content: unknown[] = [];
    if (body.image?.data && String(body.image.data).length < 2_000_000) {
      content.push({ type: 'image', source: { type: 'base64', media_type: body.image.mediaType ?? 'image/jpeg', data: body.image.data } });
    }
    content.push({ type: 'text', text: context });

    const ai = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('AI_MODEL') ?? 'claude-sonnet-5-5',
        max_tokens: 2000,
        system: SYSTEM,
        tools: [{ name: 'crear_diseno', description: 'Crea la ficha de diseño del mueble o ambiente', input_schema: SCHEMA }],
        tool_choice: { type: 'tool', name: 'crear_diseno' },
        messages: [{ role: 'user', content }],
      }),
    });
    if (!ai.ok) {
      console.error('IA', ai.status, await ai.text());
      return json({ error: 'La IA no respondió. Inténtalo de nuevo en un momento.' }, 502);
    }
    const out = await ai.json();
    const tool = (out.content ?? []).find((c: { type: string }) => c.type === 'tool_use');
    if (!tool) return json({ error: 'La IA no pudo armar el diseño. Describe un poco más el mueble.' }, 422);
    return json({ spec: tool.input, remaining: Math.max(0, limit - (used as number)) });
  } catch (e) {
    console.error(e);
    return json({ error: 'Error inesperado del asistente.' }, 500);
  }
});
