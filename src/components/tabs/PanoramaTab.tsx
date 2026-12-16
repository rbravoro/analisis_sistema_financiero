'use client';

import React, { useState } from 'react';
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
  SEGMENT_COLORS,
  SEGMENT_COLORS_DARK,
} from '@/lib/format';
import { KpiCard } from '@/components/KpiCard';
import { ExecutiveTable, TableColumn } from '@/components/ExecutiveTable';

interface PanoramaTabProps {
  data: ComputedDashboardData;
  filters: DashboardFilters;
  isDark: boolean;
  onSelectFocusEntity: (empresa: string) => void;
}

export function PanoramaTab({ data, filters, isDark, onSelectFocusEntity }: PanoramaTabProps) {
  const [seriesMode, setSeriesMode] = useState<'saldos' | 'yoy'>('saldos');
  const palette = isDark ? CLA_CHART_COLORS.dark : CLA_CHART_COLORS.light;
  const segPalette = isDark ? SEGMENT_COLORS_DARK : SEGMENT_COLORS;
  const gridColor = isDark ? 'rgba(148,163,184,0.16)' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#003462',
    border: '1px solid #00C8FF',
    borderRadius: 8,
    color: '#FFFFFF',
    fontSize: 12,
  };

  const scopeLabel =
    filters.tipoInstitucion === 'ALL' ? 'Sistema Financiero' : filters.tipoInstitucion;

  const { scopeKpis, focusKpis } = data;

  const columns: TableColumn<EntityComputedRow>[] = [
    {
      key: 'empresa',
      label: 'Entidad Financiera',
      sortValue: (r) => r.empresa,
      render: (r) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-[var(--cla-text)]">{r.empresa}</span>
          {r.isFocus && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-[#FA1C71] text-white">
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
      key: 'creditosYoy',
      label: 'Cred. YoY %',
      align: 'right',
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
      key: 'creditosMom',
      label: 'Cred. MoM %',
      align: 'right',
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
      key: 'depositosYoy',
      label: 'Dep. YoY %',
      align: 'right',
      sortValue: (r) => r.depositosYoyPct,
      render: (r) => {
        if (r.depositosYoyPct === null) return <span className="text-[var(--cla-text-muted)]">N/D</span>;
        return (
          <span
            className={`cla-badge ${
              r.depositosYoyPct >= 0 ? 'cla-badge-success' : 'cla-badge-danger'
            }`}
          >
            {formatPercent(r.depositosYoyPct, 1, true)}
          </span>
        );
      },
      csvValue: (r) => (r.depositosYoyPct !== null ? Number(r.depositosYoyPct.toFixed(2)) : ''),
      footerRender: () => formatPercent(scopeKpis.depositosYoy, 1, true),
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
      sortValue: (r) => r.oficinas,
      render: (r) => formatInt(r.oficinas),
      csvValue: (r) => r.oficinas,
      footerRender: (rows) => formatInt(rows.reduce((s, r) => s + r.oficinas, 0)),
    },
    {
      key: 'prodOficina',
      label: 'Créd. / Oficina',
      align: 'right',
      sortValue: (r) => r.creditosPorOficina,
      render: (r) => formatPEN(r.creditosPorOficina, { compact: true }),
      csvValue: (r) =>
        r.creditosPorOficina !== null ? Math.round(r.creditosPorOficina * 1000) : '',
      footerRender: () => formatPEN(scopeKpis.creditosPorOficina, { compact: true }),
    },
  ];

  const hasYoYSeries = data.systemTimeSeries.some((d) => d.creditosYoy !== null);

  return (
    <div className="space-y-5">
      {/* Row of 5 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <KpiCard
          label={`Créditos Directos · ${scopeLabel}`}
          value={formatPEN(scopeKpis.creditos, { compact: true })}
          sublabel={`${scopeKpis.numEntidades} entidades activas en ${formatPeriodoLong(data.activePeriodoKey)}`}
          yoyPct={scopeKpis.creditosYoy}
          momPct={scopeKpis.creditosMom}
          ytdPct={scopeKpis.creditosYtd}
          accent="default"
        />

        <KpiCard
          label={`Depósitos Totales · ${scopeLabel}`}
          value={formatPEN(scopeKpis.depositos, { compact: true })}
          sublabel={`LDR (Créd/Dep): ${formatPercent(scopeKpis.ldr, 1)}`}
          yoyPct={scopeKpis.depositosYoy}
          momPct={scopeKpis.depositosMom}
          ytdPct={scopeKpis.depositosYtd}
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
          momPct={focusKpis.present ? focusKpis.creditosMom : null}
          ytdPct={focusKpis.present ? focusKpis.creditosYtd : null}
          accent="magenta"
          badgeTag="Entidad Foco"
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
          accent="green"
          progressPct={focusKpis.present ? focusKpis.shareSegmentoCreditos : null}
          progressLabel={`Cuota en ${focusKpis.tipo_institucion}`}
        />

        <KpiCard
          label="Productividad por Oficina"
          value={formatPEN(scopeKpis.creditosPorOficina, { compact: true })}
          sublabel={`Red: ${formatInt(scopeKpis.oficinas)} oficinas · Foco: ${formatPEN(focusKpis.creditosPorOficina, { compact: true })}/of.`}
          yoyPct={scopeKpis.creditosPorOficinaYoy}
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
              </p>
            </div>
            <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden self-start">
              <button
                type="button"
                onClick={() => setSeriesMode('saldos')}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  seriesMode === 'saldos'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Saldos (S/)
              </button>
              <button
                type="button"
                onClick={() => setSeriesMode('yoy')}
                disabled={!hasYoYSeries}
                className={`px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                  seriesMode === 'yoy'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Crecimiento YoY %
              </button>
            </div>
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {seriesMode === 'saldos' ? (
                <AreaChart data={data.systemTimeSeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradCred" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={palette[0]} stopOpacity={0.28} />
                      <stop offset="95%" stopColor={palette[0]} stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="gradDep" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={palette[1]} stopOpacity={0.25} />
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
                    contentStyle={tooltipStyle}
                    formatter={(value: unknown, name: string) => [
                      formatPEN(Number(value), { compact: true }),
                      name,
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                  <Area
                    type="monotone"
                    dataKey="creditos"
                    name="Créditos Directos"
                    stroke={palette[0]}
                    strokeWidth={2.5}
                    fill="url(#gradCred)"
                  />
                  <Area
                    type="monotone"
                    dataKey="depositos"
                    name="Depósitos Totales"
                    stroke={palette[1]}
                    strokeWidth={2.5}
                    fill="url(#gradDep)"
                  />
                </AreaChart>
              ) : (
                <LineChart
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
                    contentStyle={tooltipStyle}
                    formatter={(value: unknown, name: string) => [
                      formatPercent(Number(value), 2, true),
                      name,
                    ]}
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
                  />
                  <Line
                    type="monotone"
                    dataKey="depositosYoy"
                    name="Depósitos YoY %"
                    stroke={palette[1]}
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                    connectNulls
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* YoY Growth by Segment */}
        <div className="cla-card p-4 lg:col-span-5 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Crecimiento Interanual (YoY %) por Tipo de Institución
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              Comparativa de expansión de Créditos y Depósitos ({formatPeriodoLong(data.activePeriodoKey)} vs año ant.)
            </p>
          </div>

          {!data.hasYoY ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--cla-text-muted)] text-center p-6">
              Selecciona un periodo de 2026 (Ene 2026 en adelante) para comparar crecimiento interanual YoY frente a 2025.
            </div>
          ) : (
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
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
                    width={88}
                  />
                  <ReferenceLine x={0} stroke={axisColor} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: unknown, name: string) => [
                      formatPercent(Number(value), 2, true),
                      name,
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="creditosYoy" name="Créditos YoY %" fill={palette[0]} radius={[0, 4, 4, 0]} />
                  <Bar dataKey="depositosYoy" name="Depósitos YoY %" fill={palette[1]} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Main Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Share by Segment Donut + Summary */}
        <div className="cla-card p-4 lg:col-span-6">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Estructura del Sistema por Tipo de Institución
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              Participación sobre el total de Créditos Directos ({formatPeriodoLong(data.activePeriodoKey)})
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-5 h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.segmentBreakdown}
                    dataKey="creditos"
                    nameKey="tipo_institucion"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={84}
                    paddingAngle={2}
                  >
                    {data.segmentBreakdown.map((entry, idx) => (
                      <Cell
                        key={entry.tipo_institucion}
                        fill={segPalette[entry.tipo_institucion] ?? palette[idx % palette.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: unknown, name: string) => [
                      formatPEN(Number(value), { compact: true }),
                      name,
                    ]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="sm:col-span-7 space-y-2">
              {data.segmentBreakdown.map((seg, idx) => {
                const color = segPalette[seg.tipo_institucion] ?? palette[idx % palette.length];
                return (
                  <div
                    key={seg.tipo_institucion}
                    className="flex items-center justify-between text-xs py-1.5 px-2 rounded-md bg-[var(--cla-bg)] border border-[var(--cla-border)] cla-tabular"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="font-semibold text-[var(--cla-text)] truncate">
                        {seg.tipo_institucion}
                      </span>
                      <span className="text-[11px] text-[var(--cla-text-muted)]">
                        ({seg.numEntidades})
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-bold text-[var(--cla-text-heading)]">
                        {formatPEN(seg.creditos, { compact: true })}
                      </span>
                      <span className="w-12 text-right font-semibold text-[var(--cla-text-secondary)]">
                        {formatPercent(seg.shareCreditos, 1)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Productivity per Office by Segment */}
        <div className="cla-card p-4 lg:col-span-6 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Productividad Promedio por Oficina según Segmento
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              Saldo promedio de Créditos y Depósitos por agencia operativa (S/ por oficina)
            </p>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.segmentBreakdown} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="tipo_institucion"
                  tick={{ fill: axisColor, fontSize: 12 }}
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
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown, name: string) => [
                    formatPEN(Number(value), { compact: true }),
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="creditosPorOficina"
                  name="Créditos / Oficina"
                  fill={palette[0]}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="oficinas"
                  name="N° Oficinas"
                  hide
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Executive Entity Table */}
      <ExecutiveTable
        title={`Ranking de Entidades — ${scopeLabel} (${formatPeriodoLong(data.activePeriodoKey)})`}
        subtitle="Haz clic en cualquier fila para convertirla en Entidad Foco de benchmarking · Montos en Soles (convertidos desde miles SBS)"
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
