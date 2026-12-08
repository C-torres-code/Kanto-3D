# Kanto 3D — guía rápida

## 1. Abrir la app en tu computador
1. Abre la carpeta `D:\Proyectos con Tavo\RH 3D\kanto-3d`.
2. En la barra de dirección de la carpeta escribe `cmd` y presiona Enter.
3. Instala lo nuevo (cada vez que te avise que hay librerías nuevas):

   ```
   npm install
   ```

4. Abre la app:

   ```
   npm run dev
   ```

5. Entra a http://localhost:5173

Sin la nube configurada, la app funciona igual en "Modo local" (los datos quedan en ese navegador).

## 2. Conectar la nube (Supabase), una sola vez
1. Entra a https://supabase.com → **New project**. Nombre: `kanto-3d`. Región: la más cercana (por ejemplo *East US* o *São Paulo*). Guarda la contraseña de la base de datos en un lugar seguro.
2. Cuando el proyecto esté listo, ve a **SQL Editor → New query**, pega todo el archivo `supabase/schema.sql` y presiona **Run**. Debe decir *Success*.
3. Ve a **Authentication → URL Configuration** y en **Site URL** escribe `http://localhost:5173` (cuando publiquemos la app, la cambiamos por la dirección real).
4. Para probar más rápido: **Authentication → Sign In / Providers → Email** y desactiva **Confirm email**. Antes de lanzar al público lo volvemos a activar.
5. Ve a **Project Settings → API** (o **API Keys**) y copia:
   - **Project URL**
   - La clave **anon public** (o **publishable**). **Nunca** uses la clave *service_role / secret*.
6. En la carpeta `kanto-3d`, copia el archivo `.env.example`, renombra la copia a `.env.local` y pega los dos datos:

   ```
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu-clave-anon
   ```

7. Cierra la app (`Ctrl + C`) y ábrela otra vez con `npm run dev`. Arriba a la derecha aparecerá **Iniciar sesión**.

## 3. Probar el enlace para el cliente
1. Inicia sesión (o crea tu cuenta) dentro de la app.
2. Abre un proyecto → pestaña **Presupuesto** → **Enlace 3D cliente** → elige colores alternativos → **Crear enlace**.
3. Toca **Ver como cliente**: verás lo que ve tu cliente. Si lo apruebas desde ahí, al volver a la app del taller aparecerá "✅ … aprobó el presupuesto".

> La realidad aumentada con la cámara necesita una dirección segura (https). En tu computador funciona el visor; en el celular funcionará cuando publiquemos la app en internet (Vercel).

## 4. Conectar el asistente de IA (una sola vez)
Sin esto, el asistente funciona en **modo básico** (entiende descripciones sencillas). Con la IA entiende cualquier descripción, pedidos de cambio y fotos de bocetos.

1. Crea tu clave en https://console.anthropic.com → **API Keys** → **Create Key** (hay que cargar saldo; cada diseño cuesta muy poco). Cópiala: empieza por `sk-ant-`.
2. En Supabase → **SQL Editor**, vuelve a ejecutar todo `supabase/schema.sql` (ahora crea el contador de uso diario).
3. En Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**. Nombre: `disenar-ia`. Borra el ejemplo, pega todo el archivo `supabase/functions/disenar-ia/index.ts` y presiona **Deploy**. Deja activado **Verify JWT**.
4. En **Edge Functions → Secrets** agrega:
   - `ANTHROPIC_API_KEY` = tu clave (**nunca** la pongas en `.env.local` ni en la app).
   - Opcional: `AI_DAILY_LIMIT` = diseños con IA por carpintero al día (40 si no lo pones).
5. En la app: inicia sesión → **＋ Agregar** → **✨ Asistente IA**. El diseño mostrará la etiqueta "✨ IA".

## 5. Publicar la app en internet (Vercel)
Una sola vez:
1. **Subir el código a GitHub** con GitHub Desktop (https://desktop.github.com):
   - *File → Add local repository* → elige la carpeta `kanto-3d` → te dirá que no es un repositorio: toca **create a repository**.
   - Nombre: `kanto-3d`. Toca **Create repository**, luego **Publish repository** y deja marcado **Keep this code private**.
   - No se suben `node_modules` ni `.env.local` (están en `.gitignore`): tus claves no quedan en GitHub.
2. **Vercel** → **Add New… → Project** → importa `kanto-3d`. Vercel detecta **Vite** solo.
   - Abre **Environment Variables** y agrega las mismas dos de tu `.env.local`: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
   - Toca **Deploy**. En 1-2 minutos te da la dirección, por ejemplo `https://kanto-3d.vercel.app`.
3. **Supabase** → **Authentication → URL Configuration**:
   - **Site URL**: la dirección de Vercel.
   - **Redirect URLs**: agrega `https://kanto-3d.vercel.app/**` y deja también `http://localhost:5173/**`.
4. Abre la dirección en el celular → menú del navegador → **Agregar a pantalla de inicio**. Ahí ya funcionan la realidad aumentada y el enlace para el cliente.

Cada vez que haya cambios: en GitHub Desktop escribe un resumen, toca **Commit to main** y luego **Push origin**. Vercel publica la nueva versión solo.

## Comandos útiles
- `npm test` → revisa los cálculos (despiece, corte, presupuesto, nube y privacidad del enlace).
- `npm run build` → prepara la versión para publicar.
- `npm run typecheck` → revisa el código.

## Estructura
- `src/engine/` → motor: piezas, cantos, herrajes, optimizador de corte y presupuesto.
- `src/components/` → visor 3D, realidad aumentada, despiece, plano de corte, presupuesto, enlace del cliente.
- `src/pages/` → Proyectos, Editor, Mis precios y taller, Página del cliente.
- `src/lib/` → nube (Supabase), WhatsApp, enlace del cliente.
- `supabase/schema.sql` → base de datos y reglas de seguridad.
- `public/` → íconos y archivos para instalar la app en el celular.
