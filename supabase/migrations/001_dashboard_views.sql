-- ============================================================================
-- Migración 001: Permisos, índices y vistas materializadas para el Dashboard
-- del Crecimiento del Sistema Financiero Peruano (SBS - Formato CLA)
-- ============================================================================
-- Ejecutar una vez en el SQL Editor de Supabase.
-- Todas las vistas se exponen únicamente a `service_role` (consumidas desde
-- Server Components / API Routes de Next.js, sin exponer datos crudos al cliente).
-- ============================================================================

-- 1. Permisos base de lectura para service_role sobre la tabla origen
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT ON public.raw_datos_sbs TO service_role;

-- 2. Índices de soporte sobre public.raw_datos_sbs
CREATE INDEX IF NOT EXISTS idx_raw_sbs_periodo
  ON public.raw_datos_sbs ("Periodo_Anio", "Periodo_Mes");

CREATE INDEX IF NOT EXISTS idx_raw_sbs_tipo_empresa
  ON public.raw_datos_sbs ("Tipo_Institucion", "Empresa");

CREATE INDEX IF NOT EXISTS idx_raw_sbs_geo
  ON public.raw_datos_sbs ("Departamento", "Provincia", "Distrito");

-- 3. Vista Materializada: Resumen Nacional por Entidad y Periodo
--    Usada en Panorama del Sistema, Benchmarking Competitivo y Fondeo/Dolarización
DROP MATERIALIZED VIEW IF EXISTS public.mv_sbs_entidad_periodo CASCADE;

CREATE MATERIALIZED VIEW public.mv_sbs_entidad_periodo AS
SELECT
  "Periodo_Anio"::int AS periodo_anio,
  "Periodo_Mes"::int AS periodo_mes,
  ("Periodo_Anio"::int * 100 + "Periodo_Mes"::int) AS periodo_key,
  MAX(TRIM("Periodo_Mes_Nombre")) AS periodo_mes_nombre,
  TRIM("Tipo_Institucion") AS tipo_institucion,
  TRIM("Empresa") AS empresa,
  COUNT(DISTINCT NULLIF(TRIM("Codigo_Oficina"), ''))::int AS num_oficinas,
  COUNT(*)::int AS num_registros,
  SUM(COALESCE("Depositos_Vista_MN", 0))::numeric(20,2) AS depositos_vista_mn,
  SUM(COALESCE("Depositos_Vista_ME", 0))::numeric(20,2) AS depositos_vista_me,
  SUM(COALESCE("Depositos_Vista_Total", 0))::numeric(20,2) AS depositos_vista_total,
  SUM(COALESCE("Depositos_Ahorro_MN", 0))::numeric(20,2) AS depositos_ahorro_mn,
  SUM(COALESCE("Depositos_Ahorro_ME", 0))::numeric(20,2) AS depositos_ahorro_me,
  SUM(COALESCE("Depositos_Ahorro_Total", 0))::numeric(20,2) AS depositos_ahorro_total,
  SUM(COALESCE("Depositos_Plazo_MN", 0))::numeric(20,2) AS depositos_plazo_mn,
  SUM(COALESCE("Depositos_Plazo_ME", 0))::numeric(20,2) AS depositos_plazo_me,
  SUM(COALESCE("Depositos_Plazo_Total", 0))::numeric(20,2) AS depositos_plazo_total,
  SUM(
    COALESCE("Depositos_Vista_MN", 0)
    + COALESCE("Depositos_Ahorro_MN", 0)
    + COALESCE("Depositos_Plazo_MN", 0)
  )::numeric(20,2) AS total_depositos_mn,
  SUM(
    COALESCE("Depositos_Vista_ME", 0)
    + COALESCE("Depositos_Ahorro_ME", 0)
    + COALESCE("Depositos_Plazo_ME", 0)
  )::numeric(20,2) AS total_depositos_me,
  SUM(COALESCE("Total_Depositos", 0))::numeric(20,2) AS total_depositos,
  SUM(COALESCE("Creditos_Directos_MN", 0))::numeric(20,2) AS creditos_directos_mn,
  SUM(COALESCE("Creditos_Directos_ME", 0))::numeric(20,2) AS creditos_directos_me,
  SUM(COALESCE("Total_Creditos_Directos", 0))::numeric(20,2) AS total_creditos_directos
FROM public.raw_datos_sbs
WHERE "Periodo_Anio" IS NOT NULL
  AND "Periodo_Mes" IS NOT NULL
  AND "Empresa" IS NOT NULL
GROUP BY
  "Periodo_Anio",
  "Periodo_Mes",
  TRIM("Tipo_Institucion"),
  TRIM("Empresa");

CREATE UNIQUE INDEX idx_mv_sbs_entidad_periodo_pk
  ON public.mv_sbs_entidad_periodo (periodo_key, tipo_institucion, empresa);

CREATE INDEX idx_mv_sbs_entidad_periodo_tipo
  ON public.mv_sbs_entidad_periodo (tipo_institucion, periodo_key);

