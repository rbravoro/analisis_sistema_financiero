import { MonedaFilter } from '@/types/sbs';

// SBS reports in raw_datos_sbs are expressed in thousands of Soles (miles de S/)
export const SBS_UNIT_MULTIPLIER = 1000;

export const CLA_CHART_COLORS = {
  light: ['#003462', '#00C8FF', '#FA1C71', '#3498DB', '#0E9F6E', '#D97706', '#6366F1', '#64748B'],
  dark: ['#38BDF8', '#00C8FF', '#FA1C71', '#60A5FA', '#34D399', '#FBBF24', '#818CF8', '#94A3B8'],
};

export const SEGMENT_COLORS: Record<string, string> = {
  Bancos: '#003462',
  CMACs: '#00C8FF',
  CRACs: '#FA1C71',
  Financieras: '#3498DB',
  Estatales: '#0E9F6E',
  EDPYME: '#D97706',
};

export const SEGMENT_COLORS_DARK: Record<string, string> = {
  Bancos: '#38BDF8',
  CMACs: '#00C8FF',
  CRACs: '#FA1C71',
  Financieras: '#60A5FA',
  Estatales: '#34D399',
  EDPYME: '#FBBF24',
};

const SHORT_MONTHS: Record<number, string> = {
  1: 'Ene',
  2: 'Feb',
  3: 'Mar',
  4: 'Abr',
  5: 'May',
  6: 'Jun',
  7: 'Jul',
  8: 'Ago',
  9: 'Sep',
  10: 'Oct',
  11: 'Nov',
  12: 'Dic',
};

export function formatPeriodoShort(periodoKey: number): string {
  const year = Math.floor(periodoKey / 100);
  const month = periodoKey % 100;
  return `${SHORT_MONTHS[month] ?? month} ${String(year).slice(-2)}`;
}

export function formatPeriodoLong(periodoKey: number): string {
  const year = Math.floor(periodoKey / 100);
  const month = periodoKey % 100;
  return `${SHORT_MONTHS[month] ?? month} ${year}`;
}

/**
 * Formatea montos en Soles (input ya convertido a soles completos si alreadySoles=true,
 * o en miles de soles SBS por defecto cuando alreadySoles=false).
 */
