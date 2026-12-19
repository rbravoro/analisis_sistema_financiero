'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Eye,
  EyeOff,
  GitBranch,
  Loader2,
  MapPin,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  ComputedDashboardData,
  computeCompanyTimeSeries,
  computeEmpresaMarketMetrics,
  computeSameOfficeSummary,
  EmpresaMarketComputedRow,
  MarketQuadrant,
} from '@/lib/analytics';
import {
  AnalysisMetric,
  DashboardFilters,
  EmpresaMercadosPayload,
  GrowthBase,
  MarketLevel,
  MarketReference,
  SbsCatalog,
  SbsEntidadPeriodoRow,
} from '@/types/sbs';
import {
  CLA_CHART_COLORS,
  formatAxisPEN,
  formatInt,
  formatPEN,
  formatPercent,
  formatPP,
  formatPeriodoLong,
  formatPeriodoShort,
} from '@/lib/format';
import { KpiCard } from '@/components/KpiCard';
import { ExecutiveTable, TableColumn } from '@/components/ExecutiveTable';
import { ClaChartTooltip } from '@/components/ClaChartTooltip';

interface AnalisisEmpresaTabProps {
  catalog: SbsCatalog;
  activeRows: SbsEntidadPeriodoRow[];
  activeEntityNames: Set<string>;
  data: ComputedDashboardData;
  filters: DashboardFilters;
  isDark: boolean;
  sidebarHidden?: boolean;
  onSelectEmpresa: (empresa: string) => void;
  onNavigateGeo?: (departamento: string) => void;
}

const QUADRANT_META: Record<
  MarketQuadrant,
  { label: string; short: string; color: string; badgeClass: string; desc: string }
> = {
  outperform: {
    label: 'Gana cuota (Crece ≥ Mercado)',
    short: 'Gana cuota',
    color: '#0E9F6E',
    badgeClass: 'cla-badge-success',
    desc: 'Empresa crece y supera el ritmo del mercado',
  },
  lagging: {
    label: 'Crece debajo del mercado',
    short: 'Crece < Merc.',
    color: '#00C8FF',
    badgeClass: 'cla-badge-info',
    desc: 'Saldo positivo, pero pierde participación relativa',
  },
  defensive: {
    label: 'Defensivo (Mercado cae más)',
    short: 'Defensivo',
    color: '#D97706',
    badgeClass: 'cla-badge-warning',
    desc: 'Contracción menor a la del mercado',
  },
  alert: {
    label: 'Alerta competitiva',
    short: 'Alerta',
    color: '#FA1C71',
    badgeClass: 'cla-badge-danger',
    desc: 'Empresa se contrae más rápido que el mercado',
  },
  neutral: {
    label: 'Sin base comparable',
    short: 'Sin base',
    color: '#64748B',
    badgeClass: 'cla-badge-info',
    desc: 'Plaza nueva o sin saldo comparable en periodo base',
  },
};