-- 4. Vista Materializada: Entidad x Periodo x Departamento
--    Soporta el filtro global de Departamento y el Mapa Coroplético del Perú
DROP MATERIALIZED VIEW IF EXISTS public.mv_sbs_entidad_periodo_depto CASCADE;

CREATE MATERIALIZED VIEW public.mv_sbs_entidad_periodo_depto AS
SELECT
  "Periodo_Anio"::int AS periodo_anio,
  "Periodo_Mes"::int AS periodo_mes,
  ("Periodo_Anio"::int * 100 + "Periodo_Mes"::int) AS periodo_key,
  MAX(TRIM("Periodo_Mes_Nombre")) AS periodo_mes_nombre,
  TRIM("Tipo_Institucion") AS tipo_institucion,
  TRIM("Empresa") AS empresa,
  COALESCE(NULLIF(TRIM("Departamento"), ''), 'SIN ESPECIFICAR') AS departamento,
  COUNT(DISTINCT NULLIF(TRIM("Codigo_Oficina"), ''))::int AS num_oficinas,
  COUNT(*)::int AS num_registros,
  SUM(COALESCE("Depositos_Vista_MN", 0))::numeric(20,2) AS depositos_vista_mn,
  SUM(COALESCE("Depositos_Vista_ME", 0))::numeric(20,2) AS depositos_vista_me,
  SUM(COALESCE("Depositos_Vista_Total", 0))::numeric(20,2) AS depositos_vista_total,
  SUM(COALESCE("Depositos_Ahorro_MN", 0))::numeric(20,2) AS depositos_ahorro_mn,
  SUM(COALESCE("Depositos_Ahorro_ME", 0))::numeric(20,2) AS depositos_ahorro_me,
  SUM(COALESCE("Depositos_Ahorro_Total", 0))::numeric(20,2) AS depositos_ahorro_total,
  SUM(COALESCE("Depositos_Plazo_MN", 0))::numeric(20,2) AS depositos_plazo_mn,
  SUM(COALESCE("Depositos_Plazo_ME", 0))::numeric(20,2) AS depositos_plazo_me,
  SUM(COALESCE("Depositos_Plazo_Total", 0))::numeric(20,2) AS depositos_plazo_total,
  SUM(
    COALESCE("Depositos_Vista_MN", 0)
    + COALESCE("Depositos_Ahorro_MN", 0)
    + COALESCE("Depositos_Plazo_MN", 0)
  )::numeric(20,2) AS total_depositos_mn,
  SUM(
    COALESCE("Depositos_Vista_ME", 0)
    + COALESCE("Depositos_Ahorro_ME", 0)
    + COALESCE("Depositos_Plazo_ME", 0)
  )::numeric(20,2) AS total_depositos_me,
  SUM(COALESCE("Total_Depositos", 0))::numeric(20,2) AS total_depositos,
  SUM(COALESCE("Creditos_Directos_MN", 0))::numeric(20,2) AS creditos_directos_mn,
  SUM(COALESCE("Creditos_Directos_ME", 0))::numeric(20,2) AS creditos_directos_me,
  SUM(COALESCE("Total_Creditos_Directos", 0))::numeric(20,2) AS total_creditos_directos
FROM public.raw_datos_sbs
WHERE "Periodo_Anio" IS NOT NULL
  AND "Periodo_Mes" IS NOT NULL
  AND "Empresa" IS NOT NULL
GROUP BY
  "Periodo_Anio",
  "Periodo_Mes",
  TRIM("Tipo_Institucion"),
  TRIM("Empresa"),
  COALESCE(NULLIF(TRIM("Departamento"), ''), 'SIN ESPECIFICAR');

CREATE UNIQUE INDEX idx_mv_sbs_entidad_depto_pk
  ON public.mv_sbs_entidad_periodo_depto (periodo_key, tipo_institucion, empresa, departamento);

CREATE INDEX idx_mv_sbs_entidad_depto_geo
  ON public.mv_sbs_entidad_periodo_depto (departamento, periodo_key);

-- 5. Vista Materializada: Detalle Geográfico (Departamento -> Provincia -> Distrito)
--    Usada en el drill-down de la pestaña Cobertura Geográfica
DROP MATERIALIZED VIEW IF EXISTS public.mv_sbs_geo_detalle CASCADE;

