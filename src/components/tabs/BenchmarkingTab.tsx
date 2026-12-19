'use client';

import React, { useMemo, useState } from 'react';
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
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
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
} from '@/lib/format';
import { KpiCard } from '@/components/KpiCard';
import { ExecutiveTable, TableColumn } from '@/components/ExecutiveTable';

interface BenchmarkingTabProps {
  data: ComputedDashboardData;
  filters: DashboardFilters;
  isDark: boolean;
}

export function BenchmarkingTab({ data, filters, isDark }: BenchmarkingTabProps) {
  const [trendMode, setTrendMode] = useState<'index' | 'ytd' | 'yoy'>('index');
  const [scatterGrowthMode, setScatterGrowthMode] = useState<'ytd' | 'yoy'>('ytd');
  const palette = isDark ? CLA_CHART_COLORS.dark : CLA_CHART_COLORS.light;
  const gridColor = isDark ? 'rgba(148,163,184,0.16)' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#003462',
    border: '1px solid #00C8FF',
    borderRadius: 8,
    color: '#FFFFFF',
    fontSize: 12,
  };

  const ytdTag = `vs ${data.ytdBaseLabel}`;
  const { focusKpis, benchmarkEntities } = data;

  const peerStats = useMemo(() => {
    const peersOnly = benchmarkEntities.filter((e) => !e.isFocus);
    const totalCred = peersOnly.reduce((s, e) => s + e.creditos, 0);
    const totalDep = peersOnly.reduce((s, e) => s + e.depositos, 0);
    const totalOfic = peersOnly.reduce((s, e) => s + e.oficinas, 0);
    const validYoy = peersOnly.filter((e) => e.creditosYoyPct !== null);
    const avgYoy =
      validYoy.length > 0
        ? validYoy.reduce((s, e) => s + (e.creditosYoyPct ?? 0), 0) / validYoy.length
        : null;
    const avgProd = totalOfic > 0 ? totalCred / totalOfic : null;
    return { count: peersOnly.length, totalCred, totalDep, totalOfic, avgYoy, avgProd };
  }, [benchmarkEntities]);

  const segmentRow = data.segmentBreakdown.find((s) => s.tipo_institucion === focusKpis.tipo_institucion);
  const spreadVsSegmentPp =
    focusKpis.creditosYoy !== null && segmentRow?.creditosYoy !== null && segmentRow?.creditosYoy !== undefined
      ? focusKpis.creditosYoy - segmentRow.creditosYoy
      : null;
  const spreadYtdVsSegmentPp =
    focusKpis.creditosYtd !== null && segmentRow?.creditosYtd !== null && segmentRow?.creditosYtd !== undefined
      ? focusKpis.creditosYtd - segmentRow.creditosYtd
      : null;

  const scatterData = useMemo(() => {
    return benchmarkEntities
      .filter((e) => {
        const g = scatterGrowthMode === 'ytd' ? e.creditosYtdPct : e.creditosYoyPct;
        return g !== null && e.creditosPorOficina !== null;
      })
      .map((e) => {
        const g = scatterGrowthMode === 'ytd' ? e.creditosYtdPct : e.creditosYoyPct;
        return {
          empresa: e.empresa,
          tipo: e.tipo_institucion,
          growth: Number((g ?? 0).toFixed(2)),
          prodMillones: Number(((e.creditosPorOficina ?? 0) / 1000).toFixed(2)), // in S/ Millions per office
          creditos: e.creditos,
          isFocus: e.isFocus,
        };
      });
  }, [benchmarkEntities, scatterGrowthMode]);

  const barEntities = useMemo(() => {
    return [...benchmarkEntities].sort((a, b) => b.creditos - a.creditos).slice(0, 12);
  }, [benchmarkEntities]);

  const columns: TableColumn<EntityComputedRow>[] = [
    {
      key: 'empresa',
      label: 'Entidad',
      sortValue: (r) => r.empresa,
      render: (r) => (
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[var(--cla-text)]">{r.empresa}</span>
          {r.isFocus && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-[#FA1C71] text-white">
              Foco
            </span>
          )}
        </div>
      ),
      csvValue: (r) => r.empresa,
      footerRender: (rows) => `Grupo Benchmarking (${rows.length})`,
    },
    {
      key: 'tipo',
      label: 'Segmento',
      sortValue: (r) => r.tipo_institucion,
      render: (r) => <span className="cla-badge cla-badge-info text-[11px]">{r.tipo_institucion}</span>,
      csvValue: (r) => r.tipo_institucion,
    },
    {
      key: 'creditos',
      label: 'Créditos Directos',
      align: 'right',
      sortValue: (r) => r.creditos,
      render: (r) => <span className="font-semibold">{formatPEN(r.creditos, { compact: true })}</span>,
      csvValue: (r) => Math.round(r.creditos * 1000),
      footerRender: (rows) => formatPEN(rows.reduce((s, r) => s + r.creditos, 0), { compact: true }),
    },
    {
      key: 'credYtd',
      label: `Créd. ${ytdTag}`,
      align: 'right',
      sortValue: (r) => r.creditosYtdPct,
      render: (r) =>
        r.creditosYtdPct === null ? (
          <span className="text-[var(--cla-text-muted)]">N/D</span>
        ) : (
          <span className={`cla-badge ${r.creditosYtdPct >= 0 ? 'cla-badge-success' : 'cla-badge-danger'}`}>
            {formatPercent(r.creditosYtdPct, 1, true)}
          </span>
        ),
      csvValue: (r) => (r.creditosYtdPct !== null ? Number(r.creditosYtdPct.toFixed(2)) : ''),
    },
    {
      key: 'credYoy',
      label: 'Créd. YoY %',
      align: 'right',
      sortValue: (r) => r.creditosYoyPct,
      render: (r) =>
        r.creditosYoyPct === null ? (
          <span className="text-[var(--cla-text-muted)]">N/D</span>
        ) : (
          <span className={`cla-badge ${r.creditosYoyPct >= 0 ? 'cla-badge-success' : 'cla-badge-danger'}`}>
            {formatPercent(r.creditosYoyPct, 1, true)}
          </span>
        ),
      csvValue: (r) => (r.creditosYoyPct !== null ? Number(r.creditosYoyPct.toFixed(2)) : ''),
    },
    {
      key: 'depositos',
      label: 'Depósitos',
      align: 'right',
      sortValue: (r) => r.depositos,
      render: (r) => formatPEN(r.depositos, { compact: true }),
      csvValue: (r) => Math.round(r.depositos * 1000),
      footerRender: (rows) => formatPEN(rows.reduce((s, r) => s + r.depositos, 0), { compact: true }),
    },
    {
      key: 'depYtd',
      label: `Dep. ${ytdTag}`,
      align: 'right',
      sortValue: (r) => r.depositosYtdPct,
      render: (r) =>
        r.depositosYtdPct === null ? (
          <span className="text-[var(--cla-text-muted)]">N/D</span>
        ) : (
          <span className={`cla-badge ${r.depositosYtdPct >= 0 ? 'cla-badge-success' : 'cla-badge-danger'}`}>
            {formatPercent(r.depositosYtdPct, 1, true)}
          </span>
        ),
      csvValue: (r) => (r.depositosYtdPct !== null ? Number(r.depositosYtdPct.toFixed(2)) : ''),
    },
    {
      key: 'shareSeg',
      label: 'Share Seg.',
      align: 'right',
      sortValue: (r) => r.shareCreditosSegmento,
      render: (r) => (
        <div className="flex flex-col items-end">
          <span className="font-semibold">{formatPercent(r.shareCreditosSegmento, 1)}</span>
          {r.shareCreditosSegmentoYtdDeltaPp !== null && (
            <span
              className={`text-[11px] ${
                r.shareCreditosSegmentoYtdDeltaPp >= 0 ? 'text-[var(--cla-green)]' : 'text-[var(--cla-magenta)]'
              }`}
            >
              {formatPP(r.shareCreditosSegmentoYtdDeltaPp, 2)} ({data.ytdBaseLabel})
            </span>
          )}
        </div>
      ),
      csvValue: (r) => Number(r.shareCreditosSegmento.toFixed(2)),
    },
    {
      key: 'oficinas',
      label: 'Oficinas',
      align: 'right',
      sortValue: (r) => r.oficinas,
      render: (r) => formatInt(r.oficinas),
      csvValue: (r) => r.oficinas,
      footerRender: (rows) => formatInt(rows.reduce((s, r) => s + r.oficinas, 0)),
    },
    {
      key: 'prodOfic',
      label: 'Créd. / Oficina',
      align: 'right',
      sortValue: (r) => r.creditosPorOficina,
      render: (r) => formatPEN(r.creditosPorOficina, { compact: true }),
      csvValue: (r) => (r.creditosPorOficina !== null ? Math.round(r.creditosPorOficina * 1000) : ''),
    },
    {
      key: 'ldr',
      label: 'LDR %',
      align: 'right',
      sortValue: (r) => r.ldr,
      render: (r) => formatPercent(r.ldr, 1),
      csvValue: (r) => (r.ldr !== null ? Number(r.ldr.toFixed(2)) : ''),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Top 4 Benchmarking KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label={`${focusKpis.empresa} · Créditos Directos`}
          value={focusKpis.present ? formatPEN(focusKpis.creditos, { compact: true }) : 'Sin datos'}
          sublabel={
            focusKpis.present
              ? `Posición #${focusKpis.rankSegmento ?? '—'} de ${focusKpis.totalSegmentoEntities} en ${focusKpis.tipo_institucion}`
              : 'No registra saldo en el filtro actual'
          }
          yoyPct={focusKpis.present ? focusKpis.creditosYoy : null}
          ytdPct={focusKpis.present ? focusKpis.creditosYtd : null}
          ytdLabel={ytdTag}
          momPct={focusKpis.present ? focusKpis.creditosMom : null}
          accent="magenta"
          badgeTag="Entidad Foco"
        />

        <KpiCard
          label={`Diferencial vs ${focusKpis.tipo_institucion}`}
          value={spreadYtdVsSegmentPp !== null ? formatPP(spreadYtdVsSegmentPp, 1) : spreadVsSegmentPp !== null ? formatPP(spreadVsSegmentPp, 1) : 'N/D'}
          sublabel={`${ytdTag}: Foco ${formatPercent(focusKpis.creditosYtd, 1, true)} vs Seg ${formatPercent(segmentRow?.creditosYtd, 1, true)}`}
          deltaPp={spreadVsSegmentPp}
          deltaPpLabel="YoY"
          ytdDeltaPp={spreadYtdVsSegmentPp}
          ytdLabel={ytdTag}
          accent="default"
        />

        <KpiCard
          label={`Cuota en ${focusKpis.tipo_institucion}`}
          value={focusKpis.present ? formatPercent(focusKpis.shareSegmentoCreditos, 2) : '—'}
          sublabel={`Depósitos: ${formatPercent(focusKpis.shareSegmentoDepositos, 2)} del segmento`}
          deltaPp={focusKpis.shareSegmentoCreditosDeltaPp}
          deltaPpLabel="YoY"
          ytdDeltaPp={focusKpis.shareSegmentoCreditosYtdDeltaPp}
          ytdLabel={ytdTag}
          accent="cyan"
          progressPct={focusKpis.present ? focusKpis.shareSegmentoCreditos : null}
          progressLabel="Participación en Créditos"
        />

        <KpiCard
          label="Productividad Oficina (Foco vs Pares)"
          value={formatPEN(focusKpis.creditosPorOficina, { compact: true })}
          sublabel={`Promedio pares (${peerStats.count}): ${formatPEN(peerStats.avgProd, { compact: true })}/ofic.`}
          yoyPct={focusKpis.oficinasYoy}
          yoyLabel="Ofic. YoY"
          ytdPct={focusKpis.creditosPorOficinaYtd}
          ytdLabel={`Prod. ${ytdTag}`}
          accent="green"
        />
      </div>

      {/* Row 1: Indexed Growth Trajectory + Market Share Evolution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="cla-card p-4 lg:col-span-7 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                Trayectoria de Crecimiento: {focusKpis.empresa} vs Pares y Sistema
              </h3>
              <p className="text-xs text-[var(--cla-text-muted)]">
                {trendMode === 'index'
                  ? 'Índice Base 100 al inicio del rango seleccionado (Créditos Directos)'
                  : trendMode === 'ytd'
                    ? `Crecimiento acumulado ${ytdTag} (%) a lo largo de los meses`
                    : 'Evolución mensual de la tasa interanual YoY 12M %'}
              </p>
            </div>
            <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden self-start">
              <button
                type="button"
                onClick={() => setTrendMode('index')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  trendMode === 'index'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Base 100
              </button>
              <button
                type="button"
                onClick={() => setTrendMode('ytd')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  trendMode === 'ytd'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                {ytdTag} %
              </button>
              <button
                type="button"
                onClick={() => setTrendMode('yoy')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  trendMode === 'yoy'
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
              {trendMode === 'index' ? (
                <LineChart data={data.benchmarkTimeSeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    domain={['auto', 'auto']}
                    tickFormatter={(v) => Number(v).toFixed(0)}
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <ReferenceLine y={100} stroke={axisColor} strokeDasharray="3 3" />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: unknown, name: string) => [Number(value).toFixed(1), name]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="focusIndex"
                    name={focusKpis.empresa}
                    stroke="#FA1C71"
                    strokeWidth={3}
                    dot={{ r: 3 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="peersIndex"
                    name="Grupo de Pares"
                    stroke="#00C8FF"
                    strokeWidth={2.2}
                    dot={false}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="segmentIndex"
                    name={`Segmento (${focusKpis.tipo_institucion})`}
                    stroke={palette[3]}
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={false}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="systemIndex"
                    name="Sistema Total"
                    stroke={palette[0]}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              ) : trendMode === 'ytd' ? (
                <LineChart
                  data={data.benchmarkTimeSeries.filter(
                    (d) => d.focusYtd !== null || d.segmentYtd !== null || d.systemYtd !== null
                  )}
                  margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  <ReferenceLine y={0} stroke={axisColor} strokeDasharray="3 3" />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: unknown, name: string) => [formatPercent(Number(value), 2, true), name]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="focusYtd"
                    name={`${focusKpis.empresa} ${ytdTag}`}
                    stroke="#FA1C71"
                    strokeWidth={3}
                    dot={{ r: 3.5 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="peersYtd"
                    name={`Pares ${ytdTag}`}
                    stroke="#00C8FF"
                    strokeWidth={2.2}
                    dot={{ r: 2.5 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="segmentYtd"
                    name={`${focusKpis.tipo_institucion} ${ytdTag}`}
                    stroke={palette[3]}
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={false}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="systemYtd"
                    name={`Sistema Total ${ytdTag}`}
                    stroke={palette[0]}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              ) : (
                <LineChart
                  data={data.benchmarkTimeSeries.filter(
                    (d) => d.focusYoy !== null || d.segmentYoy !== null || d.systemYoy !== null
                  )}
                  margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  <ReferenceLine y={0} stroke={axisColor} strokeDasharray="3 3" />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: unknown, name: string) => [formatPercent(Number(value), 2, true), name]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="focusYoy"
                    name={`${focusKpis.empresa} YoY %`}
                    stroke="#FA1C71"
                    strokeWidth={3}
                    dot={{ r: 3.5 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="segmentYoy"
                    name={`${focusKpis.tipo_institucion} YoY %`}
                    stroke="#00C8FF"
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="systemYoy"
                    name="Sistema Total YoY %"
                    stroke={palette[0]}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Focus Share Evolution */}
        <div className="cla-card p-4 lg:col-span-5 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Evolución de Cuota de Mercado en {focusKpis.tipo_institucion}
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              Participación mensual de {focusKpis.empresa} sobre Créditos de su segmento
            </p>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.benchmarkTimeSeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradFocusShare" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FA1C71" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#FA1C71" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  domain={['auto', 'auto']}
                  tickFormatter={(v) => `${Number(v).toFixed(1)}%`}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown) => [formatPercent(Number(value), 2), 'Cuota en Segmento']}
                />
                <Area
                  type="monotone"
                  dataKey="focusShareSeg"
                  name={`Share ${focusKpis.empresa}`}
                  stroke="#FA1C71"
                  strokeWidth={2.5}
                  fill="url(#gradFocusShare)"
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Scatter Competitive Matrix + Direct Peer Volume Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="cla-card p-4 lg:col-span-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                Matriz Competitiva: Crecimiento {scatterGrowthMode === 'ytd' ? ytdTag : 'YoY'} vs Productividad
              </h3>
              <p className="text-xs text-[var(--cla-text-muted)]">
                Eje X: Créditos por oficina (S/ M) · Eje Y: Crecimiento {scatterGrowthMode === 'ytd' ? ytdTag : 'YoY 12M'} % · Foco en fucsia
              </p>
            </div>
            <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden self-start shrink-0">
              <button
                type="button"
                onClick={() => setScatterGrowthMode('ytd')}
                className={`px-2 py-1 text-xs font-semibold cursor-pointer ${
                  scatterGrowthMode === 'ytd'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                {ytdTag}
              </button>
              <button
                type="button"
                onClick={() => setScatterGrowthMode('yoy')}
                className={`px-2 py-1 text-xs font-semibold cursor-pointer ${
                  scatterGrowthMode === 'yoy'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                YoY 12M
              </button>
            </div>
          </div>

          {scatterData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--cla-text-muted)] p-8 text-center">
              Se requiere un periodo de 2026 para graficar la matriz Crecimiento vs Productividad.
            </div>
          ) : (
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 12, right: 18, left: 4, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis
                    type="number"
                    dataKey="prodMillones"
                    name="Créd/Oficina"
                    unit="M"
                    tick={{ fill: axisColor, fontSize: 12 }}
                    label={{
                      value: 'S/ Millones por Oficina',
                      position: 'insideBottom',
                      offset: -5,
                      fill: axisColor,
                      fontSize: 11,
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="growth"
                    name="Crecimiento"
                    unit="%"
                    tick={{ fill: axisColor, fontSize: 12 }}
                    width={52}
                  />
                  <ZAxis type="number" dataKey="creditos" range={[70, 380]} name="Créditos" />
                  <ReferenceLine y={0} stroke={axisColor} strokeDasharray="3 3" />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as (typeof scatterData)[number];
                      return (
                        <div className="rounded-lg border border-[#00C8FF] bg-[#003462] text-white px-3 py-2 text-xs shadow-lg cla-tabular">
                          <div className="font-bold text-[#00C8FF]">{pt.empresa}</div>
                          <div className="text-[11px] text-sky-200 mb-1">{pt.tipo}</div>
                          <div>Créditos: {formatPEN(pt.creditos, { compact: true })}</div>
                          <div>
                            Crec. {scatterGrowthMode === 'ytd' ? ytdTag : 'YoY'}:{' '}
                            {formatPercent(pt.growth, 1, true)}
                          </div>
                          <div>Créd/Oficina: S/ {pt.prodMillones.toFixed(2)}M</div>
                        </div>
                      );
                    }}
                  />
                  <Scatter data={scatterData} name="Entidades">
                    {scatterData.map((entry) => (
                      <Cell
                        key={entry.empresa}
                        fill={entry.isFocus ? '#FA1C71' : palette[0]}
                        fillOpacity={entry.isFocus ? 0.95 : 0.72}
                        stroke={entry.isFocus ? '#FFFFFF' : '#00C8FF'}
                        strokeWidth={entry.isFocus ? 2 : 1}
                      />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Horizontal Volume Comparison */}
        <div className="cla-card p-4 lg:col-span-6 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Comparativa Directa: Créditos y Depósitos ({formatPeriodoLong(data.activePeriodoKey)})
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              {focusKpis.empresa} (destacado en fucsia) frente al grupo de pares seleccionado
            </p>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={barEntities}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 6, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={formatAxisPEN}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="empresa"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={136}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown, name: string) => [
                    formatPEN(Number(value), { compact: true }),
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="creditos" name="Créditos Directos" radius={[0, 4, 4, 0]}>
                  {barEntities.map((entry) => (
                    <Cell key={entry.empresa} fill={entry.isFocus ? '#FA1C71' : palette[0]} />
                  ))}
                </Bar>
                <Bar dataKey="depositos" name="Depósitos Totales" fill={palette[1]} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Benchmarking Executive Table */}
      <ExecutiveTable
        title={`Tabla Comparativa de Benchmarking — ${focusKpis.empresa} vs Pares`}
        subtitle={`Corte: ${formatPeriodoLong(data.activePeriodoKey)} · Incluye crecimiento anual ${ytdTag} y YoY (12M)`}
        rows={benchmarkEntities}
        columns={columns}
        rowKey={(r) => r.empresa}
        searchKeys={(r) => `${r.empresa} ${r.tipo_institucion}`}
        defaultSortKey="creditos"
        defaultSortDir="desc"
        highlightRow={(r) => r.isFocus}
        csvFilename={`benchmarking_${focusKpis.empresa.replace(/\s+/g, '_')}_${data.activePeriodoKey}.csv`}
      />
    </div>
  );
}
