import { SbsCatalog, SbsEntidadDeptoRow, SbsEntidadPeriodoRow, SbsGeoDetalleRow } from '@/types/sbs';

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
 */
async function fetchAllRows<T>(table: string, queryParams: Record<string, string>, pageSize = 1000): Promise<T[]> {
  const { url, key } = getSupabaseConfig();
  const all: T[] = [];
  let offset = 0;

  while (true) {
    const params = new URLSearchParams(queryParams);
    const res = await fetch(`${url}/rest/v1/${table}?${params.toString()}`, {
      method: 'GET',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: 'application/json',
        Range: `${offset}-${offset + pageSize - 1}`,
        Prefer: 'count=exact',
      },
      next: { revalidate: 300 },
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Supabase query error on ${table} (${res.status}): ${text.slice(0, 300)}`);
    }

    const batch = (await res.json()) as T[];
    all.push(...batch);

    if (batch.length < pageSize) break;
    offset += pageSize;
    if (offset > 50000) break; // safety guard
  }

  return all;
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
