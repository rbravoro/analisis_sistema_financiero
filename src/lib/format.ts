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
 * Formatea montos en Soles (input ya convertido a soles completos si multiply=false,
 * o en miles de soles SBS por defecto cuando multiply=true).
 */
export function formatPEN(
  rawValue: number | null | undefined,
  options: { compact?: boolean; decimals?: number; alreadySoles?: boolean } = {}
): string {
  if (rawValue === null || rawValue === undefined || Number.isNaN(Number(rawValue))) return '—';
  const { compact = false, decimals = 0, alreadySoles = false } = options;
  const num = Number(rawValue) * (alreadySoles ? 1 : SBS_UNIT_MULTIPLIER);
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);

  if (compact) {
    if (abs >= 1e9) return `${sign}S/ ${(abs / 1e9).toFixed(2)}B`;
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
  const millions = Number(rawMilesValue) / 1000;
  const sign = millions < 0 ? '-' : '';
  return `${sign}S/ ${Math.abs(millions).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}M`;
}

export function formatAxisPEN(rawMilesValue: number): string {
  const soles = rawMilesValue * SBS_UNIT_MULTIPLIER;
  const abs = Math.abs(soles);
  const sign = soles < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}S/ ${(abs / 1e9).toFixed(0)}B`;
  if (abs >= 1e6) return `${sign}S/ ${(abs / 1e6).toFixed(0)}M`;
  if (abs >= 1e3) return `${sign}S/ ${(abs / 1e3).toFixed(0)}K`;
  return `${sign}S/ ${abs.toFixed(0)}`;
}

export function formatPercent(value: number | null | undefined, decimals = 1, signed = false): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return 'N/D';
  const num = Number(value);
  const prefix = signed && num > 0 ? '+' : '';
  return `${prefix}${num.toFixed(decimals)}%`;
}

export function formatPP(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return 'N/D';
  const num = Number(value);
  const prefix = num > 0 ? '+' : '';
  return `${prefix}${num.toFixed(decimals)} pp`;
}

export function formatInt(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return Math.round(Number(value)).toLocaleString('en-US');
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

export function monedaLabel(moneda: MonedaFilter): string {
  if (moneda === 'MN') return 'Moneda Nacional (S/)';
  if (moneda === 'ME') return 'Moneda Extranjera (eq. S/)';
  return 'Total (MN + ME)';
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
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
