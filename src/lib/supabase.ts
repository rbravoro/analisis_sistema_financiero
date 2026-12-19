import {
  EmpresaMarketRawRow,
  EmpresaMercadosPayload,
  MarketLevel,
  MultiCurrencyAmount,
  PeriodTripleAmounts,
  SameOfficeDecomposition,
  SbsCatalog,
  SbsEntidadDeptoRow,
  SbsEntidadPeriodoRow,
  SbsGeoDetalleRow,
} from '@/types/sbs';

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      'Faltan variables de entorno SUPABASE_URL y/o SUPABASE_KEY en el servidor Next.js.'
    );
  }
  return { url: url.replace(/\/$/, ''), key };
}

async function supabaseFetch<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; revalidate?: number } = {}
): Promise<T> {
  const { url, key } = getSupabaseConfig();
  const { method = 'GET', body, revalidate = 300 } = options;

  const res = await fetch(`${url}${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    next: { revalidate },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Supabase API error (${res.status}): ${text.slice(0, 300)}`);
  }

  return res.json() as Promise<T>;
}

/**
 * Pagina automáticamente consultas PostgREST para superar el límite por defecto de 1,000 filas.
 * Lee el total desde Content-Range en la página 0 y descarga páginas restantes en paralelo.
 */
async function fetchAllRows<T>(table: string, queryParams: Record<string, string>, pageSize = 1000): Promise<T[]> {
  const { url, key } = getSupabaseConfig();
  const params = new URLSearchParams(queryParams);
  const endpoint = `${url}/rest/v1/${table}?${params.toString()}`;

  const fetchPage = async (offset: number, withCount: boolean) => {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: 'application/json',
        Range: `${offset}-${offset + pageSize - 1}`,
        ...(withCount ? { Prefer: 'count=exact' } : {}),
      },
      next: { revalidate: 300 },
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Supabase query error on ${table} (${res.status}): ${text.slice(0, 300)}`);
    }

    const batch = (await res.json()) as T[];
    const contentRange = res.headers.get('content-range');
    return { batch, contentRange };
  };

  const first = await fetchPage(0, true);
  if (first.batch.length < pageSize) {
    return first.batch;
  }

  const all: T[] = [...first.batch];
  const match = first.contentRange?.match(/\/(\d+)$/);
  const totalCount = match ? Math.min(Number(match[1]), 50000) : null;

  if (totalCount !== null && totalCount > pageSize) {
    const offsets: number[] = [];
    for (let off = pageSize; off < totalCount; off += pageSize) {
      offsets.push(off);
    }

    // Fetch in bounded parallel chunks to stay responsive and gentle on PostgREST
    const concurrency = 6;
    for (let i = 0; i < offsets.length; i += concurrency) {
      const slice = offsets.slice(i, i + concurrency);
      const pages = await Promise.all(slice.map((off) => fetchPage(off, false)));
      for (const page of pages) {
        all.push(...page.batch);
      }
    }
    return all;
  }

  // Sequential fallback if total count is unavailable
  let offset = pageSize;
  while (offset <= 50000) {
    const { batch } = await fetchPage(offset, false);
    all.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }

  return all;
}

function formatPostgrestIn(values: string[]): string {
  const escaped = values.map((v) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
  return `in.(${escaped.join(',')})`;
}

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function normalizeEntidadRow(r: Record<string, unknown>): SbsEntidadPeriodoRow {
  return {
    periodo_anio: Number(r.periodo_anio),
    periodo_mes: Number(r.periodo_mes),
    periodo_key: Number(r.periodo_key),
    periodo_mes_nombre: String(r.periodo_mes_nombre ?? ''),
    tipo_institucion: String(r.tipo_institucion ?? ''),
    empresa: String(r.empresa ?? ''),
    num_oficinas: Number(r.num_oficinas ?? 0),
    num_registros: Number(r.num_registros ?? 0),
    depositos_vista_mn: toNum(r.depositos_vista_mn),
    depositos_vista_me: toNum(r.depositos_vista_me),
    depositos_vista_total: toNum(r.depositos_vista_total),
    depositos_ahorro_mn: toNum(r.depositos_ahorro_mn),
    depositos_ahorro_me: toNum(r.depositos_ahorro_me),
    depositos_ahorro_total: toNum(r.depositos_ahorro_total),
    depositos_plazo_mn: toNum(r.depositos_plazo_mn),
    depositos_plazo_me: toNum(r.depositos_plazo_me),
    depositos_plazo_total: toNum(r.depositos_plazo_total),
    total_depositos_mn: toNum(r.total_depositos_mn),
    total_depositos_me: toNum(r.total_depositos_me),
    total_depositos: toNum(r.total_depositos),
    creditos_directos_mn: toNum(r.creditos_directos_mn),
    creditos_directos_me: toNum(r.creditos_directos_me),
    total_creditos_directos: toNum(r.total_creditos_directos),
  };
}

export async function getSbsCatalog(): Promise<SbsCatalog> {
  return supabaseFetch<SbsCatalog>('/rest/v1/rpc/get_sbs_catalog', {
    method: 'POST',
    body: {},
    revalidate: 300,
  });
}

export async function getNacionalEntidadPeriodo(): Promise<SbsEntidadPeriodoRow[]> {
  const rows = await fetchAllRows<Record<string, unknown>>('mv_sbs_entidad_periodo', {
    select: '*',
    order: 'periodo_key.asc,empresa.asc',
  });
  return rows.map(normalizeEntidadRow);
}

export async function getEntidadPeriodoByDepartamento(departamento: string): Promise<SbsEntidadDeptoRow[]> {
  const rows = await fetchAllRows<Record<string, unknown>>('mv_sbs_entidad_periodo_depto', {
    select: '*',
    departamento: `eq.${departamento}`,
    order: 'periodo_key.asc,empresa.asc',
  });
  return rows.map((r) => ({
    ...normalizeEntidadRow(r),
    departamento: String(r.departamento ?? ''),
  }));
}

export async function getDepartamentosSummaryForPeriods(periodoKeys: number[]): Promise<SbsEntidadDeptoRow[]> {
  if (!periodoKeys.length) return [];
  const uniqueKeys = Array.from(new Set(periodoKeys));
  const rows = await fetchAllRows<Record<string, unknown>>('mv_sbs_entidad_periodo_depto', {
    select:
      'periodo_anio,periodo_mes,periodo_key,periodo_mes_nombre,tipo_institucion,empresa,departamento,num_oficinas,total_depositos_mn,total_depositos_me,total_depositos,creditos_directos_mn,creditos_directos_me,total_creditos_directos',
    periodo_key: `in.(${uniqueKeys.join(',')})`,
    order: 'departamento.asc,empresa.asc',
  });
  return rows.map((r) => ({
    ...normalizeEntidadRow(r),
    departamento: String(r.departamento ?? ''),
  }));
}

export async function getGeoDrilldownRows(params: {
  periodoKeys: number[];
  departamento: string;
  tipoInstitucion?: string;
}): Promise<SbsGeoDetalleRow[]> {
  const query: Record<string, string> = {
    select: '*',
    periodo_key: `in.(${Array.from(new Set(params.periodoKeys)).join(',')})`,
    departamento: `eq.${params.departamento}`,
    order: 'provincia.asc,distrito.asc,empresa.asc',
  };
  if (params.tipoInstitucion && params.tipoInstitucion !== 'ALL') {
    query.tipo_institucion = `eq.${params.tipoInstitucion}`;
  }
  const rows = await fetchAllRows<Record<string, unknown>>('mv_sbs_geo_detalle', query);
  return rows.map((r) => ({
    periodo_anio: Number(r.periodo_anio),
    periodo_mes: Number(r.periodo_mes),
    periodo_key: Number(r.periodo_key),
    tipo_institucion: String(r.tipo_institucion ?? ''),
    empresa: String(r.empresa ?? ''),
    departamento: String(r.departamento ?? ''),
    provincia: String(r.provincia ?? ''),
    distrito: String(r.distrito ?? ''),
    num_oficinas: Number(r.num_oficinas ?? 0),
    total_depositos_mn: toNum(r.total_depositos_mn),
    total_depositos_me: toNum(r.total_depositos_me),
    total_depositos: toNum(r.total_depositos),
    creditos_directos_mn: toNum(r.creditos_directos_mn),
    creditos_directos_me: toNum(r.creditos_directos_me),
    total_creditos_directos: toNum(r.total_creditos_directos),
  }));
}

export async function getGeoDetalleForPeriods(
  periodoKeys: number[],
  departamento?: string
): Promise<SbsGeoDetalleRow[]> {
  if (!periodoKeys.length) return [];
  const uniqueKeys = Array.from(new Set(periodoKeys));
  const query: Record<string, string> = {
    select:
      'periodo_anio,periodo_mes,periodo_key,tipo_institucion,empresa,departamento,provincia,distrito,num_oficinas,total_depositos_mn,total_depositos_me,total_depositos,creditos_directos_mn,creditos_directos_me,total_creditos_directos',
    periodo_key: `in.(${uniqueKeys.join(',')})`,
    order: 'departamento.asc,provincia.asc,distrito.asc,empresa.asc',
  };
  if (departamento && departamento !== 'ALL') {
    query.departamento = `eq.${departamento}`;
  }
  const rows = await fetchAllRows<Record<string, unknown>>('mv_sbs_geo_detalle', query);
  return rows.map((r) => ({
    periodo_anio: Number(r.periodo_anio),
    periodo_mes: Number(r.periodo_mes),
    periodo_key: Number(r.periodo_key),
    tipo_institucion: String(r.tipo_institucion ?? ''),
    empresa: String(r.empresa ?? ''),
    departamento: String(r.departamento ?? ''),
    provincia: String(r.provincia ?? ''),
    distrito: String(r.distrito ?? ''),
    num_oficinas: Number(r.num_oficinas ?? 0),
    total_depositos_mn: toNum(r.total_depositos_mn),
    total_depositos_me: toNum(r.total_depositos_me),
    total_depositos: toNum(r.total_depositos),
    creditos_directos_mn: toNum(r.creditos_directos_mn),
    creditos_directos_me: toNum(r.creditos_directos_me),
    total_creditos_directos: toNum(r.total_creditos_directos),
  }));
}

function emptyMultiCurrency(): MultiCurrencyAmount {
  return {
    credTotal: 0,
    credMn: 0,
    credMe: 0,
    depTotal: 0,
    depMn: 0,
    depMe: 0,
    oficinas: 0,
  };
}

function emptyTriple(): PeriodTripleAmounts {
  return {
    cur: emptyMultiCurrency(),
    ytd: emptyMultiCurrency(),
    py: emptyMultiCurrency(),
  };
}

function addRawToAmount(target: MultiCurrencyAmount, r: Record<string, unknown>) {
  target.credTotal += toNum(r.total_creditos_directos);
  target.credMn += toNum(r.creditos_directos_mn);
  target.credMe += toNum(r.creditos_directos_me);
  target.depTotal += toNum(r.total_depositos);
  target.depMn += toNum(r.total_depositos_mn);
  target.depMe += toNum(r.total_depositos_me);
  target.oficinas += Number(r.num_oficinas ?? 0);
}

function accumulateTriple(
  triple: PeriodTripleAmounts,
  r: Record<string, unknown>,
  periodoKey: number,
  ytdBaseKey: number,
  prevYearKey: number
) {
  const pk = Number(r.periodo_key);
  if (pk === periodoKey) addRawToAmount(triple.cur, r);
  if (pk === ytdBaseKey) addRawToAmount(triple.ytd, r);
  if (pk === prevYearKey) addRawToAmount(triple.py, r);
}

function formatMarketLabel(
  nivel: MarketLevel,
  departamento: string,
  provincia?: string,
  distrito?: string
): string {
  if (nivel === 'departamento') return departamento;
  if (nivel === 'provincia') {
    const prov = provincia ?? 'SIN ESPECIFICAR';
    return prov.toLowerCase() === departamento.toLowerCase() ? prov : `${prov} (${departamento})`;
  }
  const prov = provincia ?? 'SIN ESPECIFICAR';
  const dist = distrito ?? 'SIN ESPECIFICAR';
  return dist.toLowerCase() === prov.toLowerCase() ? `${dist} (${departamento})` : `${dist} · ${prov}`;
}

/**
 * Agrega en el servidor el desempeño geográfico de una empresa frente al Sistema Total
 * y su mismo Tipo de Empresa, para nivel Departamento, Provincia o Distrito.
 * Incluye la unión de mercados presentes en periodoKey, ytdBaseKey (Dic anterior) o prevYearKey.
 */
export async function getEmpresaMercadosAgregados(params: {
  empresa: string;
  periodoKey: number;
  ytdBaseKey: number;
  prevYearKey: number;
  nivel: MarketLevel;
  departamento?: string;
}): Promise<EmpresaMercadosPayload> {
  const { empresa, periodoKey, ytdBaseKey, prevYearKey, nivel, departamento = 'ALL' } = params;
  const uniqueKeys = Array.from(new Set([periodoKey, ytdBaseKey, prevYearKey]));
  const periodFilter = `in.(${uniqueKeys.join(',')})`;

  const baseSelect =
    'periodo_key,tipo_institucion,empresa,departamento,num_oficinas,total_depositos_mn,total_depositos_me,total_depositos,creditos_directos_mn,creditos_directos_me,total_creditos_directos';

  if (nivel === 'departamento') {
    const query: Record<string, string> = {
      select: baseSelect,
      periodo_key: periodFilter,
      order: 'departamento.asc,periodo_key.asc',
    };
    if (departamento !== 'ALL') {
      query.departamento = `eq.${departamento}`;
    }

    const rows = await fetchAllRows<Record<string, unknown>>('mv_sbs_entidad_periodo_depto', query);

    let tipoInstitucion = '';
    const activeDeptos = new Set<string>();
    for (const r of rows) {
      if (String(r.empresa ?? '') === empresa) {
        const dep = String(r.departamento ?? '');
        const hasActivity =
          toNum(r.total_creditos_directos) > 0 ||
          toNum(r.total_depositos) > 0 ||
          Number(r.num_oficinas ?? 0) > 0;
        if (hasActivity) activeDeptos.add(dep);
        if (!tipoInstitucion || Number(r.periodo_key) === periodoKey) {
          tipoInstitucion = String(r.tipo_institucion ?? tipoInstitucion);
        }
      }
    }

    const marketMap = new Map<string, EmpresaMarketRawRow>();
    for (const dep of Array.from(activeDeptos).sort()) {
      marketMap.set(dep, {
        key: dep,
        label: dep,
        departamento: dep,
        empresa: emptyTriple(),
        sistema: emptyTriple(),
        segmento: emptyTriple(),
      });
    }

    for (const r of rows) {
      const dep = String(r.departamento ?? '');
      const bucket = marketMap.get(dep);
      if (!bucket) continue;

      accumulateTriple(bucket.sistema, r, periodoKey, ytdBaseKey, prevYearKey);
      if (tipoInstitucion && String(r.tipo_institucion ?? '') === tipoInstitucion) {
        accumulateTriple(bucket.segmento, r, periodoKey, ytdBaseKey, prevYearKey);
      }
      if (String(r.empresa ?? '') === empresa) {
        accumulateTriple(bucket.empresa, r, periodoKey, ytdBaseKey, prevYearKey);
      }
    }

    return {
      empresa,
      tipoInstitucion,
      periodoKey,
      ytdBaseKey,
      prevYearKey,
      nivel,
      departamentoFilter: departamento,
      mercados: Array.from(marketMap.values()),
    };
  }

  // Nivel Provincia o Distrito: consultar primero filas propias de la empresa en mv_sbs_geo_detalle
  const geoSelect = `${baseSelect},provincia,distrito`;
  const companyQuery: Record<string, string> = {
    select: geoSelect,
    periodo_key: periodFilter,
    empresa: `eq.${empresa}`,
    order: 'departamento.asc,provincia.asc,distrito.asc',
  };
  if (departamento !== 'ALL') {
    companyQuery.departamento = `eq.${departamento}`;
  }

  const companyRows = await fetchAllRows<Record<string, unknown>>('mv_sbs_geo_detalle', companyQuery);
  if (companyRows.length === 0) {
    return {
      empresa,
      tipoInstitucion: '',
      periodoKey,
      ytdBaseKey,
      prevYearKey,
      nivel,
      departamentoFilter: departamento,
      mercados: [],
    };
  }

  let tipoInstitucion = '';
  const companyDeptos = new Set<string>();
  const marketMap = new Map<string, EmpresaMarketRawRow>();

  const buildKey = (dep: string, prov: string, dist: string) =>
    nivel === 'provincia' ? `${dep}|||${prov}` : `${dep}|||${prov}|||${dist}`;

  for (const r of companyRows) {
    const dep = String(r.departamento ?? '');
    const prov = String(r.provincia ?? '');
    const dist = String(r.distrito ?? '');
    const hasActivity =
      toNum(r.total_creditos_directos) > 0 ||
      toNum(r.total_depositos) > 0 ||
      Number(r.num_oficinas ?? 0) > 0;
    if (!hasActivity) continue;

    if (!tipoInstitucion || Number(r.periodo_key) === periodoKey) {
      tipoInstitucion = String(r.tipo_institucion ?? tipoInstitucion);
    }

    companyDeptos.add(dep);
    const key = buildKey(dep, prov, dist);
    if (!marketMap.has(key)) {
      marketMap.set(key, {
        key,
        label: formatMarketLabel(nivel, dep, prov, dist),
        departamento: dep,
        provincia: prov,
        ...(nivel === 'distrito' ? { distrito: dist } : {}),
        empresa: emptyTriple(),
        sistema: emptyTriple(),
        segmento: emptyTriple(),
      });
    }
  }

  if (marketMap.size === 0) {
    return {
      empresa,
      tipoInstitucion,
      periodoKey,
      ytdBaseKey,
      prevYearKey,
      nivel,
      departamentoFilter: departamento,
      mercados: [],
    };
  }

  // Consultar filas del mercado únicamente para los departamentos donde opera la empresa
  const marketQuery: Record<string, string> = {
    select: geoSelect,
    periodo_key: periodFilter,
    order: 'departamento.asc,provincia.asc,distrito.asc',
  };
  if (departamento !== 'ALL') {
    marketQuery.departamento = `eq.${departamento}`;
  } else if (companyDeptos.size <= 20) {
    marketQuery.departamento = formatPostgrestIn(Array.from(companyDeptos).sort());
  }

  const allMarketRows = await fetchAllRows<Record<string, unknown>>('mv_sbs_geo_detalle', marketQuery);

  for (const r of allMarketRows) {
    const dep = String(r.departamento ?? '');
    const prov = String(r.provincia ?? '');
    const dist = String(r.distrito ?? '');
    const bucket = marketMap.get(buildKey(dep, prov, dist));
    if (!bucket) continue;

    accumulateTriple(bucket.sistema, r, periodoKey, ytdBaseKey, prevYearKey);
    if (tipoInstitucion && String(r.tipo_institucion ?? '') === tipoInstitucion) {
      accumulateTriple(bucket.segmento, r, periodoKey, ytdBaseKey, prevYearKey);
    }
    if (String(r.empresa ?? '') === empresa) {
      accumulateTriple(bucket.empresa, r, periodoKey, ytdBaseKey, prevYearKey);
    }
  }

  return {
    empresa,
    tipoInstitucion,
    periodoKey,
    ytdBaseKey,
    prevYearKey,
    nivel,
    departamentoFilter: departamento,
    mercados: Array.from(marketMap.values()),
  };
}

/**
 * Obtiene la descomposición Same-Office (mismas oficinas vs aperturas vs cierres)
 * para una entidad entre periodoKey y baseKey.
 */
export async function getEmpresaSameOfficeDecomposition(params: {
  empresa: string;
  periodoKey: number;
  baseKey: number;
  departamento?: string;
}): Promise<SameOfficeDecomposition> {
  const raw = await supabaseFetch<Record<string, unknown>>(
    '/rest/v1/rpc/get_empresa_same_office_decomposition',
    {
      method: 'POST',
      body: {
        p_empresa: params.empresa,
        p_periodo_key: params.periodoKey,
        p_base_key: params.baseKey,
        p_departamento: params.departamento ?? 'ALL',
      },
      revalidate: 300,
    }
  );

  const parseAmounts = (obj: unknown) => {
    const r = (obj ?? {}) as Record<string, unknown>;
    return {
      credTotal: toNum(r.credTotal),
      credMn: toNum(r.credMn),
      credMe: toNum(r.credMe),
      depTotal: toNum(r.depTotal),
      depMn: toNum(r.depMn),
      depMe: toNum(r.depMe),
    };
  };

  return {
    sameOfficesCount: Number(raw.sameOfficesCount ?? 0),
    newOfficesCount: Number(raw.newOfficesCount ?? 0),
    closedOfficesCount: Number(raw.closedOfficesCount ?? 0),
    sameCur: parseAmounts(raw.sameCur),
    sameBase: parseAmounts(raw.sameBase),
    newCur: parseAmounts(raw.newCur),
    closedBase: parseAmounts(raw.closedBase),
  };
}

