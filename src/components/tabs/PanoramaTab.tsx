'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ComputedDashboardData } from '@/lib/analytics';
import { DashboardFilters, EntityComputedRow } from '@/types/sbs';
import {
  CLA_CHART_COLORS,
  formatAxisPEN,
  formatInt,
  formatPEN,
  formatPercent,
  formatPP,
  formatPeriodoLong,
  getHhiClassification,
  SEGMENT_COLORS,
  SEGMENT_COLORS_DARK,
} from '@/lib/format';
import { KpiCard } from '@/components/KpiCard';
import { ExecutiveTable, TableColumn } from '@/components/ExecutiveTable';
import { ClaChartTooltip } from '@/components/ClaChartTooltip';

interface PanoramaTabProps {
  data: ComputedDashboardData;
  filters: DashboardFilters;
  isDark: boolean;
  sidebarHidden?: boolean;
  onSelectFocusEntity: (empresa: string) => void;
  onInspectCompany?: (empresa: string) => void;
  onOpenMethodology?: () => void;
}

export function PanoramaTab({
  data,
  filters,
  isDark,
  sidebarHidden = false,
  onSelectFocusEntity,
  onInspectCompany,
  onOpenMethodology,
}: PanoramaTabProps) {
  const [seriesMode, setSeriesMode] = useState<'saldos' | 'ytd' | 'yoy'>('saldos');
  const [segGrowthMode, setSegGrowthMode] = useState<'ytd' | 'yoy'>('ytd');
  const [segOrganicMode, setSegOrganicMode] = useState(false);
  const [expandedSegments, setExpandedSegments] = useState<Set<string>>(new Set());

  const palette = isDark ? CLA_CHART_COLORS.dark : CLA_CHART_COLORS.light;
  const segPalette = isDark ? SEGMENT_COLORS_DARK : SEGMENT_COLORS;
  const gridColor = isDark ? 'rgba(148,163,184,0.16)' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const themeKey = isDark ? 'dark' : 'light';

  const scopeLabel =
    filters.tipoInstitucion === 'ALL' ? 'Sistema Financiero' : filters.tipoInstitucion;
  const ytdTag = `vs ${data.ytdBaseLabel}`;

  const { scopeKpis, focusKpis } = data;
  const hhiMeta = getHhiClassification(scopeKpis.hhiCreditos);

  // Top growth contributor in scope (by pp contribution YTD)
  const topContributor = useMemo(() => {
    const useSys = filters.tipoInstitucion === 'ALL';
    const withAttr = data.entitiesInScope
      .map((e) => ({
        empresa: e.empresa,
        pp: useSys ? e.contribucionSistemaYtdPp : e.contribucionSegmentoYtdPp,
      }))
      .filter((x) => x.pp !== null && x.pp > 0)
      .sort((a, b) => (b.pp ?? 0) - (a.pp ?? 0));
    return withAttr[0] ?? null;
  }, [data.entitiesInScope, filters.tipoInstitucion]);

  // Top 8 attribution bars for scope
  const attributionData = useMemo(() => {
    const useSys = filters.tipoInstitucion === 'ALL';
    return data.entitiesInScope
      .map((e) => ({
        empresa: e.empresa,
        pp: useSys ? e.contribucionSistemaYtdPp : e.contribucionSegmentoYtdPp,
        creditos: e.creditos,
        isFocus: e.isFocus,
      }))
      .filter((x) => x.pp !== null && Math.abs(x.pp) >= 0.01)
      .sort((a, b) => Math.abs(b.pp ?? 0) - Math.abs(a.pp ?? 0))
      .slice(0, 8)
      .sort((a, b) => (b.pp ?? 0) - (a.pp ?? 0));
  }, [data.entitiesInScope, filters.tipoInstitucion]);

  const toggleSegment = (seg: string) => {
    setExpandedSegments((prev) => {
      const next = new Set(prev);
      if (next.has(seg)) next.delete(seg);
      else next.add(seg);
      return next;
    });
  };

  const allExpanded =
    data.segmentBreakdown.length > 0 && expandedSegments.size >= data.segmentBreakdown.length;

  const toggleAllSegments = () => {
    if (allExpanded) {
      setExpandedSegments(new Set());
    } else {
      setExpandedSegments(new Set(data.segmentBreakdown.map((s) => s.tipo_institucion)));
    }
  };

  const columns: TableColumn<EntityComputedRow>[] = [
    {
      key: 'empresa',
      label: 'Entidad Financiera',
      sortValue: (r) => r.empresa,
      render: (r) => (
        <div className="flex items-center gap-2 min-w-[175px]">
          <span className="font-medium text-[var(--cla-text)]">{r.empresa}</span>
          {r.isFocus && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-[#FA1C71] text-white shrink-0">
              Foco
            </span>
          )}
        </div>
      ),
      csvValue: (r) => r.empresa,
      footerRender: (rows) => `Total (${rows.length} entidades)`,
    },
    {
      key: 'tipo',
      label: 'Segmento',
      sortValue: (r) => r.tipo_institucion,
      render: (r) => (
        <span className="cla-badge cla-badge-info text-[11px]">{r.tipo_institucion}</span>
      ),
      csvValue: (r) => r.tipo_institucion,
    },
    {
      key: 'creditos',
      label: 'Créditos Directos',
      align: 'right',
      sortValue: (r) => r.creditos,
      render: (r) => (
        <span className="font-semibold">{formatPEN(r.creditos, { compact: true })}</span>
      ),
      csvValue: (r) => Math.round(r.creditos * 1000),
      footerRender: (rows) =>
        formatPEN(
          rows.reduce((s, r) => s + r.creditos, 0),
          { compact: true }
        ),
    },
    {
      key: 'creditosYtd',
      label: `Créd. ${ytdTag}`,
      align: 'right',
      sortValue: (r) => r.creditosYtdPct,
      render: (r) => {
        if (r.creditosYtdPct === null) return <span className="text-[var(--cla-text-muted)]">N/D</span>;
        return (
          <span
            className={`cla-badge ${
              r.creditosYtdPct >= 0 ? 'cla-badge-success' : 'cla-badge-danger'
            }`}
          >
            {formatPercent(r.creditosYtdPct, 1, true)}
          </span>
        );
      },
      csvValue: (r) => (r.creditosYtdPct !== null ? Number(r.creditosYtdPct.toFixed(2)) : ''),
      footerRender: () => formatPercent(scopeKpis.creditosYtd, 1, true),
    },
    {
      key: 'creditosYoy',
      label: 'Créd. YoY %',
      align: 'right',
      optional: true,
      sortValue: (r) => r.creditosYoyPct,
      render: (r) => {
        if (r.creditosYoyPct === null) return <span className="text-[var(--cla-text-muted)]">N/D</span>;
        return (
          <span
            className={`cla-badge ${
              r.creditosYoyPct >= 0 ? 'cla-badge-success' : 'cla-badge-danger'
            }`}
          >
            {formatPercent(r.creditosYoyPct, 1, true)}
          </span>
        );
      },
      csvValue: (r) => (r.creditosYoyPct !== null ? Number(r.creditosYoyPct.toFixed(2)) : ''),
      footerRender: () => formatPercent(scopeKpis.creditosYoy, 1, true),
    },
    {
      key: 'momentum',
      label: 'Momentum (3M-YoY)',
      align: 'right',
      optional: true,
      sortValue: (r) => r.creditosMomentumPp,
      render: (r) =>
        r.creditosMomentumPp === null ? (
          <span className="text-[var(--cla-text-muted)]">N/D</span>
        ) : (
          <span
            className={`font-semibold ${
              r.creditosMomentumPp >= 0 ? 'text-[var(--cla-green)]' : 'text-[var(--cla-magenta)]'
            }`}
          >
            {formatPP(r.creditosMomentumPp, 1)}
          </span>
        ),
      csvValue: (r) => (r.creditosMomentumPp !== null ? Number(r.creditosMomentumPp.toFixed(2)) : ''),
      footerRender: () => formatPP(scopeKpis.creditosMomentumPp, 1),
    },
    {
      key: 'creditosMom',
      label: 'Créd. MoM %',
      align: 'right',
      optional: true,
      sortValue: (r) => r.creditosMomPct,
      render: (r) => (
        <span className="text-xs text-[var(--cla-text-secondary)]">
          {formatPercent(r.creditosMomPct, 1, true)}
        </span>
      ),
      csvValue: (r) => (r.creditosMomPct !== null ? Number(r.creditosMomPct.toFixed(2)) : ''),
      footerRender: () => formatPercent(scopeKpis.creditosMom, 1, true),
    },
    {
      key: 'depositos',
      label: 'Depósitos Totales',
      align: 'right',
      optional: true,
      sortValue: (r) => r.depositos,
      render: (r) => formatPEN(r.depositos, { compact: true }),
      csvValue: (r) => Math.round(r.depositos * 1000),
      footerRender: (rows) =>
        formatPEN(
          rows.reduce((s, r) => s + r.depositos, 0),
          { compact: true }
        ),
    },
    {
      key: 'depositosYtd',
      label: `Dep. ${ytdTag}`,
      align: 'right',
      optional: true,
      sortValue: (r) => r.depositosYtdPct,
      render: (r) => {
        if (r.depositosYtdPct === null) return <span className="text-[var(--cla-text-muted)]">N/D</span>;
        return (
          <span
            className={`cla-badge ${
              r.depositosYtdPct >= 0 ? 'cla-badge-success' : 'cla-badge-danger'
            }`}
          >
            {formatPercent(r.depositosYtdPct, 1, true)}
          </span>
        );
      },
      csvValue: (r) => (r.depositosYtdPct !== null ? Number(r.depositosYtdPct.toFixed(2)) : ''),
      footerRender: () => formatPercent(scopeKpis.depositosYtd, 1, true),
    },
    {
      key: 'contribucion',
      label: `Aporte ${filters.tipoInstitucion === 'ALL' ? 'Sist.' : 'Seg.'} (pp)`,
      align: 'right',
      sortValue: (r) =>
        filters.tipoInstitucion === 'ALL' ? r.contribucionSistemaYtdPp : r.contribucionSegmentoYtdPp,
      render: (r) => {
        const val =
          filters.tipoInstitucion === 'ALL'
            ? r.contribucionSistemaYtdPp
            : r.contribucionSegmentoYtdPp;
        if (val === null) return <span className="text-[var(--cla-text-muted)]">N/D</span>;
        return (
          <span
            className={`font-semibold ${
              val >= 0 ? 'text-[var(--cla-green)]' : 'text-[var(--cla-magenta)]'
            }`}
          >
            {formatPP(val, 2)}
          </span>
        );
      },
      csvValue: (r) => {
        const val =
          filters.tipoInstitucion === 'ALL'
            ? r.contribucionSistemaYtdPp
            : r.contribucionSegmentoYtdPp;
        return val !== null ? Number(val.toFixed(3)) : '';
      },
    },
    {
      key: 'shareSys',
      label: 'Share Sist.',
      align: 'right',
      sortValue: (r) => r.shareCreditosSistema,
      render: (r) => formatPercent(r.shareCreditosSistema, 2),
      csvValue: (r) => Number(r.shareCreditosSistema.toFixed(3)),
      footerRender: (rows) =>
        formatPercent(
          rows.reduce((s, r) => s + r.shareCreditosSistema, 0),
          1
        ),
    },
    {
      key: 'oficinas',
      label: 'Oficinas',
      align: 'right',
      optional: true,
      sortValue: (r) => r.oficinas,
      render: (r) => formatInt(r.oficinas),
      csvValue: (r) => r.oficinas,
      footerRender: (rows) => formatInt(rows.reduce((s, r) => s + r.oficinas, 0)),
    },
    {
      key: 'saldoOficina',
      label: 'Saldo / Oficina',
      align: 'right',
      sortValue: (r) => r.creditosPorOficina,
      render: (r) => formatPEN(r.creditosPorOficina, { compact: true }),
      csvValue: (r) =>
        r.creditosPorOficina !== null ? Math.round(r.creditosPorOficina * 1000) : '',
      footerRender: () => formatPEN(scopeKpis.creditosPorOficina, { compact: true }),
    },
  ];

  const hasYoYSeries = data.systemTimeSeries.some((d) => d.creditosYoy !== null);
  const hasYtdSeries = data.systemTimeSeries.some((d) => d.creditosYtd !== null);
  const canShowSegGrowth = segGrowthMode === 'ytd' ? data.hasYTD : data.hasYoY;

  const kpiGridClass = sidebarHidden
    ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4'
    : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5 gap-4';

  const segBarKeyCred =
    segGrowthMode === 'ytd'
      ? segOrganicMode
        ? 'creditosYtdOrganic'
        : 'creditosYtd'
      : segOrganicMode
        ? 'creditosYoyOrganic'
        : 'creditosYoy';

  return (
    <div className="space-y-5">
      {/* Executive Automated Narrative Strip */}
      <div className="cla-card p-3.5 bg-gradient-to-r from-[var(--cla-surface)] via-[var(--cla-surface)] to-[var(--cla-info-bg)]/40 border-l-4 border-l-[var(--cla-cyan)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-start gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-[var(--cla-cyan)] shrink-0 mt-0.5" />
            <div className="space-y-1 text-[var(--cla-text-secondary)] leading-relaxed">
              <div className="font-bold text-[var(--cla-text-heading)]">
                Lectura Ejecutiva · {scopeLabel} ({formatPeriodoLong(data.activePeriodoKey)})
              </div>
              <p className="cla-tabular">
                Cartera de <strong className="text-[var(--cla-text)]">{formatPEN(scopeKpis.creditos, { compact: true })}</strong>{' '}
                ({formatPercent(scopeKpis.creditosYtd, 1, true)} {ytdTag}, {formatPercent(scopeKpis.creditosYoy, 1, true)} YoY)
                {scopeKpis.creditosMomentumPp !== null && (
                  <>
                    {' · '}Momentum 3M:{' '}
                    <strong
                      className={
                        scopeKpis.creditosMomentumPp >= 0
                          ? 'text-[var(--cla-green)]'
                          : 'text-[var(--cla-magenta)]'
                      }
                    >
                      {scopeKpis.creditosMomentumPp >= 0 ? 'Acelerando' : 'Desacelerando'} (
                      {formatPP(scopeKpis.creditosMomentumPp, 1)})
                    </strong>
                  </>
                )}
                {' · '}Concentración HHI <strong className="text-[var(--cla-text)]">{formatInt(scopeKpis.hhiCreditos)}</strong>{' '}
                ({hhiMeta.short}, CR3: {formatPercent(scopeKpis.cr3Creditos, 1)}).
                {topContributor && (
                  <>
                    {' '}Mayor motor de crecimiento:{' '}
                    <strong className="text-[var(--cla-text)]">{topContributor.empresa}</strong> (
                    {formatPP(topContributor.pp, 2)}).
                  </>
                )}
              </p>
            </div>
          </div>

          {data.compositionEvents.length > 0 && onOpenMethodology && (
            <button
              type="button"
              onClick={onOpenMethodology}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[var(--cla-warning-bg)] text-[var(--cla-warning-text)] text-[11px] font-bold shrink-0 self-start md:self-center cursor-pointer hover:brightness-95"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>{data.compositionEvents.length} cambios de composición SBS</span>
            </button>
          )}
        </div>
      </div>

      {/* Row of 5 Executive KPI Cards */}
      <div className={kpiGridClass}>
        <KpiCard
          label={`Créditos Directos · ${scopeLabel}`}
          value={formatPEN(scopeKpis.creditos, { compact: true })}
          sublabel={`${scopeKpis.numEntidades} entidades activas · HHI ${formatInt(scopeKpis.hhiCreditos)} (CR3 ${formatPercent(scopeKpis.cr3Creditos, 1)})`}
          yoyPct={scopeKpis.creditosYoy}
          ytdPct={scopeKpis.creditosYtd}
          ytdLabel={ytdTag}
          momPct={scopeKpis.creditosMom}
          extraPill={
            scopeKpis.creditosMomentumPp !== null
              ? {
                  text: `Mom. 3M ${formatPP(scopeKpis.creditosMomentumPp, 1)}`,
                  className:
                    scopeKpis.creditosMomentumPp >= 0 ? 'cla-badge-success' : 'cla-badge-warning',
                  title: `Tasa anualizada 3M (${formatPercent(scopeKpis.creditos3mAnnPct, 1, true)}) menos YoY 12M`,
                }
              : undefined
          }
          accent="default"
        />

        <KpiCard
          label={`Depósitos Totales · ${scopeLabel}`}
          value={formatPEN(scopeKpis.depositos, { compact: true })}
          sublabel={`LDR: ${formatPercent(scopeKpis.ldr, 1)} · CASA: ${formatPercent(scopeKpis.casaPct, 1)}`}
          yoyPct={scopeKpis.depositosYoy}
          ytdPct={scopeKpis.depositosYtd}
          ytdLabel={ytdTag}
          momPct={scopeKpis.depositosMom}
          accent="cyan"
        />

        <KpiCard
          label={`Créditos · ${focusKpis.empresa}`}
          value={focusKpis.present ? formatPEN(focusKpis.creditos, { compact: true }) : 'Sin datos'}
          sublabel={
            focusKpis.present
              ? `Depósitos: ${formatPEN(focusKpis.depositos, { compact: true })} · ${formatInt(focusKpis.oficinas)} ofic.`
              : 'Sin presencia en el filtro actual'
          }
          yoyPct={focusKpis.present ? focusKpis.creditosYoy : null}
          ytdPct={focusKpis.present ? focusKpis.creditosYtd : null}
          ytdLabel={ytdTag}
          momPct={focusKpis.present ? focusKpis.creditosMom : null}
          accent="magenta"
          badgeTag="Foco"
        />

        <KpiCard
          label={`Market Share (${focusKpis.tipo_institucion})`}
          value={focusKpis.present ? formatPercent(focusKpis.shareSegmentoCreditos, 2) : '—'}
          sublabel={
            focusKpis.present
              ? `Rank #${focusKpis.rankSegmento ?? '—'} de ${focusKpis.totalSegmentoEntities} en ${focusKpis.tipo_institucion} · ${formatPercent(focusKpis.shareSistemaCreditos, 2)} sist.`
              : 'Sin presencia en el filtro actual'
          }
          deltaPp={focusKpis.present ? focusKpis.shareSegmentoCreditosDeltaPp : null}
          deltaPpLabel="YoY"
          ytdDeltaPp={focusKpis.present ? focusKpis.shareSegmentoCreditosYtdDeltaPp : null}
          ytdLabel={ytdTag}
          accent="green"
          progressPct={focusKpis.present ? focusKpis.shareSegmentoCreditos : null}
          progressLabel={`Cuota en ${focusKpis.tipo_institucion}`}
        />

        <KpiCard
          label="Saldo Promedio por Oficina"
          value={formatPEN(scopeKpis.creditosPorOficina, { compact: true })}
          sublabel={`Red: ${formatInt(scopeKpis.oficinas)} ofic. · Foco: ${formatPEN(focusKpis.creditosPorOficina, { compact: true })}/of.`}
          yoyPct={scopeKpis.creditosPorOficinaYoy}
          ytdPct={scopeKpis.creditosPorOficinaYtd}
          ytdLabel={ytdTag}
          accent="default"
        />
      </div>

      {/* Main Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Evolution Time Series */}
        <div className="cla-card p-4 lg:col-span-7 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                Evolución Histórica de Créditos y Depósitos
              </h3>
              <p className="text-xs text-[var(--cla-text-muted)]">
                {scopeLabel} · {filters.departamento === 'ALL' ? 'Nivel Nacional' : filters.departamento}
                {seriesMode === 'ytd' && ` · Crecimiento acumulado ${ytdTag}`}
                {seriesMode === 'yoy' && ' · Variación interanual 12 meses (YoY)'}
              </p>
            </div>
            <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden self-start shrink-0">
              <button
                type="button"
                onClick={() => setSeriesMode('saldos')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  seriesMode === 'saldos'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Saldos (S/)
              </button>
              <button
                type="button"
                onClick={() => setSeriesMode('ytd')}
                disabled={!hasYtdSeries}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                  seriesMode === 'ytd'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                {ytdTag} %
              </button>
              <button
                type="button"
                onClick={() => setSeriesMode('yoy')}
                disabled={!hasYoYSeries}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                  seriesMode === 'yoy'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                YoY 12M %
              </button>
            </div>
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {seriesMode === 'saldos' ? (
                <AreaChart
                  key={`evo-saldos-${themeKey}`}
                  data={data.systemTimeSeries}
                  margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id={`gradCred-${themeKey}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={palette[0]} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={palette[0]} stopOpacity={0.03} />
                    </linearGradient>
                    <linearGradient id={`gradDep-${themeKey}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={palette[1]} stopOpacity={0.26} />
                      <stop offset="95%" stopColor={palette[1]} stopOpacity={0.02} />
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
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                  <Area
                    type="monotone"
                    dataKey="creditos"
                    name="Créditos Directos"
                    stroke={palette[0]}
                    strokeWidth={2.5}
                    fill={`url(#gradCred-${themeKey})`}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="depositos"
                    name="Depósitos Totales"
                    stroke={palette[1]}
                    strokeWidth={2.5}
                    fill={`url(#gradDep-${themeKey})`}
                    isAnimationActive={false}
                  />
                </AreaChart>
              ) : seriesMode === 'ytd' ? (
                <LineChart
                  key={`evo-ytd-${themeKey}`}
                  data={data.systemTimeSeries.filter((d) => d.creditosYtd !== null || d.depositosYtd !== null)}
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
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                  <Line
                    type="monotone"
                    dataKey="creditosYtd"
                    name={`Créditos ${ytdTag} %`}
                    stroke={palette[0]}
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="depositosYtd"
                    name={`Depósitos ${ytdTag} %`}
                    stroke={palette[1]}
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                </LineChart>
              ) : (
                <LineChart
                  key={`evo-yoy-${themeKey}`}
                  data={data.systemTimeSeries.filter((d) => d.creditosYoy !== null || d.depositosYoy !== null)}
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
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                  <Line
                    type="monotone"
                    dataKey="creditosYoy"
                    name="Créditos YoY %"
                    stroke={palette[0]}
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="depositosYoy"
                    name="Depósitos YoY %"
                    stroke={palette[1]}
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Growth by Segment (vs Dic 25 & YoY + Same-Entity Organic toggle) */}
        <div className="cla-card p-4 lg:col-span-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                Crecimiento por Tipo de Institución
              </h3>
              <p className="text-xs text-[var(--cla-text-muted)]">
                {segGrowthMode === 'ytd' ? `${ytdTag}` : 'YoY 12M'} ·{' '}
                {segOrganicMode
                  ? 'Solo entidades comparables (Same-Entity)'
                  : 'Total reportado del segmento'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 self-start shrink-0">
              <button
                type="button"
                onClick={() => setSegOrganicMode((v) => !v)}
                title="Excluye distorsiones por cambios de licencia o salidas del sistema"
                className={`px-2 py-1 text-[11px] font-semibold rounded border cursor-pointer whitespace-nowrap transition-colors ${
                  segOrganicMode
                    ? 'bg-[var(--cla-info-bg)] border-[var(--cla-cyan)] text-[var(--cla-info-text)]'
                    : 'bg-[var(--cla-bg)] border-[var(--cla-border)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Orgánico
              </button>
              <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setSegGrowthMode('ytd')}
                  className={`px-2 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    segGrowthMode === 'ytd'
                      ? 'bg-[var(--cla-navy-btn)] text-white'
                      : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                  }`}
                >
                  {ytdTag}
                </button>
                <button
                  type="button"
                  onClick={() => setSegGrowthMode('yoy')}
                  className={`px-2 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    segGrowthMode === 'yoy'
                      ? 'bg-[var(--cla-navy-btn)] text-white'
                      : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                  }`}
                >
                  YoY 12M
                </button>
              </div>
            </div>
          </div>

          {!canShowSegGrowth ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--cla-text-muted)] text-center p-6">
              Selecciona un periodo de 2026 (Ene 2026 en adelante) para comparar crecimiento anual frente a 2025.
            </div>
          ) : (
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  key={`seg-growth-${themeKey}`}
                  data={data.segmentBreakdown}
                  layout="vertical"
                  margin={{ top: 4, right: 18, left: 6, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="tipo_institucion"
                    tick={{ fill: axisColor, fontSize: 12, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    width={92}
                  />
                  <ReferenceLine x={0} stroke={axisColor} />
                  <Tooltip
                    content={(props) => (
                      <ClaChartTooltip
                        active={props.active}
                        payload={props.payload as never}
                        label={props.label}
                        isDark={isDark}
                        valueFormatter={(v) => formatPercent(v, 2, true)}
                        extraRows={(items) => {
                          const row = items[0]?.payload as
                            | (typeof data.segmentBreakdown)[number]
                            | undefined;
                          if (!row) return [];
                          const extras: { label: string; value: string; accent?: string }[] = [];
                          const orgVal =
                            segGrowthMode === 'ytd'
                              ? row.creditosYtdOrganic
                              : row.creditosYoyOrganic;
                          if (!segOrganicMode && orgVal !== null) {
                            extras.push({
                              label: 'Créd. Orgánico (Same-Entity)',
                              value: formatPercent(orgVal, 1, true),
                              accent: '#6EE7B7',
                            });
                          }
                          if (row.exitedEntitiesYtd.length > 0) {
                            extras.push({
                              label: 'Salidas / cambios',
                              value: row.exitedEntitiesYtd.join(', '),
                              accent: '#FCD34D',
                            });
                          }
                          return extras;
                        }}
                      />
                    )}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey={segBarKeyCred}
                    name={
                      segOrganicMode
                        ? `Créditos Orgánico ${segGrowthMode === 'ytd' ? ytdTag : 'YoY'} %`
                        : segGrowthMode === 'ytd'
                          ? `Créditos ${ytdTag} %`
                          : 'Créditos YoY %'
                    }
                    fill={palette[0]}
                    radius={[0, 4, 4, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey={segGrowthMode === 'ytd' ? 'depositosYtd' : 'depositosYoy'}
                    name={segGrowthMode === 'ytd' ? `Depósitos ${ytdTag} %` : 'Depósitos YoY %'}
                    fill={palette[1]}
                    radius={[0, 4, 4, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Main Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Expandable Summary by Type of Institution + Donut */}
        <div className="cla-card p-4 lg:col-span-7 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                Resumen por Tipo de Empresa (Estructura y Concentración HHI)
              </h3>
              <p className="text-xs text-[var(--cla-text-muted)]">
                Haz clic en cualquier segmento para desplegar sus entidades · Créditos Directos ({formatPeriodoLong(data.activePeriodoKey)})
              </p>
            </div>
            <button
              type="button"
              onClick={toggleAllSegments}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] hover:border-[var(--cla-blue)] text-xs font-semibold text-[var(--cla-text-secondary)] transition-colors cursor-pointer self-start shrink-0 whitespace-nowrap"
            >
              {allExpanded ? (
                <>
                  <ChevronsDownUp className="w-3.5 h-3.5" />
                  <span>Colapsar todo</span>
                </>
              ) : (
                <>
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                  <span>Expandir todo</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <div className="xl:col-span-4 h-[215px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart key={`pie-${themeKey}`}>
                  <Pie
                    data={data.segmentBreakdown}
                    dataKey="creditos"
                    nameKey="tipo_institucion"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={80}
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    {data.segmentBreakdown.map((entry, idx) => (
                      <Cell
                        key={entry.tipo_institucion}
                        fill={segPalette[entry.tipo_institucion] ?? palette[idx % palette.length]}
                        cursor="pointer"
                        onClick={() => toggleSegment(entry.tipo_institucion)}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    content={(props) => (
                      <ClaChartTooltip
                        active={props.active}
                        payload={props.payload as never}
                        isDark={isDark}
                        valueFormatter={(v) => formatPEN(v, { compact: true })}
                        extraRows={(items) => {
                          const row = items[0]?.payload as
                            | (typeof data.segmentBreakdown)[number]
                            | undefined;
                          if (!row) return [];
                          return [
                            { label: 'Share Sistema', value: formatPercent(row.shareCreditos, 1) },
                            { label: 'HHI Segmento', value: formatInt(row.hhiCreditos) },
                          ];
                        }}
                      />
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="xl:col-span-8 space-y-1.5">
              {data.segmentBreakdown.map((seg, idx) => {
                const color = segPalette[seg.tipo_institucion] ?? palette[idx % palette.length];
                const isExpanded = expandedSegments.has(seg.tipo_institucion);

                return (
                  <div
                    key={seg.tipo_institucion}
                    className="rounded-lg border border-[var(--cla-border)] bg-[var(--cla-bg)] overflow-hidden transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSegment(seg.tipo_institucion)}
                      aria-expanded={isExpanded}
                      className="w-full flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs py-2 px-2.5 hover:bg-[var(--cla-surface-hover)] transition-colors cursor-pointer cla-tabular text-left"
                    >
                      <div className="flex items-center gap-2 min-w-[130px]">
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-[var(--cla-blue)] shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--cla-text-muted)] shrink-0" />
                        )}
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <span className="font-bold text-[var(--cla-text-heading)] whitespace-nowrap">
                          {seg.tipo_institucion}
                        </span>
                        <span className="text-[11px] text-[var(--cla-text-muted)] shrink-0">
                          ({seg.numEntidades})
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 ml-auto">
                        <span className="font-bold text-[var(--cla-text-heading)] whitespace-nowrap">
                          {formatPEN(seg.creditos, { compact: true })}
                        </span>
                        <span className="w-11 text-right font-semibold text-[var(--cla-text-secondary)]">
                          {formatPercent(seg.shareCreditos, 1)}
                        </span>
                        {seg.creditosYtd !== null ? (
                          <span
                            title={`Crecimiento ${ytdTag} · HHI ${formatInt(seg.hhiCreditos)}`}
                            className={`cla-badge text-[11px] min-w-[58px] justify-center whitespace-nowrap ${
                              seg.creditosYtd >= 0 ? 'cla-badge-success' : 'cla-badge-danger'
                            }`}
                          >
                            {formatPercent(seg.creditosYtd, 1, true)}
                          </span>
                        ) : (
                          <span className="text-[11px] text-[var(--cla-text-muted)] min-w-[44px] text-right">
                            N/D
                          </span>
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-[var(--cla-border)] bg-[var(--cla-surface)] max-h-60 overflow-y-auto">
                        <div className="grid grid-cols-12 gap-1 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--cla-text-muted)] border-b border-[var(--cla-border)] bg-[var(--cla-table-stripe)]">
                          <span className="col-span-5">Empresa</span>
                          <span className="col-span-3 text-right">Créditos</span>
                          <span className="col-span-2 text-right">% Tipo</span>
                          <span className="col-span-2 text-right">{ytdTag}</span>
                        </div>
                        <div className="divide-y divide-[var(--cla-border)]">
                          {seg.entities.map((ent) => (
                            <div
                              key={ent.empresa}
                              onClick={() =>
                                onInspectCompany ? onInspectCompany(ent.empresa) : onSelectFocusEntity(ent.empresa)
                              }
                              title={`Ver análisis detallado de ${ent.empresa}`}
                              className={`grid grid-cols-12 gap-1 items-center px-3 py-1.5 text-xs cla-tabular cursor-pointer transition-colors hover:bg-[var(--cla-surface-hover)] ${
                                ent.isFocus ? 'bg-[var(--cla-info-bg)] font-semibold' : ''
                              }`}
                            >
                              <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                                <span className="truncate text-[var(--cla-text)]" title={ent.empresa}>
                                  {ent.empresa}
                                </span>
                                {ent.isFocus && (
                                  <span className="px-1 py-0.2 text-[9px] font-bold uppercase rounded bg-[#FA1C71] text-white shrink-0">
                                    Foco
                                  </span>
                                )}
                                <ArrowUpRight className="w-3 h-3 text-[var(--cla-text-muted)] shrink-0 opacity-60" />
                              </div>
                              <span className="col-span-3 text-right font-semibold text-[var(--cla-text-heading)]">
                                {formatPEN(ent.creditos, { compact: true })}
                              </span>
                              <span className="col-span-2 text-right text-[var(--cla-text-secondary)]">
                                {formatPercent(ent.shareCreditosSegmento, 1)}
                              </span>
                              <span
                                className={`col-span-2 text-right font-semibold ${
                                  ent.creditosYtdPct === null
                                    ? 'text-[var(--cla-text-muted)]'
                                    : ent.creditosYtdPct >= 0
                                      ? 'text-[var(--cla-green)]'
                                      : 'text-[var(--cla-magenta)]'
                                }`}
                              >
                                {formatPercent(ent.creditosYtdPct, 1, true)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Saldo Promedio por Oficina según Segmento */}
        <div className="cla-card p-4 lg:col-span-5 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Saldo Promedio por Oficina según Segmento
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              Cartera promedio de Créditos Directos por agencia operativa (S/ por oficina)
            </p>
          </div>
          <div className="h-[250px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                key={`saldo-ofic-${themeKey}`}
                data={data.segmentBreakdown}
                margin={{ top: 8, right: 12, left: 4, bottom: 18 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="tipo_institucion"
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={44}
                  tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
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
                      extraRows={(items) => {
                        const row = items[0]?.payload as
                          | (typeof data.segmentBreakdown)[number]
                          | undefined;
                        if (!row) return [];
                        return [
                          { label: 'N° Oficinas', value: formatInt(row.oficinas) },
                          { label: 'Entidades', value: formatInt(row.numEntidades) },
                          { label: 'HHI Segmento', value: formatInt(row.hhiCreditos) },
                        ];
                      }}
                    />
                  )}
                />
                <Bar
                  dataKey="creditosPorOficina"
                  name="Saldo Promedio / Oficina"
                  fill={palette[0]}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                >
                  {data.segmentBreakdown.map((entry, idx) => (
                    <Cell
                      key={entry.tipo_institucion}
                      fill={segPalette[entry.tipo_institucion] ?? palette[idx % palette.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Growth Attribution Chart (Who moved the needle in pp) */}
      {attributionData.length > 0 && (
        <div className="cla-card p-4">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Contribución al Crecimiento de Créditos ({scopeLabel} · {ytdTag})
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              Top entidades que más puntos porcentuales (pp) aportan o restan al crecimiento total del alcance seleccionado
            </p>
          </div>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                key={`attr-${themeKey}`}
                data={attributionData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 6, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => `${Number(v).toFixed(1)} pp`}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="empresa"
                  tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                  width={150}
                />
                <ReferenceLine x={0} stroke={axisColor} />
                <Tooltip
                  content={(props) => (
                    <ClaChartTooltip
                      active={props.active}
                      payload={props.payload as never}
                      label={props.label}
                      isDark={isDark}
                      valueFormatter={(v) => formatPP(v, 2)}
                      extraRows={(items) => {
                        const row = items[0]?.payload as (typeof attributionData)[number] | undefined;
                        if (!row) return [];
                        return [{ label: 'Saldo actual', value: formatPEN(row.creditos, { compact: true }) }];
                      }}
                    />
                  )}
                />
                <Bar dataKey="pp" name={`Aporte ${ytdTag}`} radius={[0, 4, 4, 0]} isAnimationActive={false}>
                  {attributionData.map((entry) => (
                    <Cell
                      key={entry.empresa}
                      fill={
                        entry.isFocus
                          ? '#FA1C71'
                          : (entry.pp ?? 0) >= 0
                            ? '#0E9F6E'
                            : '#D97706'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Executive Entity Table */}
      <ExecutiveTable
        title={`Ranking de Entidades — ${scopeLabel} (${formatPeriodoLong(data.activePeriodoKey)})`}
        subtitle={`Haz clic en cualquier fila para convertirla en Entidad Foco · Crecimiento ${ytdTag}, Momentum 3M y Aporte en pp`}
        rows={data.entitiesInScope}
        columns={columns}
        rowKey={(r) => `${r.tipo_institucion}-${r.empresa}`}
        searchKeys={(r) => `${r.empresa} ${r.tipo_institucion}`}
        defaultSortKey="creditos"
        defaultSortDir="desc"
        highlightRow={(r) => r.isFocus}
        onRowClick={(r) => onSelectFocusEntity(r.empresa)}
        csvFilename={`panorama_sbs_${data.activePeriodoKey}_${filters.tipoInstitucion}.csv`}
      />
    </div>
  );
}