CREATE MATERIALIZED VIEW public.mv_sbs_geo_detalle AS
SELECT
  "Periodo_Anio"::int AS periodo_anio,
  "Periodo_Mes"::int AS periodo_mes,
  ("Periodo_Anio"::int * 100 + "Periodo_Mes"::int) AS periodo_key,
  TRIM("Tipo_Institucion") AS tipo_institucion,
  TRIM("Empresa") AS empresa,
  COALESCE(NULLIF(TRIM("Departamento"), ''), 'SIN ESPECIFICAR') AS departamento,
  COALESCE(NULLIF(TRIM("Provincia"), ''), 'SIN ESPECIFICAR') AS provincia,
  COALESCE(NULLIF(TRIM("Distrito"), ''), 'SIN ESPECIFICAR') AS distrito,
  COUNT(DISTINCT NULLIF(TRIM("Codigo_Oficina"), ''))::int AS num_oficinas,
  SUM(
    COALESCE("Depositos_Vista_MN", 0)
    + COALESCE("Depositos_Ahorro_MN", 0)
    + COALESCE("Depositos_Plazo_MN", 0)
  )::numeric(20,2) AS total_depositos_mn,
  SUM(
    COALESCE("Depositos_Vista_ME", 0)
    + COALESCE("Depositos_Ahorro_ME", 0)
    + COALESCE("Depositos_Plazo_ME", 0)
  )::numeric(20,2) AS total_depositos_me,
  SUM(COALESCE("Total_Depositos", 0))::numeric(20,2) AS total_depositos,
  SUM(COALESCE("Creditos_Directos_MN", 0))::numeric(20,2) AS creditos_directos_mn,
  SUM(COALESCE("Creditos_Directos_ME", 0))::numeric(20,2) AS creditos_directos_me,
  SUM(COALESCE("Total_Creditos_Directos", 0))::numeric(20,2) AS total_creditos_directos
FROM public.raw_datos_sbs
WHERE "Periodo_Anio" IS NOT NULL
  AND "Periodo_Mes" IS NOT NULL
  AND "Empresa" IS NOT NULL
GROUP BY
  "Periodo_Anio",
  "Periodo_Mes",
  TRIM("Tipo_Institucion"),
  TRIM("Empresa"),
  COALESCE(NULLIF(TRIM("Departamento"), ''), 'SIN ESPECIFICAR'),
  COALESCE(NULLIF(TRIM("Provincia"), ''), 'SIN ESPECIFICAR'),
  COALESCE(NULLIF(TRIM("Distrito"), ''), 'SIN ESPECIFICAR');

CREATE UNIQUE INDEX idx_mv_sbs_geo_detalle_pk
  ON public.mv_sbs_geo_detalle (periodo_key, tipo_institucion, empresa, departamento, provincia, distrito);

CREATE INDEX idx_mv_sbs_geo_detalle_lookup
  ON public.mv_sbs_geo_detalle (periodo_key, departamento, provincia);

-- 6. Función RPC para obtener catálogos de filtros al instante
CREATE OR REPLACE FUNCTION public.get_sbs_catalog()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'periodos', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'periodo_key', p.periodo_key,
          'periodo_anio', p.periodo_anio,
          'periodo_mes', p.periodo_mes,
          'periodo_mes_nombre', p.periodo_mes_nombre
        ) ORDER BY p.periodo_key DESC
      )
      FROM (
        SELECT DISTINCT periodo_key, periodo_anio, periodo_mes, periodo_mes_nombre
        FROM public.mv_sbs_entidad_periodo
      ) p
    ), '[]'::jsonb),
    'tipos_institucion', COALESCE((
      SELECT jsonb_agg(t.tipo_institucion ORDER BY t.tipo_institucion)
      FROM (
        SELECT DISTINCT tipo_institucion
        FROM public.mv_sbs_entidad_periodo
        WHERE tipo_institucion IS NOT NULL
      ) t
    ), '[]'::jsonb),
    'empresas', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'empresa', e.empresa,
          'tipo_institucion', e.tipo_institucion
        ) ORDER BY e.empresa
      )
      FROM (
        SELECT DISTINCT empresa, tipo_institucion
        FROM public.mv_sbs_entidad_periodo
      ) e
    ), '[]'::jsonb),
    'departamentos', COALESCE((
      SELECT jsonb_agg(d.departamento ORDER BY d.departamento)
      FROM (
        SELECT DISTINCT departamento
        FROM public.mv_sbs_entidad_periodo_depto
        WHERE departamento IS NOT NULL
      ) d
    ), '[]'::jsonb)
  );
$$;

-- 7. Función RPC para refrescar vistas al cargar un nuevo mes SBS
CREATE OR REPLACE FUNCTION public.refresh_sbs_dashboard_views()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_sbs_entidad_periodo;
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_sbs_entidad_periodo_depto;
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_sbs_geo_detalle;
  RETURN 'Vistas SBS actualizadas correctamente';
END;
$$;

-- 8. Permisos exclusivos para service_role (y revocar acceso público no deseado)
REVOKE ALL ON public.mv_sbs_entidad_periodo FROM anon, authenticated;
REVOKE ALL ON public.mv_sbs_entidad_periodo_depto FROM anon, authenticated;
REVOKE ALL ON public.mv_sbs_geo_detalle FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.get_sbs_catalog() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refresh_sbs_dashboard_views() FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.mv_sbs_entidad_periodo TO service_role;
GRANT SELECT ON public.mv_sbs_entidad_periodo_depto TO service_role;
GRANT SELECT ON public.mv_sbs_geo_detalle TO service_role;
GRANT EXECUTE ON FUNCTION public.get_sbs_catalog() TO service_role;
GRANT EXECUTE ON FUNCTION public.refresh_sbs_dashboard_views() TO service_role;

-- Recargar caché del esquema en PostgREST
NOTIFY pgrst, 'reload schema';
