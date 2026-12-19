-- ============================================================================
-- Migración 002: Higiene de entidades SBS, metadatos de vigencia y métricas
-- Same-Office (Mismas Oficinas vs Aperturas/Cierres)
-- ============================================================================

-- 1. Función determinística para normalizar nombres de entidades SBS
CREATE OR REPLACE FUNCTION public.normalize_sbs_empresa(raw_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
AS $$
  SELECT BTRIM(
    REGEXP_REPLACE(
      REGEXP_REPLACE(
        REPLACE(BTRIM(raw_name), 'S,A,', 'S.A.'),
        '\*+$',
        ''
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;

-- 2. Índice compuesto para consultas rápidas de descomposición por oficina
CREATE INDEX IF NOT EXISTS idx_raw_sbs_periodo_ofic
  ON public.raw_datos_sbs ("Periodo_Anio", "Periodo_Mes", "Codigo_Oficina");

-- 3. Recrear Vista Materializada: Resumen Nacional por Entidad y Periodo
DROP MATERIALIZED VIEW IF EXISTS public.mv_sbs_entidad_periodo CASCADE;

CREATE MATERIALIZED VIEW public.mv_sbs_entidad_periodo AS
SELECT
  "Periodo_Anio"::int AS periodo_anio,
  "Periodo_Mes"::int AS periodo_mes,
  ("Periodo_Anio"::int * 100 + "Periodo_Mes"::int) AS periodo_key,
  MAX(TRIM("Periodo_Mes_Nombre")) AS periodo_mes_nombre,
  TRIM("Tipo_Institucion") AS tipo_institucion,
  public.normalize_sbs_empresa("Empresa") AS empresa,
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
  public.normalize_sbs_empresa("Empresa");

CREATE UNIQUE INDEX idx_mv_sbs_entidad_periodo_pk
  ON public.mv_sbs_entidad_periodo (periodo_key, tipo_institucion, empresa);

CREATE INDEX idx_mv_sbs_entidad_periodo_tipo
  ON public.mv_sbs_entidad_periodo (tipo_institucion, periodo_key);

-- 4. Recrear Vista Materializada: Entidad x Periodo x Departamento
DROP MATERIALIZED VIEW IF EXISTS public.mv_sbs_entidad_periodo_depto CASCADE;

CREATE MATERIALIZED VIEW public.mv_sbs_entidad_periodo_depto AS
SELECT
  "Periodo_Anio"::int AS periodo_anio,
  "Periodo_Mes"::int AS periodo_mes,
  ("Periodo_Anio"::int * 100 + "Periodo_Mes"::int) AS periodo_key,
  MAX(TRIM("Periodo_Mes_Nombre")) AS periodo_mes_nombre,
  TRIM("Tipo_Institucion") AS tipo_institucion,
  public.normalize_sbs_empresa("Empresa") AS empresa,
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
  public.normalize_sbs_empresa("Empresa"),
  COALESCE(NULLIF(TRIM("Departamento"), ''), 'SIN ESPECIFICAR');

CREATE UNIQUE INDEX idx_mv_sbs_entidad_depto_pk
  ON public.mv_sbs_entidad_periodo_depto (periodo_key, tipo_institucion, empresa, departamento);

CREATE INDEX idx_mv_sbs_entidad_depto_geo
  ON public.mv_sbs_entidad_periodo_depto (departamento, periodo_key);

-- 5. Recrear Vista Materializada: Detalle Geográfico (Departamento -> Provincia -> Distrito)
DROP MATERIALIZED VIEW IF EXISTS public.mv_sbs_geo_detalle CASCADE;

CREATE MATERIALIZED VIEW public.mv_sbs_geo_detalle AS
SELECT
  "Periodo_Anio"::int AS periodo_anio,
  "Periodo_Mes"::int AS periodo_mes,
  ("Periodo_Anio"::int * 100 + "Periodo_Mes"::int) AS periodo_key,
  TRIM("Tipo_Institucion") AS tipo_institucion,
  public.normalize_sbs_empresa("Empresa") AS empresa,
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
  public.normalize_sbs_empresa("Empresa"),
  COALESCE(NULLIF(TRIM("Departamento"), ''), 'SIN ESPECIFICAR'),
  COALESCE(NULLIF(TRIM("Provincia"), ''), 'SIN ESPECIFICAR'),
  COALESCE(NULLIF(TRIM("Distrito"), ''), 'SIN ESPECIFICAR');

CREATE UNIQUE INDEX idx_mv_sbs_geo_detalle_pk
  ON public.mv_sbs_geo_detalle (periodo_key, tipo_institucion, empresa, departamento, provincia, distrito);

CREATE INDEX idx_mv_sbs_geo_detalle_lookup
  ON public.mv_sbs_geo_detalle (periodo_key, departamento, provincia);

-- 6. Catálogo enriquecido con vigencia de entidades (first/last periodo e is_active_latest)
CREATE OR REPLACE FUNCTION public.get_sbs_catalog()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH latest AS (
    SELECT MAX(periodo_key) AS max_pk FROM public.mv_sbs_entidad_periodo
  ),
  emp_meta AS (
    SELECT
      empresa,
      -- Último tipo_institucion conocido de la entidad
      (ARRAY_AGG(tipo_institucion ORDER BY periodo_key DESC))[1] AS tipo_institucion,
      MIN(periodo_key) AS first_periodo_key,
      MAX(periodo_key) AS last_periodo_key
    FROM public.mv_sbs_entidad_periodo
    GROUP BY empresa
  )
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
          'tipo_institucion', e.tipo_institucion,
          'first_periodo_key', e.first_periodo_key,
          'last_periodo_key', e.last_periodo_key,
          'is_active_latest', (e.last_periodo_key = l.max_pk)
        ) ORDER BY (e.last_periodo_key = l.max_pk) DESC, e.empresa ASC
      )
      FROM emp_meta e
      CROSS JOIN latest l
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

-- 7. RPC: Descomposición Same-Office (Mismas Oficinas vs Aperturas vs Cierres)
CREATE OR REPLACE FUNCTION public.get_empresa_same_office_decomposition(
  p_empresa text,
  p_periodo_key int,
  p_base_key int,
  p_departamento text DEFAULT 'ALL'
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH raw_filtered AS (
    SELECT
      ("Periodo_Anio"::int * 100 + "Periodo_Mes"::int) AS pk,
      COALESCE(NULLIF(TRIM("Codigo_Oficina"), ''), 'SIN_COD') AS cod_oficina,
      SUM(COALESCE("Total_Creditos_Directos", 0))::numeric(20,2) AS cred_total,
      SUM(COALESCE("Creditos_Directos_MN", 0))::numeric(20,2) AS cred_mn,
      SUM(COALESCE("Creditos_Directos_ME", 0))::numeric(20,2) AS cred_me,
      SUM(COALESCE("Total_Depositos", 0))::numeric(20,2) AS dep_total,
      SUM(
        COALESCE("Depositos_Vista_MN", 0)
        + COALESCE("Depositos_Ahorro_MN", 0)
        + COALESCE("Depositos_Plazo_MN", 0)
      )::numeric(20,2) AS dep_mn,
      SUM(
        COALESCE("Depositos_Vista_ME", 0)
        + COALESCE("Depositos_Ahorro_ME", 0)
        + COALESCE("Depositos_Plazo_ME", 0)
      )::numeric(20,2) AS dep_me
    FROM public.raw_datos_sbs
    WHERE public.normalize_sbs_empresa("Empresa") = p_empresa
      AND (
        ("Periodo_Anio" = p_periodo_key / 100 AND "Periodo_Mes" = p_periodo_key % 100)
        OR ("Periodo_Anio" = p_base_key / 100 AND "Periodo_Mes" = p_base_key % 100)
      )
      AND (
        p_departamento = 'ALL'
        OR COALESCE(NULLIF(TRIM("Departamento"), ''), 'SIN ESPECIFICAR') = p_departamento
      )
    GROUP BY 1, 2
  ),
  cur_ofic AS (SELECT * FROM raw_filtered WHERE pk = p_periodo_key),
  base_ofic AS (SELECT * FROM raw_filtered WHERE pk = p_base_key),
  joined AS (
    SELECT
      COALESCE(c.cod_oficina, b.cod_oficina) AS cod_oficina,
      (c.cod_oficina IS NOT NULL) AS in_cur,
      (b.cod_oficina IS NOT NULL) AS in_base,
      COALESCE(c.cred_total, 0) AS cur_cred_total,
      COALESCE(c.cred_mn, 0) AS cur_cred_mn,
      COALESCE(c.cred_me, 0) AS cur_cred_me,
      COALESCE(c.dep_total, 0) AS cur_dep_total,
      COALESCE(c.dep_mn, 0) AS cur_dep_mn,
      COALESCE(c.dep_me, 0) AS cur_dep_me,
      COALESCE(b.cred_total, 0) AS base_cred_total,
      COALESCE(b.cred_mn, 0) AS base_cred_mn,
      COALESCE(b.cred_me, 0) AS base_cred_me,
      COALESCE(b.dep_total, 0) AS base_dep_total,
      COALESCE(b.dep_mn, 0) AS base_dep_mn,
      COALESCE(b.dep_me, 0) AS base_dep_me
    FROM cur_ofic c
    FULL OUTER JOIN base_ofic b ON c.cod_oficina = b.cod_oficina
  )
  SELECT jsonb_build_object(
    'sameOfficesCount', COALESCE(COUNT(*) FILTER (WHERE in_cur AND in_base), 0),
    'newOfficesCount', COALESCE(COUNT(*) FILTER (WHERE in_cur AND NOT in_base), 0),
    'closedOfficesCount', COALESCE(COUNT(*) FILTER (WHERE NOT in_cur AND in_base), 0),
    'sameCur', jsonb_build_object(
      'credTotal', COALESCE(SUM(cur_cred_total) FILTER (WHERE in_cur AND in_base), 0),
      'credMn', COALESCE(SUM(cur_cred_mn) FILTER (WHERE in_cur AND in_base), 0),
      'credMe', COALESCE(SUM(cur_cred_me) FILTER (WHERE in_cur AND in_base), 0),
      'depTotal', COALESCE(SUM(cur_dep_total) FILTER (WHERE in_cur AND in_base), 0),
      'depMn', COALESCE(SUM(cur_dep_mn) FILTER (WHERE in_cur AND in_base), 0),
      'depMe', COALESCE(SUM(cur_dep_me) FILTER (WHERE in_cur AND in_base), 0)
    ),
    'sameBase', jsonb_build_object(
      'credTotal', COALESCE(SUM(base_cred_total) FILTER (WHERE in_cur AND in_base), 0),
      'credMn', COALESCE(SUM(base_cred_mn) FILTER (WHERE in_cur AND in_base), 0),
      'credMe', COALESCE(SUM(base_cred_me) FILTER (WHERE in_cur AND in_base), 0),
      'depTotal', COALESCE(SUM(base_dep_total) FILTER (WHERE in_cur AND in_base), 0),
      'depMn', COALESCE(SUM(base_dep_mn) FILTER (WHERE in_cur AND in_base), 0),
      'depMe', COALESCE(SUM(base_dep_me) FILTER (WHERE in_cur AND in_base), 0)
    ),
    'newCur', jsonb_build_object(
      'credTotal', COALESCE(SUM(cur_cred_total) FILTER (WHERE in_cur AND NOT in_base), 0),
      'credMn', COALESCE(SUM(cur_cred_mn) FILTER (WHERE in_cur AND NOT in_base), 0),
      'credMe', COALESCE(SUM(cur_cred_me) FILTER (WHERE in_cur AND NOT in_base), 0),
      'depTotal', COALESCE(SUM(cur_dep_total) FILTER (WHERE in_cur AND NOT in_base), 0),
      'depMn', COALESCE(SUM(cur_dep_mn) FILTER (WHERE in_cur AND NOT in_base), 0),
      'depMe', COALESCE(SUM(cur_dep_me) FILTER (WHERE in_cur AND NOT in_base), 0)
    ),
    'closedBase', jsonb_build_object(
      'credTotal', COALESCE(SUM(base_cred_total) FILTER (WHERE NOT in_cur AND in_base), 0),
      'credMn', COALESCE(SUM(base_cred_mn) FILTER (WHERE NOT in_cur AND in_base), 0),
      'credMe', COALESCE(SUM(base_cred_me) FILTER (WHERE NOT in_cur AND in_base), 0),
      'depTotal', COALESCE(SUM(base_dep_total) FILTER (WHERE NOT in_cur AND in_base), 0),
      'depMn', COALESCE(SUM(base_dep_mn) FILTER (WHERE NOT in_cur AND in_base), 0),
      'depMe', COALESCE(SUM(base_dep_me) FILTER (WHERE NOT in_cur AND in_base), 0)
    )
  )
  FROM joined;
$$;

-- 8. Permisos exclusivos para service_role
REVOKE ALL ON public.mv_sbs_entidad_periodo FROM anon, authenticated;
REVOKE ALL ON public.mv_sbs_entidad_periodo_depto FROM anon, authenticated;
REVOKE ALL ON public.mv_sbs_geo_detalle FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.get_sbs_catalog() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_empresa_same_office_decomposition(text, int, int, text) FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.mv_sbs_entidad_periodo TO service_role;
GRANT SELECT ON public.mv_sbs_entidad_periodo_depto TO service_role;
GRANT SELECT ON public.mv_sbs_geo_detalle TO service_role;
GRANT EXECUTE ON FUNCTION public.get_sbs_catalog() TO service_role;
GRANT EXECUTE ON FUNCTION public.get_empresa_same_office_decomposition(text, int, int, text) TO service_role;

NOTIFY pgrst, 'reload schema';