export function formatPEN(
  rawValue: number | null | undefined,
  options: { compact?: boolean; decimals?: number; alreadySoles?: boolean } = {}
): string {
  if (rawValue === null || rawValue === undefined || Number.isNaN(Number(rawValue))) return '—';
  const { compact = false, decimals = 0, alreadySoles = false } = options;
  let num = Number(rawValue) * (alreadySoles ? 1 : SBS_UNIT_MULTIPLIER);
  if (Math.abs(num) < 1e-6) num = 0;
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);

  if (compact) {
    if (abs >= 1e9) return `${sign}S/ ${(abs / 1e9).toFixed(2)}MM`;
    if (abs >= 1e6) return `${sign}S/ ${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${sign}S/ ${(abs / 1e3).toFixed(1)}K`;
  }

  return `${sign}S/ ${abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatMillionsPEN(rawMilesValue: number | null | undefined, decimals = 1): string {
  if (rawMilesValue === null || rawMilesValue === undefined || Number.isNaN(Number(rawMilesValue))) {
    return '—';
  }
  let millions = Number(rawMilesValue) / 1000;
  if (Math.abs(millions) < Math.pow(10, -decimals) / 2) millions = 0;
  const sign = millions < 0 ? '-' : '';
  return `${sign}S/ ${Math.abs(millions).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}M`;
}

/**
 * Formatea ticks de ejes numéricos evitando colisiones de redondeo (ej. "S/ 3MM", "S/ 3.5MM").
 */
export function formatAxisPEN(rawMilesValue: number): string {
  const soles = rawMilesValue * SBS_UNIT_MULTIPLIER;
  if (Math.abs(soles) < 1e-6) return 'S/ 0';
  const abs = Math.abs(soles);
  const sign = soles < 0 ? '-' : '';

  const formatScaled = (val: number, suffix: string) => {
    const needsDecimal = val < 10 && Math.abs(val - Math.round(val)) >= 0.05;
    const formatted = needsDecimal ? val.toFixed(1) : Math.round(val).toString();
    return `${sign}S/ ${formatted}${suffix}`;
  };

  if (abs >= 1e9) return formatScaled(abs / 1e9, 'MM');
  if (abs >= 1e6) return formatScaled(abs / 1e6, 'M');
  if (abs >= 1e3) return formatScaled(abs / 1e3, 'K');
  return `${sign}S/ ${Math.round(abs)}`;
}

/**
 * Normaliza valores muy cercanos a 0 para eliminar artefactos "-0.0%" / "-0.00 pp".
 */
function normalizeZero(value: number, decimals: number): number {
  const threshold = Math.pow(10, -decimals) / 2;
  return Math.abs(value) < threshold ? 0 : value;
}

export function formatPercent(value: number | null | undefined, decimals = 1, signed = false): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return 'N/D';
  const num = normalizeZero(Number(value), decimals);
  const prefix = signed && num > 0 ? '+' : '';
  return `${prefix}${num.toFixed(decimals)}%`;
}

export function formatPP(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return 'N/D';
  const num = normalizeZero(Number(value), decimals);
  const prefix = num > 0 ? '+' : '';
  return `${prefix}${num.toFixed(decimals)} pp`;
}

export function formatInt(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const rounded = Math.round(Number(value));
  return (Object.is(rounded, -0) ? 0 : rounded).toLocaleString('en-US');
}

export function calcGrowthPct(current: number, base: number | null | undefined): number | null {
  if (base === null || base === undefined || base <= 0) return null;
  return ((current - base) / base) * 100;
}

export function getKpiDeltaStatus(
  delta: number | null | undefined,
  polarity: 'higher-is-better' | 'lower-is-better' = 'higher-is-better'
): 'success' | 'danger' | 'info' {
  if (delta === null || delta === undefined || Number.isNaN(delta) || Math.abs(delta) < 0.005) {
    return 'info';
  }
  const isPositiveMove = polarity === 'higher-is-better' ? delta > 0 : delta < 0;
  return isPositiveMove ? 'success' : 'danger';
}

export function getHhiClassification(hhi: number): {
  label: string;
  short: string;
  badgeClass: string;
} {
  if (hhi >= 2500) {
    return { label: 'Altamente concentrado', short: 'Concentrado', badgeClass: 'cla-badge-danger' };
  }
  if (hhi >= 1500) {
    return { label: 'Moderadamente concentrado', short: 'Moderado', badgeClass: 'cla-badge-warning' };
  }
  return { label: 'Mercado competitivo', short: 'Competitivo', badgeClass: 'cla-badge-success' };
}

export function monedaLabel(moneda: MonedaFilter): string {
  if (moneda === 'MN') return 'Moneda Nacional (S/)';
  if (moneda === 'ME') return 'Moneda Extranjera (eq. S/)';
  return 'Total (MN + ME)';
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
) {
  const escapeCell = (val: string | number | null | undefined) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  const csvContent = '\uFEFF' + lines.join('\r\n'); // UTF-8 BOM for Spanish Excel
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function copyTableAsTsv(
  headers: string[],
  rows: (string | number | null | undefined)[][]
): Promise<boolean> {
  const cleanCell = (val: string | number | null | undefined) =>
    val === null || val === undefined ? '' : String(val).replace(/[\t\r\n]+/g, ' ');
  const tsv = [headers.map(cleanCell).join('\t'), ...rows.map((r) => r.map(cleanCell).join('\t'))].join(
    '\n'
  );
  try {
    await navigator.clipboard.writeText(tsv);
    return true;
  } catch {
    return false;
  }
}
