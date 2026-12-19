# Dashboard: Crecimiento del Sistema Financiero Peruano (Formato CLA)

Dashboard ejecutivo construido en **Next.js (App Router) + TypeScript + Tailwind CSS + Recharts** con la identidad visual corporativa de **Los Andes (`reportes.losandes.pe`)**, conectado en vivo a **Supabase** sobre la tabla oficial SBS `public.raw_datos_sbs`.

## Vistas Principales
1. **Panorama del Sistema**: KPIs ejecutivos (Créditos Directos, Depósitos Totales, YoY/MoM/YTD, Market Share de la entidad foco y productividad por oficina), evolución temporal, crecimiento YoY por segmento y tabla ordenable con exportación CSV (UTF-8 BOM).
2. **Benchmarking Competitivo**: Comparativa de **CRAC LOS ANDES** (o cualquier entidad foco seleccionable) frente a sus pares del segmento o un grupo personalizado — trayectoria indexada Base 100 / YoY %, evolución de cuota de mercado y matriz Crecimiento YoY vs Productividad por Oficina.
3. **Fondeo y Dolarización**: Estructura de depósitos (Vista / Ahorro / Plazo), evolución de dolarización (% ME en créditos y depósitos) y ratio Créditos / Depósitos (LDR).
4. **Cobertura Geográfica**: Selector de **Nivel Geográfico** (**Departamental**, **Provincial** o **Distrital**) con mapa coroplético interactivo del Perú, zoom regional, radar White-Space, ranking por plaza y drill-down interactivo hasta el detalle de entidades competidoras.

## Configuración de Supabase
1. Ejecutar [supabase/migrations/001_dashboard_views.sql](supabase/migrations/001_dashboard_views.sql) en el **SQL Editor** de Supabase (crea los permisos de `service_role`, índices, 3 vistas materializadas y funciones RPC `get_sbs_catalog()` y `refresh_sbs_dashboard_views()`).
2. Cada vez que se cargue un nuevo mes de datos SBS en `public.raw_datos_sbs`, refrescar las vistas con:
   ```sql
   SELECT public.refresh_sbs_dashboard_views();
   ```

## Variables de Entorno
Copiar `.env.example` a `.env.local` (y configurarlas también en Vercel):
```bash
SUPABASE_URL=https://xzxjulvvrozxmvsixltp.supabase.co
SUPABASE_KEY=<tu_service_role_o_secret_key>
SBS_UNIT_MULTIPLIER=1000
```
> Las credenciales se consumen únicamente desde Server Components y Route Handlers (`/api/sbs/*`), nunca en el navegador.

## Desarrollo Local
```bash
npm install
npm run dev
```

## Despliegue en Cloudflare Workers (`@opennextjs/cloudflare`)
1. En **Cloudflare Dashboard → Workers & Pages → Create → Continue with GitHub**, conecta este repositorio (`main`).
2. Configura:
   - **Build command**: `npx opennextjs-cloudflare build`
   - **Deploy command**: `npx opennextjs-cloudflare deploy`
3. En **Settings → Variables and Secrets** del Worker (Runtime), agrega:
   - `SUPABASE_URL` (Text)
   - `SUPABASE_KEY` (**Secret / Encrypt**)
   - `SBS_UNIT_MULTIPLIER` = `1000` (Text)
4. También puedes probar o desplegar desde CLI:
   ```bash
   npm run preview:cf   # Vista previa local en el runtime de Cloudflare Workers
   npm run deploy:cf    # Build + despliegue directo con Wrangler
   ```
