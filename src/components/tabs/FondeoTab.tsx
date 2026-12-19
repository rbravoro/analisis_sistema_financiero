'use client';

import React, { useMemo } from 'react';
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
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ComputedDashboardData } from '@/lib/analytics';
import { DashboardFilters, EntityComputedRow } from '@/types/sbs';
import {
  CLA_CHART_COLORS,
  formatAxisPEN,
  formatPEN,
  formatPercent,
  formatPeriodoLong,
} from '@/lib/format';
import { KpiCard } from '@/components/KpiCard';
import { ExecutiveTable, TableColumn } from '@/components/ExecutiveTable';

interface FondeoTabProps {
  data: ComputedDashboardData;
  filters: DashboardFilters;
  isDark: boolean;
}

export function FondeoTab({ data, filters, isDark }: FondeoTabProps) {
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
  const { scopeKpis, focusKpis } = data;

  // Scope deposit mix percentages
  const latestTs = data.systemTimeSeries[data.systemTimeSeries.length - 1];
  const scopeMixTot = latestTs ? latestTs.vista + latestTs.ahorro + latestTs.plazo : 0;
  const scopePlazoPct = scopeMixTot > 0 ? (latestTs.plazo / scopeMixTot) * 100 : 0;
  const scopeAhorroPct = scopeMixTot > 0 ? (latestTs.ahorro / scopeMixTot) * 100 : 0;
  const scopeVistaPct = scopeMixTot > 0 ? (latestTs.vista / scopeMixTot) * 100 : 0;

  // Funding mix chart: segments + focus entity at the top
  const fundingMixChartData = useMemo(() => {
    const normalizeTriplet = (vista: number, ahorro: number, plazo: number) => {
      const p = Number(plazo.toFixed(1));
      const a = Number(ahorro.toFixed(1));
      const v = vista + ahorro + plazo > 0 ? Number(Math.max(0, 100 - p - a).toFixed(1)) : 0;
      return { Vista: v, Ahorro: a, Plazo: p };
    };
    const items = data.segmentBreakdown.map((s) => ({
      name: s.tipo_institucion,
      ...normalizeTriplet(s.vistaPct, s.ahorroPct, s.plazoPct),
      isFocus: false,
    }));
    if (focusKpis.present) {
      items.unshift({
        name: `★ ${focusKpis.empresa}`,
        ...normalizeTriplet(focusKpis.vistaPct, focusKpis.ahorroPct, focusKpis.plazoPct),
        isFocus: true,
      });
    }
    return items;
  }, [data.segmentBreakdown, focusKpis]);

  // LDR comparison: focus + peers + segments
  const ldrChartData = useMemo(() => {
    const peers = data.benchmarkEntities
      .filter((e) => e.ldr !== null && e.ldr < 400)
      .sort((a, b) => (b.ldr ?? 0) - (a.ldr ?? 0))
      .slice(0, 12)
      .map((e) => ({
        name: e.empresa,
        ldr: Number((e.ldr ?? 0).toFixed(1)),
        isFocus: e.isFocus,
      }));
    return peers;
  }, [data.benchmarkEntities]);

  const columns: TableColumn<EntityComputedRow>[] = [
    {
      key: 'empresa',
      label: 'Entidad Financiera',
      sortValue: (r) => r.empresa,
      render: (r) => (
        <div className="flex items-center gap-2">
          <span className="font-medium">{r.empresa}</span>
          {r.isFocus && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-[#FA1C71] text-white">
              Foco
            </span>
          )}
        </div>
      ),
      csvValue: (r) => r.empresa,
      footerRender: (rows) => `Total (${rows.length})`,
    },
    {
      key: 'tipo',
      label: 'Segmento',
      sortValue: (r) => r.tipo_institucion,
      render: (r) => <span className="cla-badge cla-badge-info text-[11px]">{r.tipo_institucion}</span>,
      csvValue: (r) => r.tipo_institucion,
    },
    {
      key: 'vista',
      label: 'Dep. Vista',
      align: 'right',
      sortValue: (r) => r.vista,
      render: (r) => formatPEN(r.vista, { compact: true }),
      csvValue: (r) => Math.round(r.vista * 1000),
      footerRender: (rows) => formatPEN(rows.reduce((s, r) => s + r.vista, 0), { compact: true }),
    },
    {
      key: 'ahorro',
      label: 'Dep. Ahorro',
      align: 'right',
      sortValue: (r) => r.ahorro,
      render: (r) => formatPEN(r.ahorro, { compact: true }),
      csvValue: (r) => Math.round(r.ahorro * 1000),
      footerRender: (rows) => formatPEN(rows.reduce((s, r) => s + r.ahorro, 0), { compact: true }),
    },
    {
      key: 'plazo',
      label: 'Dep. Plazo',
      align: 'right',
      sortValue: (r) => r.plazo,
      render: (r) => formatPEN(r.plazo, { compact: true }),
      csvValue: (r) => Math.round(r.plazo * 1000),
      footerRender: (rows) => formatPEN(rows.reduce((s, r) => s + r.plazo, 0), { compact: true }),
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
      footerRender: () => formatPercent(scopeKpis.depositosYtd, 1, true),
    },
    {
      key: 'plazoPct',
      label: '% Plazo',
      align: 'right',
      sortValue: (r) => {
        const t = r.vista + r.ahorro + r.plazo;
        return t > 0 ? (r.plazo / t) * 100 : 0;
      },
      render: (r) => {
        const t = r.vista + r.ahorro + r.plazo;
        return formatPercent(t > 0 ? (r.plazo / t) * 100 : 0, 1);
      },
      csvValue: (r) => {
        const t = r.vista + r.ahorro + r.plazo;
        return t > 0 ? Number(((r.plazo / t) * 100).toFixed(2)) : 0;
      },
      footerRender: () => formatPercent(scopePlazoPct, 1),
    },
    {
      key: 'dolCred',
      label: 'Dolariz. Créd.',
      align: 'right',
      sortValue: (r) => r.dolarizacionCreditos,
      render: (r) => formatPercent(r.dolarizacionCreditos, 1),
      csvValue: (r) => Number(r.dolarizacionCreditos.toFixed(2)),
      footerRender: () => formatPercent(scopeKpis.dolarizacionCreditos, 1),
    },
    {
      key: 'dolDep',
      label: 'Dolariz. Dep.',
      align: 'right',
      sortValue: (r) => r.dolarizacionDepositos,
      render: (r) => formatPercent(r.dolarizacionDepositos, 1),
      csvValue: (r) => Number(r.dolarizacionDepositos.toFixed(2)),
      footerRender: () => formatPercent(scopeKpis.dolarizacionDepositos, 1),
    },
    {
      key: 'ldr',
      label: 'LDR (Créd/Dep)',
      align: 'right',
      sortValue: (r) => r.ldr,
      render: (r) => (
        <span
          className={`cla-badge ${
            r.ldr === null
              ? 'cla-badge-info'
              : r.ldr <= 110
                ? 'cla-badge-success'
                : r.ldr <= 130
                  ? 'cla-badge-warning'
                  : 'cla-badge-danger'
          }`}
        >
          {formatPercent(r.ldr, 1)}
        </span>
      ),
      csvValue: (r) => (r.ldr !== null ? Number(r.ldr.toFixed(2)) : ''),
      footerRender: () => formatPercent(scopeKpis.ldr, 1),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Top 4 Fondeo & Dolarización KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Fondeo a Plazo (Alcance)"
          value={formatPercent(scopePlazoPct, 1)}
          sublabel={`Ahorro: ${formatPercent(scopeAhorroPct, 1)} · Vista: ${formatPercent(scopeVistaPct, 1)} | Foco Plazo: ${formatPercent(focusKpis.plazoPct, 1)}`}
          yoyPct={scopeKpis.depositosYoy}
          yoyLabel="Dep. YoY"
          ytdPct={scopeKpis.depositosYtd}
          ytdLabel={`Dep. ${ytdTag}`}
          accent="default"
          progressPct={scopePlazoPct}
          progressLabel="Peso Depósitos a Plazo"
        />

        <KpiCard
          label="Dolarización de Créditos (% ME)"
          value={formatPercent(scopeKpis.dolarizacionCreditos, 1)}
          sublabel={`${focusKpis.empresa}: ${formatPercent(focusKpis.dolarizacionCreditos, 2)} en ME`}
          deltaPp={scopeKpis.dolarizacionCreditosDeltaPp}
          deltaPpLabel="YoY"
          ytdDeltaPp={scopeKpis.dolarizacionCreditosYtdDeltaPp}
          ytdLabel={ytdTag}
          polarity="lower-is-better"
          accent="cyan"
        />

        <KpiCard
          label="Dolarización de Depósitos (% ME)"
          value={formatPercent(scopeKpis.dolarizacionDepositos, 1)}
          sublabel={`${focusKpis.empresa}: ${formatPercent(focusKpis.dolarizacionDepositos, 2)} en ME`}
          deltaPp={scopeKpis.dolarizacionDepositosDeltaPp}
          deltaPpLabel="YoY"
          ytdDeltaPp={scopeKpis.dolarizacionDepositosYtdDeltaPp}
          ytdLabel={ytdTag}
          polarity="lower-is-better"
          accent="green"
        />

        <KpiCard
          label="Ratio Créditos / Depósitos (LDR)"
          value={formatPercent(scopeKpis.ldr, 1)}
          sublabel={`${focusKpis.empresa}: ${formatPercent(focusKpis.ldr, 1)} (equilibrio ≈ 100%)`}
          deltaPp={scopeKpis.ldrDeltaPp}
          deltaPpLabel="YoY"
          ytdDeltaPp={scopeKpis.ldrYtdDeltaPp}
          ytdLabel={ytdTag}
          polarity="lower-is-better"
          accent="magenta"
        />
      </div>

      {/* Row 1: Funding Structure 100% Stacked + Dollarization Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="cla-card p-4 lg:col-span-6 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Estructura de Fondeo: Vista / Ahorro / Plazo (%)
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              Composición porcentual por segmento comparada con {focusKpis.empresa} ({formatPeriodoLong(data.activePeriodoKey)})
            </p>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={fundingMixChartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  allowDataOverflow
                  tickFormatter={(v) => `${Math.round(Number(v))}%`}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                  width={132}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown, name: string) => [`${Number(value).toFixed(1)}%`, name]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Plazo" stackId="a" fill={palette[0]} />
                <Bar dataKey="Ahorro" stackId="a" fill={palette[1]} />
                <Bar dataKey="Vista" stackId="a" fill={palette[4]} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Dollarization Trend */}
        <div className="cla-card p-4 lg:col-span-6 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Evolución de la Dolarización (% Moneda Extranjera)
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              Participación de cartera y captaciones en ME sobre totales (independiente del filtro de moneda)
            </p>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.systemTimeSeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  domain={['auto', 'auto']}
                  tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown, name: string) => [formatPercent(Number(value), 2), name]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="dolarizacionCreditos"
                  name="Dolarización Créditos (%)"
                  stroke={palette[0]}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="dolarizacionDepositos"
                  name="Dolarización Depósitos (%)"
                  stroke="#FA1C71"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Stacked Deposit Mix Over Time + LDR by Peers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="cla-card p-4 lg:col-span-6 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Evolución de Captaciones por Modalidad (Vista, Ahorro, Plazo)
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              Saldos acumulados en el tiempo ({filters.tipoInstitucion === 'ALL' ? 'Sistema Total' : filters.tipoInstitucion})
            </p>
          </div>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.systemTimeSeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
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
                  formatter={(value: unknown, name: string) => [formatPEN(Number(value), { compact: true }), name]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="plazo" name="Plazo" stackId="1" stroke={palette[0]} fill={palette[0]} fillOpacity={0.78} />
                <Area type="monotone" dataKey="ahorro" name="Ahorro" stackId="1" stroke={palette[1]} fill={palette[1]} fillOpacity={0.72} />
                <Area type="monotone" dataKey="vista" name="Vista" stackId="1" stroke={palette[4]} fill={palette[4]} fillOpacity={0.68} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="cla-card p-4 lg:col-span-6 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Ratio Créditos / Depósitos (LDR %) — Entidad Foco vs Pares
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              Línea de referencia en 100% (créditos completamente fondeados con depósitos del público)
            </p>
          </div>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ldrChartData} layout="vertical" margin={{ top: 4, right: 18, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={136}
                />
                <ReferenceLine x={100} stroke="#0E9F6E" strokeDasharray="4 4" strokeWidth={1.5} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown) => [`${Number(value).toFixed(1)}%`, 'Ratio LDR']}
                />
                <Bar dataKey="ldr" name="LDR %" radius={[0, 4, 4, 0]}>
                  {ldrChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.isFocus ? '#FA1C71' : palette[3]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Executive Table */}
      <ExecutiveTable
        title={`Detalle de Fondeo y Dolarización (${formatPeriodoLong(data.activePeriodoKey)})`}
        subtitle="Composición de depósitos Vista/Ahorro/Plazo, grado de dolarización y ratio LDR por entidad"
        rows={data.entitiesInScope}
        columns={columns}
        rowKey={(r) => `${r.tipo_institucion}-${r.empresa}`}
        searchKeys={(r) => `${r.empresa} ${r.tipo_institucion}`}
        defaultSortKey="plazo"
        defaultSortDir="desc"
        highlightRow={(r) => r.isFocus}
        csvFilename={`fondeo_dolarizacion_sbs_${data.activePeriodoKey}.csv`}
      />
    </div>
  );
}
