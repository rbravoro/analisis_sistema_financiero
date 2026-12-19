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
  formatPP,
  formatPeriodoLong,
} from '@/lib/format';
import { KpiCard } from '@/components/KpiCard';
import { ExecutiveTable, TableColumn } from '@/components/ExecutiveTable';
import { ClaChartTooltip } from '@/components/ClaChartTooltip';

interface FondeoTabProps {
  data: ComputedDashboardData;
  filters: DashboardFilters;
  isDark: boolean;
}

export function FondeoTab({ data, filters, isDark }: FondeoTabProps) {
  const [ldrMode, setLdrMode] = useState<'total' | 'currency'>('total');
  const palette = isDark ? CLA_CHART_COLORS.dark : CLA_CHART_COLORS.light;
  const gridColor = isDark ? 'rgba(148,163,184,0.16)' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const themeKey = isDark ? 'dark' : 'light';

  const ytdTag = `vs ${data.ytdBaseLabel}`;
  const { scopeKpis, focusKpis } = data;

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
      return { Vista: v, Ahorro: a, Plazo: p, casa: Number((v + a).toFixed(1)) };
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

  // LDR comparison: focus + peers (Total and MN vs ME)
  const ldrChartData = useMemo(() => {
    return data.benchmarkEntities
      .filter((e) => e.ldr !== null && e.ldr < 400)
      .sort((a, b) => (b.ldr ?? 0) - (a.ldr ?? 0))
      .slice(0, 12)
      .map((e) => ({
        name: e.empresa,
        ldr: Number((e.ldr ?? 0).toFixed(1)),
        ldrMn: e.ldrMn !== null && e.ldrMn < 400 ? Number(e.ldrMn.toFixed(1)) : null,
        ldrMe: e.ldrMe !== null && e.ldrMe < 400 ? Number(e.ldrMe.toFixed(1)) : null,
        isFocus: e.isFocus,
      }));
  }, [data.benchmarkEntities]);

  const columns: TableColumn<EntityComputedRow>[] = [
    {
      key: 'empresa',
      label: 'Entidad Financiera',
      sortValue: (r) => r.empresa,
      render: (r) => (
        <div className="flex items-center gap-2 min-w-[165px]">
          <span className="font-medium">{r.empresa}</span>
          {r.isFocus && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-[#FA1C71] text-white shrink-0">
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
      optional: true,
      sortValue: (r) => r.vista,
      render: (r) => formatPEN(r.vista, { compact: true }),
      csvValue: (r) => Math.round(r.vista * 1000),
      footerRender: (rows) => formatPEN(rows.reduce((s, r) => s + r.vista, 0), { compact: true }),
    },
    {
      key: 'ahorro',
      label: 'Dep. Ahorro',
      align: 'right',
      optional: true,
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
      key: 'casaPct',
      label: 'CASA %',
      align: 'right',
      sortValue: (r) => r.casaPct,
      render: (r) => <span className="font-semibold">{formatPercent(r.casaPct, 1)}</span>,
      csvValue: (r) => Number(r.casaPct.toFixed(2)),
      footerRender: () => formatPercent(scopeKpis.casaPct, 1),
    },
    {
      key: 'depYtd',
      label: `Dep. ${ytdTag}`,
      align: 'right',
      optional: true,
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
      key: 'dolCred',
      label: 'Dol. Créd.',
      align: 'right',
      sortValue: (r) => r.dolarizacionCreditos,
      render: (r) => formatPercent(r.dolarizacionCreditos, 1),
      csvValue: (r) => Number(r.dolarizacionCreditos.toFixed(2)),
      footerRender: () => formatPercent(scopeKpis.dolarizacionCreditos, 1),
    },
    {
      key: 'dolDep',
      label: 'Dol. Dep.',
      align: 'right',
      optional: true,
      sortValue: (r) => r.dolarizacionDepositos,
      render: (r) => formatPercent(r.dolarizacionDepositos, 1),
      csvValue: (r) => Number(r.dolarizacionDepositos.toFixed(2)),
      footerRender: () => formatPercent(scopeKpis.dolarizacionDepositos, 1),
    },
    {
      key: 'dolGap',
      label: 'Gap ME (pp)',
      align: 'right',
      sortValue: (r) => r.dolarizacionGapPp,
      render: (r) => (
        <span
          className={`font-semibold ${
            Math.abs(r.dolarizacionGapPp) > 15
              ? 'text-[var(--cla-magenta)]'
              : Math.abs(r.dolarizacionGapPp) > 8
                ? 'text-[var(--cla-amber)]'
                : 'text-[var(--cla-text-secondary)]'
          }`}
        >
          {formatPP(r.dolarizacionGapPp, 1)}
        </span>
      ),
      csvValue: (r) => Number(r.dolarizacionGapPp.toFixed(2)),
      footerRender: () => formatPP(scopeKpis.dolarizacionGapPp, 1),
    },
    {
      key: 'ldr',
      label: 'LDR Total',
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
    {
      key: 'ldrMn',
      label: 'LDR MN %',
      align: 'right',
      optional: true,
      sortValue: (r) => r.ldrMn,
      render: (r) => formatPercent(r.ldrMn, 1),
      csvValue: (r) => (r.ldrMn !== null ? Number(r.ldrMn.toFixed(2)) : ''),
      footerRender: () => formatPercent(scopeKpis.ldrMn, 1),
    },
    {
      key: 'ldrMe',
      label: 'LDR ME %',
      align: 'right',
      optional: true,
      sortValue: (r) => r.ldrMe,
      render: (r) => formatPercent(r.ldrMe, 1),
      csvValue: (r) => (r.ldrMe !== null ? Number(r.ldrMe.toFixed(2)) : ''),
      footerRender: () => formatPercent(scopeKpis.ldrMe, 1),
    },
    {
      key: 'brechaFondeo',
      label: 'Brecha (Dep−Créd)',
      align: 'right',
      sortValue: (r) => r.brechaFondeo,
      render: (r) => (
        <span
          className={`font-semibold ${
            r.brechaFondeo >= 0 ? 'text-[var(--cla-green)]' : 'text-[var(--cla-magenta)]'
          }`}
        >
          {r.brechaFondeo >= 0 ? '+' : ''}
          {formatPEN(r.brechaFondeo, { compact: true })}
        </span>
      ),
      csvValue: (r) => Math.round(r.brechaFondeo * 1000),
      footerRender: () =>
        `${scopeKpis.brechaFondeo >= 0 ? '+' : ''}${formatPEN(scopeKpis.brechaFondeo, { compact: true })}`,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Top 4 Fondeo, CASA, FX Gap & LDR KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Ratio CASA (Vista + Ahorro)"
          value={formatPercent(scopeKpis.casaPct, 1)}
          sublabel={`Plazo: ${formatPercent(scopePlazoPct, 1)} (Ahorro ${formatPercent(scopeAhorroPct, 1)} · Vista ${formatPercent(scopeVistaPct, 1)}) | Foco CASA: ${formatPercent(focusKpis.casaPct, 1)}`}
          ytdDeltaPp={scopeKpis.casaDeltaYtdPp}
          ytdLabel={ytdTag}
          accent="default"
          progressPct={scopeKpis.casaPct}
          progressLabel="Fondeo Transaccional (CASA)"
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
          label="Descalce Cambiario (Gap ME)"
          value={formatPP(scopeKpis.dolarizacionGapPp, 1)}
          sublabel={`Dol. Dep: ${formatPercent(scopeKpis.dolarizacionDepositos, 1)} · Foco Gap: ${formatPP(focusKpis.dolarizacionGapPp, 2)}`}
          deltaPp={scopeKpis.dolarizacionDepositosDeltaPp}
          deltaPpLabel="Dol. Dep YoY"
          ytdDeltaPp={scopeKpis.dolarizacionDepositosYtdDeltaPp}
          ytdLabel={`Dep ${ytdTag}`}
          polarity="lower-is-better"
          accent="green"
        />

        <KpiCard
          label="Ratio LDR (Total · MN · ME)"
          value={formatPercent(scopeKpis.ldr, 1)}
          sublabel={`MN: ${formatPercent(scopeKpis.ldrMn, 1)} · ME: ${formatPercent(scopeKpis.ldrMe, 1)} | Foco: ${formatPercent(focusKpis.ldr, 1)}`}
          deltaPp={scopeKpis.ldrDeltaPp}
          deltaPpLabel="YoY"
          ytdDeltaPp={scopeKpis.ldrYtdDeltaPp}
          ytdLabel={ytdTag}
          extraPill={{
            text: `Brecha ${scopeKpis.brechaFondeo >= 0 ? '+' : ''}${formatPEN(scopeKpis.brechaFondeo, { compact: true })}`,
            className: scopeKpis.brechaFondeo >= 0 ? 'cla-badge-success' : 'cla-badge-warning',
            title: 'Superávit (+) o Déficit (−) de Depósitos frente a Créditos Directos',
          }}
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
              Composición porcentual (CASA = Vista + Ahorro) comparada con {focusKpis.empresa} ({formatPeriodoLong(data.activePeriodoKey)})
            </p>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                key={`fund-mix-${themeKey}`}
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
                  content={(props) => (
                    <ClaChartTooltip
                      active={props.active}
                      payload={props.payload as never}
                      label={props.label}
                      isDark={isDark}
                      valueFormatter={(v) => `${v.toFixed(1)}%`}
                      extraRows={(items) => {
                        const row = items[0]?.payload as { casa?: number } | undefined;
                        if (row?.casa === undefined) return [];
                        return [{ label: 'Total CASA (Vista+Ahorro)', value: `${row.casa.toFixed(1)}%`, accent: '#6EE7B7' }];
                      }}
                    />
                  )}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Plazo" stackId="a" fill={palette[0]} isAnimationActive={false} />
                <Bar dataKey="Ahorro" stackId="a" fill={palette[1]} isAnimationActive={false} />
                <Bar dataKey="Vista" stackId="a" fill={palette[4]} radius={[0, 4, 4, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Dollarization & Currency Gap Trend */}
        <div className="cla-card p-4 lg:col-span-6 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
              Evolución de la Dolarización y Brecha Cambiaria (% ME)
            </h3>
            <p className="text-xs text-[var(--cla-text-muted)]">
              Participación de cartera y captaciones en ME sobre totales (independiente del filtro de moneda)
            </p>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                key={`dol-trend-${themeKey}`}
                data={data.systemTimeSeries}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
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
                  content={(props) => (
                    <ClaChartTooltip
                      active={props.active}
                      payload={props.payload as never}
                      label={props.label}
                      isDark={isDark}
                      valueFormatter={(v) => formatPercent(v, 2)}
                      extraRows={(items) => {
                        const row = items[0]?.payload as { dolarizacionGapPp?: number } | undefined;
                        if (row?.dolarizacionGapPp === undefined) return [];
                        return [
                          {
                            label: 'Descalce (Créd − Dep)',
                            value: formatPP(row.dolarizacionGapPp, 2),
                            accent: '#FCD34D',
                          },
                        ];
                      }}
                    />
                  )}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="dolarizacionCreditos"
                  name="Dolarización Créditos (%)"
                  stroke={palette[0]}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="dolarizacionDepositos"
                  name="Dolarización Depósitos (%)"
                  stroke="#FA1C71"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Stacked Deposit Mix Over Time + LDR by Peers (Total vs MN/ME toggle) */}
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
              <AreaChart
                key={`dep-mix-${themeKey}`}
                data={data.systemTimeSeries}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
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
                <Area type="monotone" dataKey="plazo" name="Plazo" stackId="1" stroke={palette[0]} fill={palette[0]} fillOpacity={0.78} isAnimationActive={false} />
                <Area type="monotone" dataKey="ahorro" name="Ahorro" stackId="1" stroke={palette[1]} fill={palette[1]} fillOpacity={0.72} isAnimationActive={false} />
                <Area type="monotone" dataKey="vista" name="Vista" stackId="1" stroke={palette[4]} fill={palette[4]} fillOpacity={0.68} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="cla-card p-4 lg:col-span-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                Ratio Créditos / Depósitos (LDR %) — Entidad Foco vs Pares
              </h3>
              <p className="text-xs text-[var(--cla-text-muted)]">
                {ldrMode === 'total'
                  ? 'Referencia en 100% (créditos 100% fondeados con depósitos del público)'
                  : 'Comparativa LDR en Moneda Nacional (MN) vs Moneda Extranjera (ME)'}
              </p>
            </div>
            <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden self-start shrink-0">
              <button
                type="button"
                onClick={() => setLdrMode('total')}
                className={`px-2 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  ldrMode === 'total'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                Total
              </button>
              <button
                type="button"
                onClick={() => setLdrMode('currency')}
                className={`px-2 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  ldrMode === 'currency'
                    ? 'bg-[var(--cla-navy-btn)] text-white'
                    : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                }`}
              >
                MN vs ME
              </button>
            </div>
          </div>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                key={`ldr-peers-${themeKey}-${ldrMode}`}
                data={ldrChartData}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 6, bottom: 4 }}
              >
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
                  content={(props) => (
                    <ClaChartTooltip
                      active={props.active}
                      payload={props.payload as never}
                      label={props.label}
                      isDark={isDark}
                      valueFormatter={(v) => `${v.toFixed(1)}%`}
                    />
                  )}
                />
                {ldrMode === 'total' ? (
                  <Bar dataKey="ldr" name="LDR Total %" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                    {ldrChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.isFocus ? '#FA1C71' : palette[3]} />
                    ))}
                  </Bar>
                ) : (
                  <>
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="ldrMn" name="LDR MN %" fill={palette[0]} radius={[0, 4, 4, 0]} isAnimationActive={false} />
                    <Bar dataKey="ldrMe" name="LDR ME %" fill="#FA1C71" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                  </>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Executive Table */}
      <ExecutiveTable
        title={`Detalle de Fondeo, CASA, Descalce Cambiario y LDR (${formatPeriodoLong(data.activePeriodoKey)})`}
        subtitle="Composición de depósitos, ratio CASA, Gap ME, LDR segmentado (MN/ME) y brecha neta de fondeo por entidad"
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