export function AnalisisEmpresaTab({
  catalog,
  activeRows,
  activeEntityNames,
  data,
  filters,
  isDark,
  sidebarHidden = false,
  onSelectEmpresa,
  onNavigateGeo,
}: AnalisisEmpresaTabProps) {
  const [metric, setMetric] = useState<AnalysisMetric>('creditos');
  const [growthBase, setGrowthBase] = useState<GrowthBase>('ytd');
  const [nivel, setNivel] = useState<MarketLevel>('departamento');
  const [reference, setReference] = useState<MarketReference>('sistema');
  const [evoMode, setEvoMode] = useState<'saldos' | 'crecimiento'>('saldos');
  const [shareScope, setShareScope] = useState<'segmento' | 'sistema'>('segmento');
  const [rankBy, setRankBy] = useState<'delta' | 'pct'>('delta');
  const [excludeOutliers, setExcludeOutliers] = useState(true);
  const [showScatterLabels, setShowScatterLabels] = useState(true);

  const [marketsCache, setMarketsCache] = useState<Record<string, EmpresaMercadosPayload>>({});
  const [loadingMarkets, setLoadingMarkets] = useState(false);
  const [marketsError, setMarketsError] = useState<string | null>(null);

  const cacheKey = `${filters.entidadFoco}|${filters.periodoKey}|${nivel}|${filters.departamento}`;
  const activePayload = marketsCache[cacheKey] ?? null;
  const themeKey = isDark ? 'dark' : 'light';

  useEffect(() => {
    if (marketsCache[cacheKey]) {
      setMarketsError(null);
      return;
    }

    let cancelled = false;
    setLoadingMarkets(true);
    setMarketsError(null);

    const params = new URLSearchParams({
      empresa: filters.entidadFoco,
      periodoKey: String(filters.periodoKey),
      nivel,
      departamento: filters.departamento,
    });

    fetch(`/api/sbs/empresa-mercados?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((payload: EmpresaMercadosPayload) => {
        if (!cancelled) {
          setMarketsCache((prev) => ({ ...prev, [cacheKey]: payload }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setMarketsError(err instanceof Error ? err.message : 'Error cargando mercados de la empresa');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMarkets(false);
      });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, filters.entidadFoco, filters.periodoKey, filters.departamento, nivel, marketsCache]);

  const empresasGrouped = useMemo(() => {
    const groups = new Map<string, { empresa: string; active: boolean; lastPk?: number }[]>();
    for (const item of catalog.empresas) {
      const list = groups.get(item.tipo_institucion) ?? [];
      list.push({
        empresa: item.empresa,
        active: activeEntityNames.has(item.empresa),
        lastPk: item.last_periodo_key,
      });
      groups.set(item.tipo_institucion, list);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0], 'es'));
  }, [catalog.empresas, activeEntityNames]);

  const companyTimeSeries = useMemo(
    () =>
      computeCompanyTimeSeries(activeRows, {
        periodoKey: filters.periodoKey,
        rango: filters.rango,
        entidadFoco: filters.entidadFoco,
        moneda: filters.moneda,
      }),
    [activeRows, filters.periodoKey, filters.rango, filters.entidadFoco, filters.moneda]
  );

  const marketRows = useMemo(() => {
    if (!activePayload) return [];
    return computeEmpresaMarketMetrics(activePayload, {
      metric,
      moneda: filters.moneda,
      reference,
      growthBase,
    });
  }, [activePayload, metric, filters.moneda, reference, growthBase]);

  // Same-Office decomposition summary (Mismas Oficinas vs Aperturas vs Cierres)
  const sameOfficeSummary = useMemo(() => {
    const rawDecomp = growthBase === 'ytd' ? activePayload?.sameOffice?.ytd : activePayload?.sameOffice?.yoy;
    return computeSameOfficeSummary(rawDecomp, metric, filters.moneda);
  }, [activePayload, growthBase, metric, filters.moneda]);

  const sameOfficeBridgeData = useMemo(() => {
    if (!sameOfficeSummary) return [];
    return [
      {
        label: `Mismas ofic. (${sameOfficeSummary.sameOfficesCount})`,
        delta: sameOfficeSummary.sameDelta,
        fill: sameOfficeSummary.sameDelta >= 0 ? '#0E9F6E' : '#FA1C71',
      },
      {
        label: `Aperturas (+${sameOfficeSummary.newOfficesCount})`,
        delta: sameOfficeSummary.newImpact,
        fill: '#00C8FF',
      },
      {
        label: `Cierres (−${sameOfficeSummary.closedOfficesCount})`,
        delta: sameOfficeSummary.closedImpact,
        fill: '#D97706',
      },
      {
        label: 'Variación Total',
        delta: sameOfficeSummary.totalDelta,
        fill: isDark ? '#38BDF8' : '#003462',
      },
    ];
  }, [sameOfficeSummary, isDark]);

  const { focusKpis } = data;
  const ytdTag = `vs ${data.ytdBaseLabel}`;
  const baseTag = growthBase === 'ytd' ? ytdTag : 'YoY 12M';
  const baseShortLabel =
    growthBase === 'ytd' ? data.ytdBaseLabel : formatPeriodoShort(data.prevYearKey);
  const metricLabel = metric === 'creditos' ? 'Créditos Directos' : 'Depósitos Totales';
  const referenceLabel =
    reference === 'sistema' ? 'Sistema Total' : `Segmento (${focusKpis.tipo_institucion})`;
  const nivelMeta =
    nivel === 'departamento'
      ? {
          singular: 'Departamento',
          plural: 'departamentos',
          articleSingular: 'un departamento',
          articlePlural: 'los departamentos',
          activos: 'departamentos activos',
        }
      : nivel === 'provincia'
        ? {
            singular: 'Provincia',
            plural: 'provincias',
            articleSingular: 'una provincia',
            articlePlural: 'las provincias',
            activos: 'provincias activas',
          }
        : {
            singular: 'Distrito',
            plural: 'distritos',
            articleSingular: 'un distrito',
            articlePlural: 'los distritos',
            activos: 'distritos activos',
          };
  const nivelLabel = nivelMeta.singular;

  const topGrowthMarkets = useMemo(() => {
    if (rankBy === 'delta') {
      return marketRows
        .filter((r) => r.empresaDelta > 0)
        .sort((a, b) => b.empresaDelta - a.empresaDelta)
        .slice(0, 10);
    }
    return marketRows
      .filter((r) => r.empresaGrowthPct !== null && r.empresaGrowthPct > 0 && (!excludeOutliers || !r.isOutlier))
      .sort((a, b) => (b.empresaGrowthPct ?? 0) - (a.empresaGrowthPct ?? 0))
      .slice(0, 10);
  }, [marketRows, rankBy, excludeOutliers]);

  const topContractedMarkets = useMemo(() => {
    if (rankBy === 'delta') {
      return marketRows
        .filter((r) => r.empresaDelta < 0)
        .sort((a, b) => a.empresaDelta - b.empresaDelta)
        .slice(0, 10);
    }
    return marketRows
      .filter((r) => r.empresaGrowthPct !== null && r.empresaGrowthPct < 0)
      .sort((a, b) => (a.empresaGrowthPct ?? 0) - (b.empresaGrowthPct ?? 0))
      .slice(0, 10);
  }, [marketRows, rankBy]);

  const { scatterPoints, hiddenOutliers, newEntryCount, xDomain, yDomain, diagSegment } = useMemo(() => {
    const comparable = marketRows.filter(
      (r) => r.empresaGrowthPct !== null && r.mercadoGrowthPct !== null
    );
    const newEntries = marketRows.filter(
      (r) => r.empresaActual > 0 && r.empresaBase === 0
    ).length;

    const outliers = comparable.filter((r) => r.isOutlier);
    const visibleRaw = excludeOutliers ? comparable.filter((r) => !r.isOutlier) : comparable;

    const topLabelKeys = new Set(
      [...visibleRaw]
        .sort((a, b) => b.empresaActual - a.empresaActual)
        .slice(0, 8)
        .map((r) => r.key)
    );

    const points = visibleRaw.map((r) => ({
      ...r,
      x: Number((r.mercadoGrowthPct ?? 0).toFixed(2)),
      y: Number((r.empresaGrowthPct ?? 0).toFixed(2)),
      z: Math.max(1, r.empresaActual),
      directLabel: topLabelKeys.has(r.key)
        ? r.label.length > 18
          ? `${r.label.slice(0, 16)}…`
          : r.label
        : '',
    }));

    if (points.length === 0) {
      return {
        scatterPoints: points,
        hiddenOutliers: excludeOutliers ? outliers : [],
        newEntryCount: newEntries,
        xDomain: [-10, 10] as [number, number],
        yDomain: [-10, 10] as [number, number],
        diagSegment: null as [{ x: number; y: number }, { x: number; y: number }] | null,
      };
    }

    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const rawXMin = Math.min(0, ...xs);
    const rawXMax = Math.max(0, ...xs);
    const rawYMin = Math.min(0, ...ys);
    const rawYMax = Math.max(0, ...ys);

    const xPad = Math.max(3, (rawXMax - rawXMin) * 0.14);
    const yPad = Math.max(4, (rawYMax - rawYMin) * 0.14);

    const xMin = Math.floor(rawXMin - xPad);
    const xMax = Math.ceil(rawXMax + xPad);
    const yMin = Math.floor(rawYMin - yPad);
    const yMax = Math.ceil(rawYMax + yPad);

    const dMin = Math.max(xMin, yMin);
    const dMax = Math.min(xMax, yMax);
    const segment: [{ x: number; y: number }, { x: number; y: number }] | null =
      dMin < dMax
        ? [
            { x: dMin, y: dMin },
            { x: dMax, y: dMax },
          ]
        : null;

    return {
      scatterPoints: points,
      hiddenOutliers: excludeOutliers ? outliers : [],
      newEntryCount: newEntries,
      xDomain: [xMin, xMax] as [number, number],
      yDomain: [yMin, yMax] as [number, number],
      diagSegment: segment,
    };
  }, [marketRows, excludeOutliers]);

  const quadrantSummary = useMemo(() => {
    const order: MarketQuadrant[] = ['outperform', 'lagging', 'defensive', 'alert'];
    const totalEmpActual = marketRows.reduce((s, r) => s + r.empresaActual, 0);
    return order.map((q) => {
      const items = marketRows.filter((r) => r.quadrant === q);
      const saldo = items.reduce((s, r) => s + r.empresaActual, 0);
      return {
        quadrant: q,
        meta: QUADRANT_META[q],
        count: items.length,
        saldo,
        pctSaldo: totalEmpActual > 0 ? (saldo / totalEmpActual) * 100 : 0,
      };
    });
  }, [marketRows]);

  const topDriver = useMemo(() => {
    const pos = marketRows.filter((r) => r.empresaDelta > 0);
    if (!pos.length) return null;
    return [...pos].sort((a, b) => b.empresaDelta - a.empresaDelta)[0];
  }, [marketRows]);

  const topRiskMarket = useMemo(() => {
    const neg = marketRows.filter((r) => r.empresaDelta < 0);
    if (neg.length) return [...neg].sort((a, b) => a.empresaDelta - b.empresaDelta)[0];
    const lagging = marketRows.filter((r) => r.spreadPp !== null && r.spreadPp < 0 && !r.isOutlier);
    if (lagging.length) return [...lagging].sort((a, b) => (a.spreadPp ?? 0) - (b.spreadPp ?? 0))[0];
    return null;
  }, [marketRows]);

  const activeMarketsCount = useMemo(
    () => marketRows.filter((r) => r.empresaActual > 0).length,
    [marketRows]
  );

  const palette = isDark ? CLA_CHART_COLORS.dark : CLA_CHART_COLORS.light;
  const gridColor = isDark ? 'rgba(148,163,184,0.16)' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';

  const tableColumns: TableColumn<EmpresaMarketComputedRow>[] = [
    {
      key: 'label',
      label: nivelLabel,
      sortValue: (r) => r.label,
      render: (r) => (
        <div className="min-w-[140px]">
          <div className="font-semibold text-[var(--cla-text-heading)] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[var(--cla-blue)] shrink-0" />
            <span>{r.label}</span>
          </div>
          {nivel !== 'departamento' && (
            <div className="text-[11px] text-[var(--cla-text-muted)] pl-5">
              {nivel === 'distrito' ? `${r.provincia} · ${r.departamento}` : r.departamento}
            </div>
          )}
        </div>
      ),
      csvValue: (r) => r.label,
      footerRender: (rows) => `Total (${rows.length} plazas)`,
    },
    {
      key: 'empresaActual',
      label: 'Saldo Empresa',
      align: 'right',
      sortValue: (r) => r.empresaActual,
      render: (r) => (
        <span className="font-semibold">{formatPEN(r.empresaActual, { compact: true })}</span>
      ),
      csvValue: (r) => Math.round(r.empresaActual * 1000),
      footerRender: (rows) =>
        formatPEN(
          rows.reduce((s, r) => s + r.empresaActual, 0),
          { compact: true }
        ),
    },
    {
      key: 'empresaBase',
      label: `Base (${baseShortLabel})`,
      align: 'right',
      optional: true,
      sortValue: (r) => r.empresaBase,
      render: (r) => (
        <span className="text-[var(--cla-text-secondary)]">
          {formatPEN(r.empresaBase, { compact: true })}
        </span>
      ),
      csvValue: (r) => Math.round(r.empresaBase * 1000),
      footerRender: (rows) =>
        formatPEN(
          rows.reduce((s, r) => s + r.empresaBase, 0),
          { compact: true }
        ),
    },
    {
      key: 'empresaDelta',
      label: `Δ Empresa (${baseShortLabel})`,
      align: 'right',
      sortValue: (r) => r.empresaDelta,
      render: (r) => (
        <span
          className={`font-semibold ${
            r.empresaDelta >= 0 ? 'text-[var(--cla-green)]' : 'text-[var(--cla-magenta)]'
          }`}
        >
          {r.empresaDelta >= 0 ? '+' : ''}
          {formatPEN(r.empresaDelta, { compact: true })}
        </span>
      ),
      csvValue: (r) => Math.round(r.empresaDelta * 1000),
      footerRender: (rows) => {
        const tot = rows.reduce((s, r) => s + r.empresaDelta, 0);
        return `${tot >= 0 ? '+' : ''}${formatPEN(tot, { compact: true })}`;
      },
    },
    {
      key: 'empresaGrowthPct',
      label: `Empresa ${baseTag}`,
      align: 'right',
      sortValue: (r) => r.empresaGrowthPct,
      render: (r) =>
        r.empresaGrowthPct === null ? (
          <span className="cla-badge cla-badge-info text-[11px]">
            {r.empresaActual > 0 && r.empresaBase === 0 ? 'Nuevo' : 'N/D'}
          </span>
        ) : (
          <span
            className={`cla-badge ${
              r.empresaGrowthPct >= 0 ? 'cla-badge-success' : 'cla-badge-danger'
            }`}
          >
            {formatPercent(r.empresaGrowthPct, 1, true)}
          </span>
        ),
      csvValue: (r) => (r.empresaGrowthPct !== null ? Number(r.empresaGrowthPct.toFixed(2)) : ''),
    },
    {
      key: 'mercadoGrowthPct',
      label: `Mercado ${baseTag}`,
      align: 'right',
      optional: true,
      sortValue: (r) => r.mercadoGrowthPct,
      render: (r) =>
        r.mercadoGrowthPct === null ? (
          <span className="text-[var(--cla-text-muted)]">N/D</span>
        ) : (
          <span
            className={`cla-badge ${
              r.mercadoGrowthPct >= 0 ? 'cla-badge-success' : 'cla-badge-danger'
            }`}
          >
            {formatPercent(r.mercadoGrowthPct, 1, true)}
          </span>
        ),
      csvValue: (r) => (r.mercadoGrowthPct !== null ? Number(r.mercadoGrowthPct.toFixed(2)) : ''),
    },
    {
      key: 'spreadPp',
      label: 'Brecha (pp)',
      align: 'right',
      sortValue: (r) => r.spreadPp,
      render: (r) =>
        r.spreadPp === null ? (
          <span className="text-[var(--cla-text-muted)]">N/D</span>
        ) : (
          <span
            className={`font-bold ${
              r.spreadPp >= 0 ? 'text-[var(--cla-green)]' : 'text-[var(--cla-magenta)]'
            }`}
          >
            {formatPP(r.spreadPp, 1)}
          </span>
        ),
      csvValue: (r) => (r.spreadPp !== null ? Number(r.spreadPp.toFixed(2)) : ''),
    },
    {
      key: 'shareActual',
      label: 'Share Plaza',
      align: 'right',
      sortValue: (r) => r.shareActual,
      render: (r) => (
        <div className="flex flex-col items-end">
          <span className="font-semibold">{formatPercent(r.shareActual, 2)}</span>
          {r.shareDeltaPp !== null && (
            <span
              className={`text-[11px] ${
                r.shareDeltaPp >= 0 ? 'text-[var(--cla-green)]' : 'text-[var(--cla-magenta)]'
              }`}
            >
              {formatPP(r.shareDeltaPp, 2)}
            </span>
          )}
        </div>
      ),
      csvValue: (r) => Number(r.shareActual.toFixed(3)),
    },
    {
      key: 'oficinasActual',
      label: 'Ofic.',
      align: 'right',
      optional: true,
      sortValue: (r) => r.oficinasActual,
      render: (r) => formatInt(r.oficinasActual),
      csvValue: (r) => r.oficinasActual,
      footerRender: (rows) => formatInt(rows.reduce((s, r) => s + r.oficinasActual, 0)),
    },
    {
      key: 'quadrant',
      label: 'Posición',
      align: 'center',
      sortValue: (r) => QUADRANT_META[r.quadrant].short,
      render: (r) => {
        const meta = QUADRANT_META[r.quadrant];
        return <span className={`cla-badge ${meta.badgeClass} text-[11px]`}>{meta.short}</span>;
      },
      csvValue: (r) => QUADRANT_META[r.quadrant].label,
    },
  ];

  const primaryVal = metric === 'creditos' ? focusKpis.creditos : focusKpis.depositos;
  const primaryYoy = metric === 'creditos' ? focusKpis.creditosYoy : focusKpis.depositosYoy;
  const primaryYtd = metric === 'creditos' ? focusKpis.creditosYtd : focusKpis.depositosYtd;
  const primaryMom = metric === 'creditos' ? focusKpis.creditosMom : focusKpis.depositosMom;
  const primaryYtdDelta = metric === 'creditos' ? focusKpis.creditosYtdDelta : focusKpis.depositosYtdDelta;

  const secondaryLabel = metric === 'creditos' ? 'Depósitos Totales' : 'Créditos Directos';
  const secondaryVal = metric === 'creditos' ? focusKpis.depositos : focusKpis.creditos;
  const secondaryYoy = metric === 'creditos' ? focusKpis.depositosYoy : focusKpis.creditosYoy;
  const secondaryYtd = metric === 'creditos' ? focusKpis.depositosYtd : focusKpis.creditosYtd;
  const secondaryMom = metric === 'creditos' ? focusKpis.depositosMom : focusKpis.creditosMom;

  const kpiGridClass = sidebarHidden
    ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4'
    : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5 gap-4';

  return (
    <div className="space-y-5">
      {/* Inline Company Selector & Analytical Controls Bar */}
      <div className="cla-card p-3.5 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="inline-flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[var(--cla-magenta)] shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--cla-text-heading)]">
                Empresa analizada:
              </span>
            </div>
            <select
              value={filters.entidadFoco}
              onChange={(e) => onSelectEmpresa(e.target.value)}
              aria-label="Seleccionar empresa a analizar"
              className="text-xs font-bold px-3 py-1.5 rounded-md border-2 border-[var(--cla-cyan)] bg-[var(--cla-bg)] text-[var(--cla-text-heading)] focus:outline-none focus:ring-2 focus:ring-[var(--cla-cyan)] min-w-[220px] max-w-full"
            >
              {empresasGrouped.map(([tipo, empresas]) => (
                <optgroup key={tipo} label={tipo}>
                  {empresas.map((item) => (
                    <option key={`${tipo}-${item.empresa}`} value={item.empresa}>
                      {item.empresa}
                      {!item.active && item.lastPk
                        ? ` (Inactiva · últ. ${formatPeriodoShort(item.lastPk)})`
                        : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <span className="cla-badge cla-badge-info">{focusKpis.tipo_institucion}</span>
            <span className="text-xs text-[var(--cla-text-muted)] cla-tabular">
              Corte: <strong className="text-[var(--cla-text)]">{formatPeriodoLong(data.activePeriodoKey)}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Metric Toggle */}
            <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden">
              <button
                type="button"
                onClick={() => setMetric('creditos')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  metric === 'creditos'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Créditos
              </button>
              <button
                type="button"
                onClick={() => setMetric('depositos')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  metric === 'depositos'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Depósitos
              </button>
            </div>

            {/* Growth Base Toggle */}
            <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden">
              <button
                type="button"
                onClick={() => setGrowthBase('ytd')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  growthBase === 'ytd'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Anual ({ytdTag})
              </button>
              <button
                type="button"
                onClick={() => setGrowthBase('yoy')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  growthBase === 'yoy'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                YoY 12M
              </button>
            </div>
          </div>
        </div>

        {/* Market level & Market reference selectors */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[var(--cla-border)] text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--cla-text-muted)]">Nivel de mercado:</span>
            <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden">
              {(
                [
                  { id: 'departamento', label: 'Departamento' },
                  { id: 'provincia', label: 'Provincia' },
                  { id: 'distrito', label: 'Distrito' },
                ] as { id: MarketLevel; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setNivel(opt.id)}
                  className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    nivel === opt.id
                      ? 'bg-[var(--cla-navy-btn)] text-white'
                      : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--cla-text-muted)]">Comparar contra mercado:</span>
            <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden">
              <button
                type="button"
                onClick={() => setReference('sistema')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  reference === 'sistema'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Sistema Total
              </button>
              <button
                type="button"
                onClick={() => setReference('segmento')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  reference === 'segmento'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Mismo Tipo ({focusKpis.tipo_institucion})
              </button>
            </div>
            {loadingMarkets && <Loader2 className="w-4 h-4 animate-spin text-[var(--cla-cyan)]" />}
          </div>
        </div>
      </div>

      {/* Row 1: 5 Executive KPI Cards for Selected Company */}
      <div className={kpiGridClass}>
        <KpiCard
          label={`${metricLabel} · ${focusKpis.empresa}`}
          value={focusKpis.present ? formatPEN(primaryVal, { compact: true }) : 'Sin datos'}
          sublabel={
            primaryYtdDelta !== null
              ? `Var. ${ytdTag}: ${primaryYtdDelta >= 0 ? '+' : ''}${formatPEN(primaryYtdDelta, { compact: true })}`
              : 'Sin base comparable'
          }
          yoyPct={focusKpis.present ? primaryYoy : null}
          ytdPct={focusKpis.present ? primaryYtd : null}
          ytdLabel={ytdTag}
          momPct={focusKpis.present ? primaryMom : null}
          extraPill={
            metric === 'creditos' && focusKpis.creditosMomentumPp !== null
              ? {
                  text: `Mom. 3M ${formatPP(focusKpis.creditosMomentumPp, 1)}`,
                  className:
                    focusKpis.creditosMomentumPp >= 0 ? 'cla-badge-success' : 'cla-badge-warning',
                }
              : undefined
          }
          accent="magenta"
          badgeTag="Principal"
        />

        <KpiCard
          label={secondaryLabel}
          value={focusKpis.present ? formatPEN(secondaryVal, { compact: true }) : 'Sin datos'}
          sublabel={`LDR: ${formatPercent(focusKpis.ldr, 1)} · CASA: ${formatPercent(focusKpis.casaPct, 1)}`}
          yoyPct={focusKpis.present ? secondaryYoy : null}
          ytdPct={focusKpis.present ? secondaryYtd : null}
          ytdLabel={ytdTag}
          momPct={focusKpis.present ? secondaryMom : null}
          accent="cyan"
        />

        <KpiCard
          label={`Participación en ${focusKpis.tipo_institucion}`}
          value={
            focusKpis.present
              ? formatPercent(
                  metric === 'creditos'
                    ? focusKpis.shareSegmentoCreditos
                    : focusKpis.shareSegmentoDepositos,
                  2
                )
              : '—'
          }
          sublabel={
            focusKpis.present
              ? `Rank #${focusKpis.rankSegmento ?? '—'} de ${focusKpis.totalSegmentoEntities} en ${focusKpis.tipo_institucion}`
              : 'Sin presencia en el filtro actual'
          }
          deltaPp={metric === 'creditos' ? focusKpis.shareSegmentoCreditosDeltaPp : undefined}
          deltaPpLabel="YoY"
          ytdDeltaPp={
            metric === 'creditos'
              ? focusKpis.shareSegmentoCreditosYtdDeltaPp
              : focusKpis.shareSegmentoDepositosYtdDeltaPp
          }
          ytdLabel={ytdTag}
          accent="green"
          progressPct={
            focusKpis.present
              ? metric === 'creditos'
                ? focusKpis.shareSegmentoCreditos
                : focusKpis.shareSegmentoDepositos
              : null
          }
          progressLabel={`Cuota ${metric === 'creditos' ? 'Créditos' : 'Depósitos'}`}
        />

        <KpiCard
          label="Participación en el Sistema"
          value={
            focusKpis.present
              ? formatPercent(
                  metric === 'creditos'
                    ? focusKpis.shareSistemaCreditos
                    : focusKpis.shareSistemaDepositos,
                  2
                )
              : '—'
          }
          sublabel={
            focusKpis.present
              ? `Rank #${focusKpis.rankSistema ?? '—'} de ${focusKpis.totalSistemaEntities} entidades del sistema`
              : 'Sin presencia en el filtro actual'
          }
          deltaPp={metric === 'creditos' ? focusKpis.shareSistemaCreditosDeltaPp : undefined}
          deltaPpLabel="YoY"
          ytdDeltaPp={
            metric === 'creditos'
              ? focusKpis.shareSistemaCreditosYtdDeltaPp
              : focusKpis.shareSistemaDepositosYtdDeltaPp
          }
          ytdLabel={ytdTag}
          accent="default"
        />

        <KpiCard
          label="Red Operativa y Saldo / Oficina"
          value={`${formatInt(focusKpis.oficinas)} ofic.`}
          sublabel={`${activeMarketsCount} ${nivelMeta.activos} · Saldo prom: ${formatPEN(
            metric === 'creditos' ? focusKpis.creditosPorOficina : focusKpis.depositosPorOficina,
            { compact: true }
          )}/of.`}
          yoyPct={focusKpis.oficinasYoy}
          yoyLabel="Ofic. YoY"
          ytdPct={focusKpis.oficinasYtd}
          ytdLabel={`Ofic. ${ytdTag}`}
          accent="default"
        />
      </div>

      {/* Row 2: Monthly Evolution (Balances/Growth + Market Share) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Monthly Balances & Growth */}
        <div className="cla-card p-4 lg:col-span-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                Evolución Mensual de {focusKpis.empresa}
              </h3>
              <p className="text-xs text-[var(--cla-text-muted)]">
                {evoMode === 'saldos'
                  ? 'Trayectoria mensual de Créditos Directos y Depósitos Totales (S/)'
                  : `Tasas de crecimiento de ${metricLabel}: ${ytdTag}, YoY (12M) y MoM`}
              </p>
            </div>
            <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden self-start shrink-0">
              <button
                type="button"
                onClick={() => setEvoMode('saldos')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  evoMode === 'saldos'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Saldos (S/)
              </button>
              <button
                type="button"
                onClick={() => setEvoMode('crecimiento')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  evoMode === 'crecimiento'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Crecimiento %
              </button>
            </div>
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {evoMode === 'saldos' ? (
                <AreaChart
                  key={`emp-saldos-${themeKey}`}
                  data={companyTimeSeries}
                  margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id={`empCredGrad-${themeKey}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FA1C71" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#FA1C71" stopOpacity={0.03} />
                    </linearGradient>
                    <linearGradient id={`empDepGrad-${themeKey}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00C8FF" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#00C8FF" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={formatAxisPEN}
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={72}
                  />
                  <Tooltip
                    content={(props) => (
                      <ClaChartTooltip
                        active={props.active}
                        payload={props.payload as never}
                        label={props.label}
                        isDark={isDark}
                        valueFormatter={(v) => formatPEN(v, { compact: true })}
                      />
                    )}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="creditos"
                    name="Créditos Directos"
                    stroke="#FA1C71"
                    strokeWidth={2.5}
                    fill={`url(#empCredGrad-${themeKey})`}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="depositos"
                    name="Depósitos Totales"
                    stroke="#00C8FF"
                    strokeWidth={2.5}
                    fill={`url(#empDepGrad-${themeKey})`}
                    isAnimationActive={false}
                  />
                </AreaChart>
              ) : (
                <LineChart
                  key={`emp-crec-${themeKey}`}
                  data={companyTimeSeries}
                  margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={50}
                  />
                  <ReferenceLine y={0} stroke={axisColor} strokeDasharray="3 3" />
                  <Tooltip
                    content={(props) => (
                      <ClaChartTooltip
                        active={props.active}
                        payload={props.payload as never}
                        label={props.label}
                        isDark={isDark}
                        valueFormatter={(v) => formatPercent(v, 2, true)}
                      />
                    )}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey={metric === 'creditos' ? 'creditosYtd' : 'depositosYtd'}
                    name={`Crec. ${ytdTag} %`}
                    stroke="#FA1C71"
                    strokeWidth={2.8}
                    dot={{ r: 3.5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey={metric === 'creditos' ? 'creditosYoy' : 'depositosYoy'}
                    name="Crec. YoY 12M %"
                    stroke={palette[0]}
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey={metric === 'creditos' ? 'creditosMom' : 'depositosMom'}
                    name="Variación MoM %"
                    stroke="#00C8FF"
                    strokeWidth={1.8}
                    strokeDasharray="4 4"
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monthly Market Share Evolution */}
        <div className="cla-card p-4 lg:col-span-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                Evolución Mensual de Participación de Mercado (%)
              </h3>
              <p className="text-xs text-[var(--cla-text-muted)]">
                Cuota de {focusKpis.empresa} en{' '}
                {shareScope === 'segmento'
                  ? `su tipo de empresa (${focusKpis.tipo_institucion})`
                  : 'todo el Sistema Financiero'}
              </p>
            </div>
            <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden self-start shrink-0">
              <button
                type="button"
                onClick={() => setShareScope('segmento')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  shareScope === 'segmento'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                En {focusKpis.tipo_institucion}
              </button>
              <button
                type="button"
                onClick={() => setShareScope('sistema')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  shareScope === 'sistema'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                En Sistema
              </button>
            </div>
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                key={`emp-share-${themeKey}`}
                data={companyTimeSeries}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  domain={[
                    (dataMin: number) => Math.max(0, Math.floor((dataMin - 1) * 10) / 10),
                    (dataMax: number) => Math.ceil((dataMax + 1) * 10) / 10,
                  ]}
                  tickFormatter={(v) => `${Number(v).toFixed(2)}%`}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  content={(props) => (
                    <ClaChartTooltip
                      active={props.active}
                      payload={props.payload as never}
                      label={props.label}
                      isDark={isDark}
                      valueFormatter={(v) => formatPercent(v, 2)}
                    />
                  )}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey={shareScope === 'segmento' ? 'shareSegmentoCreditos' : 'shareSistemaCreditos'}
                  name="Cuota Créditos (%)"
                  stroke="#FA1C71"
                  strokeWidth={2.8}
                  dot={{ r: 3 }}
                  connectNulls
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey={shareScope === 'segmento' ? 'shareSegmentoDepositos' : 'shareSistemaDepositos'}
                  name="Cuota Depósitos (%)"
                  stroke="#00C8FF"
                  strokeWidth={2.4}
                  dot={{ r: 3 }}
                  connectNulls
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* NEW: Same-Office Growth Decomposition (Mismas Oficinas vs Aperturas vs Cierres) */}
      {sameOfficeSummary && sameOfficeSummary.baseTotal > 0 && (
        <div className="cla-card p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[var(--cla-border)]">
            <div className="flex items-start gap-2">
              <GitBranch className="w-4 h-4 text-[var(--cla-cyan)] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                  Descomposición de Crecimiento: Mismas Oficinas (Same-Office) vs Red ({baseTag})
                </h3>
                <p className="text-xs text-[var(--cla-text-muted)]">
                  Separa el crecimiento orgánico en agencias existentes ({sameOfficeSummary.sameOfficesCount} códigos SBS) del efecto por aperturas y cierres ({metricLabel})
                </p>
              </div>
            </div>
            <span
              className={`cla-badge self-start shrink-0 ${
                (sameOfficeSummary.sameGrowthPct ?? 0) >= 0 ? 'cla-badge-success' : 'cla-badge-danger'
              }`}
            >
              Same-Office: {formatPercent(sameOfficeSummary.sameGrowthPct, 1, true)}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-6 grid grid-cols-2 gap-3 cla-tabular">
              <div className="p-3 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)]">
                <div className="text-[11px] text-[var(--cla-text-muted)]">
                  Mismas Oficinas ({sameOfficeSummary.sameOfficesCount})
                </div>
                <div
                  className={`text-lg font-extrabold mt-0.5 ${
                    sameOfficeSummary.sameDelta >= 0 ? 'text-[var(--cla-green)]' : 'text-[var(--cla-magenta)]'
                  }`}
                >
                  {sameOfficeSummary.sameDelta >= 0 ? '+' : ''}
                  {formatPEN(sameOfficeSummary.sameDelta, { compact: true })}
                </div>
                <div className="text-[11px] text-[var(--cla-text-secondary)]">
                  {formatPercent(sameOfficeSummary.sameGrowthPct, 1, true)} ({formatPEN(sameOfficeSummary.sameBase, { compact: true })} → {formatPEN(sameOfficeSummary.sameCur, { compact: true })})
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)]">
                <div className="text-[11px] text-[var(--cla-text-muted)]">
                  Oficinas Nuevas (+{sameOfficeSummary.newOfficesCount})
                </div>
                <div className="text-lg font-extrabold text-[var(--cla-blue)] mt-0.5">
                  +{formatPEN(sameOfficeSummary.newImpact, { compact: true })}
                </div>
                <div className="text-[11px] text-[var(--cla-text-secondary)]">
                  Aporte de agencias abiertas desde {baseShortLabel}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)]">
                <div className="text-[11px] text-[var(--cla-text-muted)]">
                  Oficinas Cerradas (−{sameOfficeSummary.closedOfficesCount})
                </div>
                <div className="text-lg font-extrabold text-[var(--cla-amber)] mt-0.5">
                  {formatPEN(sameOfficeSummary.closedImpact, { compact: true })}
                </div>
                <div className="text-[11px] text-[var(--cla-text-secondary)]">
                  Saldo en {baseShortLabel} de oficinas sin reporte actual
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[var(--cla-info-bg)] border border-[var(--cla-cyan)]/40">
                <div className="text-[11px] font-semibold text-[var(--cla-info-text)]">
                  Variación Total Reportada
                </div>
                <div className="text-lg font-extrabold text-[var(--cla-text-heading)] mt-0.5">
                  {sameOfficeSummary.totalDelta >= 0 ? '+' : ''}
                  {formatPEN(sameOfficeSummary.totalDelta, { compact: true })}
                </div>
                <div className="text-[11px] text-[var(--cla-text-secondary)]">
                  {formatPercent(sameOfficeSummary.totalGrowthPct, 1, true)} neta ({baseTag})
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 h-[195px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  key={`same-ofic-${themeKey}`}
                  data={sameOfficeBridgeData}
                  layout="vertical"
                  margin={{ top: 4, right: 24, left: 6, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={formatAxisPEN}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    width={126}
                  />
                  <ReferenceLine x={0} stroke={axisColor} />
                  <Tooltip
                    content={(props) => (
                      <ClaChartTooltip
                        active={props.active}
                        payload={props.payload as never}
                        label={props.label}
                        isDark={isDark}
                        valueFormatter={(v) => `${v >= 0 ? '+' : ''}${formatPEN(v, { compact: true })}`}
                      />
                    )}
                  />
                  <Bar dataKey="delta" name="Impacto Δ (S/)" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                    {sameOfficeBridgeData.map((entry) => (
                      <Cell key={entry.label} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Loading / Error Banner for Geographic Markets */}
      {marketsError && (
        <div className="cla-card p-4 border-l-4 border-[var(--cla-magenta)] text-xs text-[var(--cla-danger-text)]">
          Error cargando detalle de mercados: {marketsError}
        </div>
      )}

      {loadingMarkets && !activePayload ? (
        <div className="cla-card p-12 flex flex-col items-center justify-center gap-3 text-[var(--cla-text-muted)]">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--cla-cyan)]" />
          <span className="text-xs font-medium">
            Calculando desempeño por {nivelLabel.toLowerCase()} de {filters.entidadFoco} frente a {referenceLabel}...
          </span>
        </div>
      ) : (
        <>
          {/* Row 3: Top Growing Markets vs Top Contracted Markets */}
          <div className="cla-card p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[var(--cla-border)]">
              <div>
                <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                  Principales Mercados de Crecimiento y Contraídos ({nivelLabel} · {metricLabel})
                </h3>
                <p className="text-xs text-[var(--cla-text-muted)]">
                  Variación {baseTag} ({formatPeriodoLong(data.activePeriodoKey)} vs {baseShortLabel}) · Haz clic en una barra para abrir Cobertura Geográfica
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 self-start shrink-0">
                <span className="text-xs text-[var(--cla-text-muted)]">Ordenar por:</span>
                <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setRankBy('delta')}
                    className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      rankBy === 'delta'
                        ? 'bg-[var(--cla-navy-btn)] text-white'
                        : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                    }`}
                  >
                    Δ Monto (S/)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRankBy('pct')}
                    className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      rankBy === 'pct'
                        ? 'bg-[var(--cla-navy-btn)] text-white'
                        : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                    }`}
                  >
                    % Variación
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Top Growing Markets */}
              <div className="lg:col-span-6 flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--cla-green)]">
                    <TrendingUp className="w-4 h-4" />
                    <span>Principales Mercados de Crecimiento (Top {topGrowthMarkets.length})</span>
                  </div>
                </div>

                {topGrowthMarkets.length === 0 ? (
                  <div className="flex-1 min-h-[240px] flex items-center justify-center rounded-lg border border-dashed border-[var(--cla-border)] text-xs text-[var(--cla-text-muted)] p-6 text-center">
                    No se registran mercados con crecimiento positivo para el filtro y base seleccionados.
                  </div>
                ) : (
                  <div className="h-[290px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        key={`top-grow-${themeKey}`}
                        data={topGrowthMarkets}
                        layout="vertical"
                        margin={{ top: 4, right: 64, left: 6, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                        <XAxis
                          type="number"
                          tickFormatter={(v) =>
                            rankBy === 'delta' ? formatAxisPEN(Number(v)) : `${Number(v).toFixed(0)}%`
                          }
                          tick={{ fill: axisColor, fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="label"
                          tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                          width={125}
                        />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const pt = payload[0].payload as EmpresaMarketComputedRow;
                            return (
                              <div className="rounded-lg border border-[#00C8FF] bg-[#003462] text-white px-3 py-2 text-xs shadow-lg cla-tabular">
                                <div className="font-bold text-[#00C8FF] mb-1">{pt.label}</div>
                                <div>Saldo actual: {formatPEN(pt.empresaActual, { compact: true })}</div>
                                <div className="text-emerald-300 font-semibold">
                                  Δ Empresa ({baseShortLabel}): +{formatPEN(pt.empresaDelta, { compact: true })} (
                                  {pt.empresaGrowthPct !== null
                                    ? formatPercent(pt.empresaGrowthPct, 1, true)
                                    : 'Nuevo'}
                                  )
                                </div>
                                <div>
                                  Crec. {referenceLabel}: {formatPercent(pt.mercadoGrowthPct, 1, true)}
                                </div>
                                <div>Share plaza: {formatPercent(pt.shareActual, 2)}</div>
                              </div>
                            );
                          }}
                        />
                        <Bar
                          dataKey={rankBy === 'delta' ? 'empresaDelta' : 'empresaGrowthPct'}
                          name={rankBy === 'delta' ? 'Δ Saldo (S/)' : `Crec. ${baseTag} %`}
                          fill="#0E9F6E"
                          radius={[0, 4, 4, 0]}
                          cursor={onNavigateGeo ? 'pointer' : 'default'}
                          onClick={(barData) => {
                            if (onNavigateGeo && barData?.departamento) {
                              onNavigateGeo(String(barData.departamento));
                            }
                          }}
                          isAnimationActive={false}
                        >
                          <LabelList
                            dataKey={rankBy === 'delta' ? 'empresaDelta' : 'empresaGrowthPct'}
                            position="right"
                            formatter={(val: unknown) =>
                              rankBy === 'delta'
                                ? `+${formatPEN(Number(val), { compact: true })}`
                                : formatPercent(Number(val), 1, true)
                            }
                            style={{ fill: axisColor, fontSize: 10.5, fontWeight: 600 }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Top Contracted Markets */}
              <div className="lg:col-span-6 flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--cla-magenta)]">
                    <TrendingDown className="w-4 h-4" />
                    <span>Principales Mercados Contraídos (Top {topContractedMarkets.length})</span>
                  </div>
                </div>

                {topContractedMarkets.length === 0 ? (
                  <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--cla-border)] bg-[var(--cla-success-bg)]/30 text-xs text-[var(--cla-text-secondary)] p-6 text-center">
                    <span className="font-bold text-[var(--cla-green)]">
                      Sin mercados contraídos ({baseTag})
                    </span>
                    <span>
                      {focusKpis.empresa} mantuvo o incrementó sus saldos de {metricLabel.toLowerCase()} en todos sus {nivelLabel.toLowerCase()}s.
                    </span>
                  </div>
                ) : (
                  <div className="h-[290px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        key={`top-contr-${themeKey}`}
                        data={topContractedMarkets}
                        layout="vertical"
                        margin={{ top: 4, right: 64, left: 6, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                        <XAxis
                          type="number"
                          domain={['dataMin', 0]}
                          tickFormatter={(v) =>
                            rankBy === 'delta' ? formatAxisPEN(Number(v)) : `${Number(v).toFixed(0)}%`
                          }
                          tick={{ fill: axisColor, fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="label"
                          tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                          width={125}
                        />
                        <ReferenceLine x={0} stroke={axisColor} />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const pt = payload[0].payload as EmpresaMarketComputedRow;
                            return (
                              <div className="rounded-lg border border-[#FA1C71] bg-[#003462] text-white px-3 py-2 text-xs shadow-lg cla-tabular">
                                <div className="font-bold text-[#00C8FF] mb-1">{pt.label}</div>
                                <div>Saldo actual: {formatPEN(pt.empresaActual, { compact: true })}</div>
                                <div>Saldo {baseShortLabel}: {formatPEN(pt.empresaBase, { compact: true })}</div>
                                <div className="text-pink-300 font-semibold">
                                  Δ Empresa: {formatPEN(pt.empresaDelta, { compact: true })} (
                                  {formatPercent(pt.empresaGrowthPct, 1, true)})
                                </div>
                                <div>
                                  Crec. {referenceLabel}: {formatPercent(pt.mercadoGrowthPct, 1, true)}
                                </div>
                              </div>
                            );
                          }}
                        />
                        <Bar
                          dataKey={rankBy === 'delta' ? 'empresaDelta' : 'empresaGrowthPct'}
                          name={rankBy === 'delta' ? 'Δ Saldo (S/)' : `Crec. ${baseTag} %`}
                          fill="#FA1C71"
                          radius={[4, 0, 0, 4]}
                          cursor={onNavigateGeo ? 'pointer' : 'default'}
                          onClick={(barData) => {
                            if (onNavigateGeo && barData?.departamento) {
                              onNavigateGeo(String(barData.departamento));
                            }
                          }}
                          isAnimationActive={false}
                        >
                          <LabelList
                            dataKey={rankBy === 'delta' ? 'empresaDelta' : 'empresaGrowthPct'}
                            content={(props) => {
                              const { x, y, width, height, value } = props;
                              if (
                                value === undefined ||
                                value === null ||
                                x === undefined ||
                                y === undefined ||
                                width === undefined ||
                                height === undefined
                              ) {
                                return null;
                              }
                              const nx = Number(x);
                              const ny = Number(y);
                              const nw = Number(width);
                              const nh = Number(height);
                              const zeroX = Math.max(nx, nx + nw);
                              const text =
                                rankBy === 'delta'
                                  ? formatPEN(Number(value), { compact: true })
                                  : formatPercent(Number(value), 1, true);
                              return (
                                <text
                                  x={zeroX + 6}
                                  y={ny + nh / 2 + 3.5}
                                  textAnchor="start"
                                  fill="#FA1C71"
                                  fontSize={10.5}
                                  fontWeight={700}
                                >
                                  {text}
                                </text>
                              );
                            }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Row 4: Scatter Plot (Annual Market Growth vs Annual Company Growth) + Quadrant Diagnostic */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="cla-card p-4 lg:col-span-8 flex flex-col">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                    Dispersión: Crecimiento Anual del Mercado vs {focusKpis.empresa} ({baseTag})
                  </h3>
                  <p className="text-xs text-[var(--cla-text-muted)]">
                    Cada burbuja representa {nivelMeta.articleSingular} (tamaño = saldo actual) · Arriba de la diagonal punteada (Y = X) gana cuota frente a {referenceLabel}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 self-start shrink-0">
                  <button
                    type="button"
                    onClick={() => setExcludeOutliers((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                      excludeOutliers
                        ? 'bg-[var(--cla-info-bg)] border-[var(--cla-cyan)] text-[var(--cla-info-text)]'
                        : 'bg-[var(--cla-bg)] border-[var(--cla-border)] text-[var(--cla-text-secondary)]'
                    }`}
                    title="Oculta plazas con saldo menor a S/ 100K, salidas totales (-100%) o variaciones extremas mayores a ±150%"
                  >
                    {excludeOutliers ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>Sin atípicos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowScatterLabels((v) => !v)}
                    className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                      showScatterLabels
                        ? 'bg-[var(--cla-navy-btn)] border-[var(--cla-navy-btn)] text-white'
                        : 'bg-[var(--cla-bg)] border-[var(--cla-border)] text-[var(--cla-text-secondary)]'
                    }`}
                  >
                    Etiquetas
                  </button>
                </div>
              </div>

              {hiddenOutliers.length > 0 && (
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-md bg-[var(--cla-warning-bg)] text-[var(--cla-warning-text)] text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {hiddenOutliers.length}{' '}
                      {hiddenOutliers.length === 1
                        ? 'plaza atípica/salida oculta'
                        : 'plazas atípicas/salidas ocultas'}{' '}
                      (
                      {hiddenOutliers
                        .slice(0, 3)
                        .map((o) => `${o.label}: ${formatPercent(o.empresaGrowthPct, 1, true)}`)
                        .join(', ')}
                      {hiddenOutliers.length > 3 ? '…' : ''})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExcludeOutliers(false)}
                    className="font-bold underline cursor-pointer shrink-0"
                  >
                    Mostrar todas
                  </button>
                </div>
              )}

              {scatterPoints.length === 0 ? (
                <div className="flex-1 min-h-[340px] flex items-center justify-center text-xs text-[var(--cla-text-muted)] text-center p-8">
                  Se requiere un periodo con historial comparable ({baseShortLabel}) para graficar la dispersión Mercado vs Empresa.
                </div>
              ) : (
                <div className="h-[380px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart key={`emp-scat-${themeKey}`} margin={{ top: 22, right: 24, left: 8, bottom: 22 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                      <XAxis
                        type="number"
                        dataKey="x"
                        domain={xDomain}
                        name={`Crec. ${referenceLabel}`}
                        tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                        tick={{ fill: axisColor, fontSize: 11 }}
                        label={{
                          value: `Crecimiento Anual del Mercado — ${referenceLabel} (${baseTag} %)`,
                          position: 'insideBottom',
                          offset: -12,
                          fill: axisColor,
                          fontSize: 11,
                          fontWeight: 600,
                        }}
                      />
                      <YAxis
                        type="number"
                        dataKey="y"
                        domain={yDomain}
                        name={`Crec. ${focusKpis.empresa}`}
                        tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                        tick={{ fill: axisColor, fontSize: 11 }}
                        width={54}
                        label={{
                          value: `Crec. ${focusKpis.empresa} (${baseTag} %)`,
                          angle: -90,
                          position: 'insideLeft',
                          offset: 6,
                          style: { textAnchor: 'middle', fill: axisColor, fontSize: 11, fontWeight: 600 },
                        }}
                      />
                      <ZAxis type="number" dataKey="z" range={[70, 520]} name="Saldo" />
                      <ReferenceLine x={0} stroke={axisColor} strokeDasharray="3 3" />
                      <ReferenceLine y={0} stroke={axisColor} strokeDasharray="3 3" />
                      {diagSegment && (
                        <ReferenceLine
                          segment={diagSegment}
                          stroke={isDark ? '#00C8FF' : '#003462'}
                          strokeDasharray="6 4"
                          strokeWidth={1.6}
                          ifOverflow="hidden"
                        />
                      )}
                      <Tooltip
                        cursor={{ strokeDasharray: '3 3' }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0].payload as EmpresaMarketComputedRow;
                          const qMeta = QUADRANT_META[pt.quadrant];
                          return (
                            <div className="rounded-lg border border-[#00C8FF] bg-[#003462] text-white px-3 py-2.5 text-xs shadow-xl cla-tabular w-64">
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="font-bold text-[#00C8FF] truncate">{pt.label}</span>
                                <span
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0"
                                  style={{ backgroundColor: qMeta.color, color: '#FFFFFF' }}
                                >
                                  {qMeta.short}
                                </span>
                              </div>
                              <div className="space-y-0.5">
                                <div className="flex justify-between">
                                  <span className="text-sky-200">Saldo Empresa:</span>
                                  <span className="font-semibold">
                                    {formatPEN(pt.empresaActual, { compact: true })}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-sky-200">Crec. Empresa ({baseTag}):</span>
                                  <span
                                    className={`font-bold ${
                                      (pt.empresaGrowthPct ?? 0) >= 0 ? 'text-emerald-300' : 'text-pink-300'
                                    }`}
                                  >
                                    {formatPercent(pt.empresaGrowthPct, 1, true)}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-sky-200">Crec. Mercado ({baseTag}):</span>
                                  <span className="font-semibold">
                                    {formatPercent(pt.mercadoGrowthPct, 1, true)}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-sky-200">Brecha (Emp − Merc):</span>
                                  <span
                                    className={`font-bold ${
                                      (pt.spreadPp ?? 0) >= 0 ? 'text-emerald-300' : 'text-pink-300'
                                    }`}
                                  >
                                    {formatPP(pt.spreadPp, 1)}
                                  </span>
                                </div>
                                <div className="flex justify-between pt-1 mt-1 border-t border-sky-700/70">
                                  <span className="text-sky-200">Share en Plaza:</span>
                                  <span className="font-semibold">
                                    {formatPercent(pt.shareActual, 2)}{' '}
                                    {pt.shareDeltaPp !== null && `(${formatPP(pt.shareDeltaPp, 2)})`}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-sky-200">Oficinas:</span>
                                  <span className="font-semibold">{formatInt(pt.oficinasActual)}</span>
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Scatter
                        data={scatterPoints}
                        name={`${nivelLabel}s`}
                        isAnimationActive={false}
                        cursor={onNavigateGeo ? 'pointer' : 'default'}
                        onClick={(pt) => {
                          const dep = (pt as { departamento?: string })?.departamento;
                          if (onNavigateGeo && dep) onNavigateGeo(dep);
                        }}
                      >
                        {scatterPoints.map((entry) => (
                          <Cell
                            key={entry.key}
                            fill={QUADRANT_META[entry.quadrant].color}
                            fillOpacity={0.84}
                            stroke={isDark ? '#0F172A' : '#FFFFFF'}
                            strokeWidth={1.5}
                          />
                        ))}
                        {showScatterLabels && (
                          <LabelList
                            dataKey="directLabel"
                            content={(labelProps) => {
                              const { x, y, value } = labelProps;
                              if (!value || x === undefined || y === undefined) return null;
                              const numX = Number(x);
                              const numY = Number(y);
                              if (!Number.isFinite(numX) || !Number.isFinite(numY)) return null;
                              return (
                                <text
                                  x={numX}
                                  y={numY - 11}
                                  textAnchor="middle"
                                  fill={isDark ? '#F1F5F9' : '#003462'}
                                  stroke={isDark ? '#16243A' : '#FFFFFF'}
                                  strokeWidth={3}
                                  paintOrder="stroke"
                                  fontSize={10.5}
                                  fontWeight={700}
                                  style={{ pointerEvents: 'none' }}
                                >
                                  {String(value)}
                                </text>
                              );
                            }}
                          />
                        )}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Scatter Footer Legend (includes diagonal Y = X legend pill without overlapping dots) */}
              <div className="mt-2 pt-2 border-t border-[var(--cla-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--cla-text-muted)]">
                <div className="flex flex-wrap items-center gap-3">
                  {(['outperform', 'lagging', 'defensive', 'alert'] as MarketQuadrant[]).map((q) => (
                    <span key={q} className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: QUADRANT_META[q].color }}
                      />
                      <span>{QUADRANT_META[q].short}</span>
                    </span>
                  ))}
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--cla-text-heading)]">
                    <span className="w-4 border-t-2 border-dashed border-[var(--cla-navy)] dark:border-[var(--cla-cyan)]" />
                    <span>Y = X (Igual al mercado)</span>
                  </span>
                </div>
                {newEntryCount > 0 && (
                  <span>
                    +{newEntryCount} {newEntryCount === 1 ? 'plaza nueva' : 'plazas nuevas'} sin saldo en {baseShortLabel}
                  </span>
                )}
              </div>
            </div>

            {/* Right Panel: Quadrant Diagnostic Summary */}
            <div className="cla-card p-4 lg:col-span-4 flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                  Diagnóstico Competitivo por Plaza
                </h3>
                <p className="text-xs text-[var(--cla-text-muted)] mt-0.5">
                  Distribución de {nivelMeta.articlePlural} frente a {referenceLabel} ({baseTag})
                </p>

                <div className="mt-3 space-y-2.5">
                  {quadrantSummary.map((q) => (
                    <div
                      key={q.quadrant}
                      className="p-2.5 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)] cla-tabular"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: q.meta.color }}
                          />
                          <span className="text-xs font-bold text-[var(--cla-text-heading)] truncate">
                            {q.meta.short}
                          </span>
                        </div>
                        <span className="text-xs font-extrabold text-[var(--cla-text-heading)]">
                          {q.count} {q.count === 1 ? 'plaza' : 'plazas'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--cla-text-muted)] mt-0.5">{q.meta.desc}</p>
                      <div className="flex items-center justify-between mt-1.5 text-[11px]">
                        <span className="text-[var(--cla-text-secondary)]">
                          Saldo: <strong className="text-[var(--cla-text)]">{formatPEN(q.saldo, { compact: true })}</strong>
                        </span>
                        <span className="font-semibold text-[var(--cla-text-heading)]">
                          {formatPercent(q.pctSaldo, 1)} cartera
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--cla-border)] overflow-hidden mt-1">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(q.count > 0 ? 3 : 0, q.pctSaldo))}%`,
                            backgroundColor: q.meta.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top Highlights */}
              <div className="space-y-2 pt-2 border-t border-[var(--cla-border)] cla-tabular">
                {topDriver && (
                  <div className="p-2.5 rounded-lg bg-[var(--cla-success-bg)] border border-[var(--cla-green)]/30">
                    <div className="flex items-center gap-1 text-[11px] font-bold text-[var(--cla-success-text)]">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>Mayor motor de crecimiento</span>
                    </div>
                    <div className="flex items-baseline justify-between mt-0.5 gap-2">
                      <span className="text-xs font-extrabold text-[var(--cla-text-heading)] truncate">
                        {topDriver.label}
                      </span>
                      <span className="text-xs font-bold text-[var(--cla-success-text)] shrink-0">
                        +{formatPEN(topDriver.empresaDelta, { compact: true })} (
                        {topDriver.empresaGrowthPct !== null
                          ? formatPercent(topDriver.empresaGrowthPct, 1, true)
                          : 'Nuevo'}
                        )
                      </span>
                    </div>
                  </div>
                )}

                {topRiskMarket && (
                  <div className="p-2.5 rounded-lg bg-[var(--cla-danger-bg)] border border-[var(--cla-magenta)]/30">
                    <div className="flex items-center gap-1 text-[11px] font-bold text-[var(--cla-danger-text)]">
                      <ArrowDownRight className="w-3.5 h-3.5" />
                      <span>
                        {topRiskMarket.empresaDelta < 0
                          ? 'Mayor contracción absoluta'
                          : 'Mayor brecha negativa vs mercado'}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between mt-0.5 gap-2">
                      <span className="text-xs font-extrabold text-[var(--cla-text-heading)] truncate">
                        {topRiskMarket.label}
                      </span>
                      <span className="text-xs font-bold text-[var(--cla-danger-text)] shrink-0">
                        {topRiskMarket.empresaDelta < 0
                          ? `${formatPEN(topRiskMarket.empresaDelta, { compact: true })} (${formatPercent(
                              topRiskMarket.empresaGrowthPct,
                              1,
                              true
                            )})`
                          : formatPP(topRiskMarket.spreadPp, 1)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Row 5: Executive Table of All Markets for Selected Company */}
          <ExecutiveTable
            title={`Desempeño Detallado por ${nivelLabel} — ${focusKpis.empresa} (${formatPeriodoLong(data.activePeriodoKey)})`}
            subtitle={`Comparativa ${metricLabel} (${baseTag}) frente a ${referenceLabel} · Haz clic en una plaza para inspeccionar su región en Cobertura Geográfica`}
            rows={marketRows}
            columns={tableColumns}
            rowKey={(r) => r.key}
            searchKeys={(r) => `${r.label} ${r.departamento} ${r.provincia ?? ''} ${r.distrito ?? ''}`}
            defaultSortKey="empresaActual"
            defaultSortDir="desc"
            highlightRow={(r) => r.quadrant === 'alert'}
            onRowClick={onNavigateGeo ? (r) => onNavigateGeo(r.departamento) : undefined}
            csvFilename={`analisis_empresa_${focusKpis.empresa.replace(/\s+/g, '_')}_${nivel}_${data.activePeriodoKey}.csv`}
          />
        </>
      )}
    </div>
  );
}
