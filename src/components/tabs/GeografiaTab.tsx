'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronRight, Compass, Loader2, MapPin } from 'lucide-react';
import {
  computeDepartmentSummary,
  DepartmentAggRow,
  getComparisonPeriodKeys,
  getCreditosByMoneda,
  getDepositosByMoneda,
} from '@/lib/analytics';
import { DashboardFilters, SbsEntidadDeptoRow, SbsGeoDetalleRow } from '@/types/sbs';
import {
  calcGrowthPct,
  CLA_CHART_COLORS,
  formatAxisPEN,
  formatInt,
  formatPEN,
  formatPercent,
  formatPeriodoLong,
  formatPeriodoShort,
  getHhiClassification,
} from '@/lib/format';
import { MapMetric, PeruChoroplethMap } from '@/components/PeruChoroplethMap';
import { ExecutiveTable, TableColumn } from '@/components/ExecutiveTable';
import { ClaChartTooltip } from '@/components/ClaChartTooltip';

interface GeografiaTabProps {
  filters: DashboardFilters;
  isDark: boolean;
  requestedDepartamento?: string | null;
  onConsumedRequestedDepto?: () => void;
}

interface GeoSummaryPayload {
  periodoKey: number;
  prevYearKey: number;
  ytdBaseKey: number;
  rows: SbsEntidadDeptoRow[];
}

interface GeoDrilldownPayload {
  periodoKey: number;
  prevYearKey: number;
  ytdBaseKey: number;
  departamento: string;
  rows: SbsGeoDetalleRow[];
}

interface DistrictComputedRow {
  provincia: string;
  distrito: string;
  creditos: number;
  creditosYtd: number | null;
  creditosYoy: number | null;
  depositos: number;
  oficinas: number;
  numEntidades: number;
  focusCreditos: number;
  focusOficinas: number;
  focusShare: number;
}

export function GeografiaTab({
  filters,
  isDark,
  requestedDepartamento,
  onConsumedRequestedDepto,
}: GeografiaTabProps) {
  const [summary, setSummary] = useState<GeoSummaryPayload | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [mapMetric, setMapMetric] = useState<MapMetric>('creditos');
  const [selectedDepto, setSelectedDepto] = useState<string>(
    requestedDepartamento || (filters.departamento !== 'ALL' ? filters.departamento : 'Puno')
  );
  const [selectedProvincia, setSelectedProvincia] = useState<string>('ALL');

  const [drilldown, setDrilldown] = useState<GeoDrilldownPayload | null>(null);
  const [loadingDrill, setLoadingDrill] = useState(false);

  const themeKey = isDark ? 'dark' : 'light';

  // Consume cross-tab jump target from Análisis por Empresa
  useEffect(() => {
    if (requestedDepartamento) {
      setSelectedDepto(requestedDepartamento);
      setSelectedProvincia('ALL');
      onConsumedRequestedDepto?.();
    }
  }, [requestedDepartamento, onConsumedRequestedDepto]);

  // Sync with global department filter when changed
  useEffect(() => {
    if (filters.departamento !== 'ALL') {
      setSelectedDepto(filters.departamento);
      setSelectedProvincia('ALL');
    }
  }, [filters.departamento]);

  // Fetch department summary for selected periodoKey
  useEffect(() => {
    let cancelled = false;
    setLoadingSummary(true);
    setSummaryError(null);
    fetch(`/api/sbs/geo-summary?periodoKey=${filters.periodoKey}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((payload: GeoSummaryPayload) => {
        if (!cancelled) setSummary(payload);
      })
      .catch((err) => {
        if (!cancelled) setSummaryError(err instanceof Error ? err.message : 'Error cargando geografía');
      })
      .finally(() => {
        if (!cancelled) setLoadingSummary(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filters.periodoKey]);

  // Fetch Provincia/Distrito drill-down when selectedDepto or periodo or tipoInstitucion changes
  useEffect(() => {
    if (!selectedDepto) return;
    let cancelled = false;
    setLoadingDrill(true);
    const params = new URLSearchParams({
      periodoKey: String(filters.periodoKey),
      departamento: selectedDepto,
      tipoInstitucion: filters.tipoInstitucion,
    });
    fetch(`/api/sbs/geo-drilldown?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((payload: GeoDrilldownPayload) => {
        if (!cancelled) setDrilldown(payload);
      })
      .catch(() => {
        if (!cancelled) setDrilldown(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDrill(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filters.periodoKey, selectedDepto, filters.tipoInstitucion]);

  const ytdBaseKey = summary?.ytdBaseKey ?? getComparisonPeriodKeys(filters.periodoKey).ytdBaseKey;
  const ytdBaseLabel = formatPeriodoShort(ytdBaseKey);
  const ytdTag = `vs ${ytdBaseLabel}`;

  const deptSummary = useMemo(() => {
    if (!summary) return null;
    return computeDepartmentSummary(summary.rows, {
      periodoKey: summary.periodoKey,
      prevYearKey: summary.prevYearKey,
      ytdBaseKey: summary.ytdBaseKey,
      tipoInstitucion: filters.tipoInstitucion,
      entidadFoco: filters.entidadFoco,
      moneda: filters.moneda,
    });
  }, [summary, filters.tipoInstitucion, filters.entidadFoco, filters.moneda]);

  const selectedDeptObj = useMemo(() => {
    if (!deptSummary) return null;
    const all = deptSummary.extranjero
      ? [...deptSummary.peruDepartments, deptSummary.extranjero]
      : deptSummary.peruDepartments;
    return all.find((d) => d.departamento === selectedDepto) ?? deptSummary.peruDepartments[0] ?? null;
  }, [deptSummary, selectedDepto]);

  // Aggregate Provincia and Distrito rows from drilldown payload
  const { provinciasChart, distritosRows } = useMemo(() => {
    if (!drilldown) return { provinciasChart: [], distritosRows: [] };

    const cur = drilldown.rows.filter((r) => r.periodo_key === drilldown.periodoKey);
    const py = drilldown.rows.filter((r) => r.periodo_key === drilldown.prevYearKey);
    const ytd = drilldown.rows.filter((r) => r.periodo_key === drilldown.ytdBaseKey);

    const provMap = new Map<string, { provincia: string; creditos: number; focusCreditos: number; oficinas: number }>();
    const distMap = new Map<
      string,
      {
        provincia: string;
        distrito: string;
        creditos: number;
        depositos: number;
        oficinas: number;
        entidades: Set<string>;
        focusCreditos: number;
        focusOficinas: number;
      }
    >();
    const distPyMap = new Map<string, number>();
    const distYtdMap = new Map<string, number>();

    for (const r of py) {
      const key = `${r.provincia}|||${r.distrito}`;
      distPyMap.set(key, (distPyMap.get(key) ?? 0) + getCreditosByMoneda(r, filters.moneda));
    }

    for (const r of ytd) {
      const key = `${r.provincia}|||${r.distrito}`;
      distYtdMap.set(key, (distYtdMap.get(key) ?? 0) + getCreditosByMoneda(r, filters.moneda));
    }

    for (const r of cur) {
      const cred = getCreditosByMoneda(r, filters.moneda);
      const dep = getDepositosByMoneda(r, filters.moneda);
      const isFocus = r.empresa === filters.entidadFoco;

      const p = provMap.get(r.provincia) ?? {
        provincia: r.provincia,
        creditos: 0,
        focusCreditos: 0,
        oficinas: 0,
      };
      p.creditos += cred;
      p.oficinas += r.num_oficinas;
      if (isFocus) p.focusCreditos += cred;
      provMap.set(r.provincia, p);

      const dKey = `${r.provincia}|||${r.distrito}`;
      const d = distMap.get(dKey) ?? {
        provincia: r.provincia,
        distrito: r.distrito,
        creditos: 0,
        depositos: 0,
        oficinas: 0,
        entidades: new Set<string>(),
        focusCreditos: 0,
        focusOficinas: 0,
      };
      d.creditos += cred;
      d.depositos += dep;
      d.oficinas += r.num_oficinas;
      d.entidades.add(r.empresa);
      if (isFocus) {
        d.focusCreditos += cred;
        d.focusOficinas += r.num_oficinas;
      }
      distMap.set(dKey, d);
    }

    const provinciasChart = Array.from(provMap.values())
      .sort((a, b) => b.creditos - a.creditos)
      .slice(0, 12);

    const distritosRows: DistrictComputedRow[] = Array.from(distMap.entries())
      .map(([key, d]) => {
        const pyCred = distPyMap.get(key) ?? null;
        const ytdCred = distYtdMap.get(key) ?? null;
        return {
          provincia: d.provincia,
          distrito: d.distrito,
          creditos: d.creditos,
          creditosYtd: calcGrowthPct(d.creditos, ytdCred),
          creditosYoy: calcGrowthPct(d.creditos, pyCred),
          depositos: d.depositos,
          oficinas: d.oficinas,
          numEntidades: d.entidades.size,
          focusCreditos: d.focusCreditos,
          focusOficinas: d.focusOficinas,
          focusShare: d.creditos > 0 ? (d.focusCreditos / d.creditos) * 100 : 0,
        };
      })
      .filter((r) => selectedProvincia === 'ALL' || r.provincia === selectedProvincia)
      .sort((a, b) => b.creditos - a.creditos);

    return { provinciasChart, distritosRows };
  }, [drilldown, filters.moneda, filters.entidadFoco, selectedProvincia]);

  const palette = isDark ? CLA_CHART_COLORS.dark : CLA_CHART_COLORS.light;
  const gridColor = isDark ? 'rgba(148,163,184,0.16)' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';

  const topExLima = useMemo(() => {
    if (!deptSummary) return [];
    return deptSummary.peruDepartments
      .filter((d) => d.departamento.toLowerCase() !== 'lima')
      .slice(0, 10);
  }, [deptSummary]);

  const allDeptRows = useMemo(() => {
    if (!deptSummary) return [];
    return deptSummary.extranjero
      ? [...deptSummary.peruDepartments, deptSummary.extranjero]
      : deptSummary.peruDepartments;
  }, [deptSummary]);

  const deptColumns: TableColumn<DepartmentAggRow>[] = [
    {
      key: 'departamento',
      label: 'Departamento',
      sortValue: (r) => r.departamento,
      render: (r) => (
        <div className="flex items-center gap-1.5 min-w-[130px]">
          <MapPin className="w-3.5 h-3.5 text-[var(--cla-blue)] shrink-0" />
          <span className="font-semibold">{r.departamento}</span>
        </div>
      ),
      csvValue: (r) => r.departamento,
      footerRender: (rows) => `Total (${rows.length} regiones)`,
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
      key: 'creditosYtd',
      label: `Créd. ${ytdTag}`,
      align: 'right',
      sortValue: (r) => r.creditosYtd,
      render: (r) =>
        r.creditosYtd === null ? (
          <span className="text-[var(--cla-text-muted)]">N/D</span>
        ) : (
          <span className={`cla-badge ${r.creditosYtd >= 0 ? 'cla-badge-success' : 'cla-badge-danger'}`}>
            {formatPercent(r.creditosYtd, 1, true)}
          </span>
        ),
      csvValue: (r) => (r.creditosYtd !== null ? Number(r.creditosYtd.toFixed(2)) : ''),
    },
    {
      key: 'creditosYoy',
      label: 'Créd. YoY %',
      align: 'right',
      optional: true,
      sortValue: (r) => r.creditosYoy,
      render: (r) =>
        r.creditosYoy === null ? (
          <span className="text-[var(--cla-text-muted)]">N/D</span>
        ) : (
          <span className={`cla-badge ${r.creditosYoy >= 0 ? 'cla-badge-success' : 'cla-badge-danger'}`}>
            {formatPercent(r.creditosYoy, 1, true)}
          </span>
        ),
      csvValue: (r) => (r.creditosYoy !== null ? Number(r.creditosYoy.toFixed(2)) : ''),
    },
    {
      key: 'share',
      label: 'Share Nac.',
      align: 'right',
      sortValue: (r) => r.shareNacionalCreditos,
      render: (r) => formatPercent(r.shareNacionalCreditos, 2),
      csvValue: (r) => Number(r.shareNacionalCreditos.toFixed(2)),
      footerRender: (rows) => formatPercent(rows.reduce((s, r) => s + r.shareNacionalCreditos, 0), 1),
    },
    {
      key: 'hhi',
      label: 'HHI Conc.',
      align: 'right',
      sortValue: (r) => r.hhiCreditos,
      render: (r) => {
        const meta = getHhiClassification(r.hhiCreditos);
        return (
          <span title={`${meta.label} · CR3: ${formatPercent(r.cr3Creditos, 1)}`} className={`cla-badge ${meta.badgeClass}`}>
            {formatInt(r.hhiCreditos)}
          </span>
        );
      },
      csvValue: (r) => Math.round(r.hhiCreditos),
    },
    {
      key: 'depositos',
      label: 'Depósitos',
      align: 'right',
      optional: true,
      sortValue: (r) => r.depositos,
      render: (r) => formatPEN(r.depositos, { compact: true }),
      csvValue: (r) => Math.round(r.depositos * 1000),
      footerRender: (rows) => formatPEN(rows.reduce((s, r) => s + r.depositos, 0), { compact: true }),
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
      key: 'saldoOfic',
      label: 'Saldo / Ofic.',
      align: 'right',
      optional: true,
      sortValue: (r) => r.creditosPorOficina,
      render: (r) => formatPEN(r.creditosPorOficina, { compact: true }),
      csvValue: (r) => (r.creditosPorOficina !== null ? Math.round(r.creditosPorOficina * 1000) : ''),
    },
    {
      key: 'focusCreditos',
      label: `Créd. ${filters.entidadFoco}`,
      align: 'right',
      sortValue: (r) => r.focusCreditos,
      render: (r) =>
        r.focusCreditos > 0 ? (
          <span className="font-semibold text-[var(--cla-magenta)]">
            {formatPEN(r.focusCreditos, { compact: true })}
          </span>
        ) : (
          <span className="text-[var(--cla-text-muted)]">—</span>
        ),
      csvValue: (r) => Math.round(r.focusCreditos * 1000),
      footerRender: (rows) => formatPEN(rows.reduce((s, r) => s + r.focusCreditos, 0), { compact: true }),
    },
    {
      key: 'focusShare',
      label: 'Share Foco',
      align: 'right',
      sortValue: (r) => r.focusShareDepto,
      render: (r) => (r.focusCreditos > 0 ? formatPercent(r.focusShareDepto, 2) : '—'),
      csvValue: (r) => Number(r.focusShareDepto.toFixed(2)),
    },
    {
      key: 'focusOfic',
      label: 'Ofic. Foco',
      align: 'right',
      optional: true,
      sortValue: (r) => r.focusOficinas,
      render: (r) => (r.focusOficinas > 0 ? formatInt(r.focusOficinas) : '—'),
      csvValue: (r) => r.focusOficinas,
      footerRender: (rows) => formatInt(rows.reduce((s, r) => s + r.focusOficinas, 0)),
    },
  ];

  const distColumns: TableColumn<DistrictComputedRow>[] = [
    {
      key: 'provincia',
      label: 'Provincia',
      sortValue: (r) => r.provincia,
      render: (r) => <span className="font-medium">{r.provincia}</span>,
      csvValue: (r) => r.provincia,
      footerRender: (rows) => `Total (${rows.length} distritos)`,
    },
    {
      key: 'distrito',
      label: 'Distrito',
      sortValue: (r) => r.distrito,
      render: (r) => <span className="font-semibold text-[var(--cla-text-heading)]">{r.distrito}</span>,
      csvValue: (r) => r.distrito,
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
      key: 'ytd',
      label: `Créd. ${ytdTag}`,
      align: 'right',
      sortValue: (r) => r.creditosYtd,
      render: (r) =>
        r.creditosYtd === null ? (
          <span className="text-[var(--cla-text-muted)]">N/D</span>
        ) : (
          <span className={`cla-badge ${r.creditosYtd >= 0 ? 'cla-badge-success' : 'cla-badge-danger'}`}>
            {formatPercent(r.creditosYtd, 1, true)}
          </span>
        ),
      csvValue: (r) => (r.creditosYtd !== null ? Number(r.creditosYtd.toFixed(2)) : ''),
    },
    {
      key: 'yoy',
      label: 'Créd. YoY %',
      align: 'right',
      optional: true,
      sortValue: (r) => r.creditosYoy,
      render: (r) =>
        r.creditosYoy === null ? (
          <span className="text-[var(--cla-text-muted)]">N/D</span>
        ) : (
          <span className={`cla-badge ${r.creditosYoy >= 0 ? 'cla-badge-success' : 'cla-badge-danger'}`}>
            {formatPercent(r.creditosYoy, 1, true)}
          </span>
        ),
      csvValue: (r) => (r.creditosYoy !== null ? Number(r.creditosYoy.toFixed(2)) : ''),
    },
    {
      key: 'depositos',
      label: 'Depósitos',
      align: 'right',
      optional: true,
      sortValue: (r) => r.depositos,
      render: (r) => formatPEN(r.depositos, { compact: true }),
      csvValue: (r) => Math.round(r.depositos * 1000),
      footerRender: (rows) => formatPEN(rows.reduce((s, r) => s + r.depositos, 0), { compact: true }),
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
      key: 'entidades',
      label: 'Entidades',
      align: 'right',
      optional: true,
      sortValue: (r) => r.numEntidades,
      render: (r) => formatInt(r.numEntidades),
      csvValue: (r) => r.numEntidades,
    },
    {
      key: 'focusCred',
      label: `Créd. ${filters.entidadFoco}`,
      align: 'right',
      sortValue: (r) => r.focusCreditos,
      render: (r) =>
        r.focusCreditos > 0 ? (
          <span className="font-semibold text-[var(--cla-magenta)]">
            {formatPEN(r.focusCreditos, { compact: true })} ({formatPercent(r.focusShare, 1)})
          </span>
        ) : (
          <span className="text-[var(--cla-text-muted)]">—</span>
        ),
      csvValue: (r) => Math.round(r.focusCreditos * 1000),
      footerRender: (rows) => formatPEN(rows.reduce((s, r) => s + r.focusCreditos, 0), { compact: true }),
    },
  ];

  if (loadingSummary && !deptSummary) {
    return (
      <div className="cla-card p-12 flex flex-col items-center justify-center gap-3 text-[var(--cla-text-muted)]">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--cla-cyan)]" />
        <span className="text-xs font-medium">Cargando distribución departamental SBS desde Supabase...</span>
      </div>
    );
  }

  if (summaryError) {
    return (
      <div className="cla-card p-6 border-l-4 border-[var(--cla-magenta)] text-xs text-[var(--cla-danger-text)]">
        Error cargando datos geográficos: {summaryError}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Row 1: Peru Choropleth Map + Right Regional Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6">
          {deptSummary && (
            <PeruChoroplethMap
              departments={deptSummary.peruDepartments}
              extranjero={deptSummary.extranjero}
              selectedDepartamento={selectedDepto}
              onSelectDepartamento={(dep) => {
                setSelectedDepto(dep);
                setSelectedProvincia('ALL');
              }}
              metric={mapMetric}
              onChangeMetric={setMapMetric}
              entidadFoco={filters.entidadFoco}
              ytdBaseLabel={ytdBaseLabel}
              isDark={isDark}
            />
          )}
        </div>

        <div className="lg:col-span-6 flex flex-col gap-4">
          {/* Selected Department Spotlight Card */}
          {selectedDeptObj && (
            <div className="cla-kpi-card cla-kpi-card-cyan p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--cla-blue)]">
                    Región Seleccionada para Drill-down
                  </span>
                  <h3 className="text-lg font-extrabold text-[var(--cla-text-heading)]">
                    {selectedDeptObj.departamento}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="cla-badge cla-badge-info">
                    {formatPercent(selectedDeptObj.shareNacionalCreditos, 2)} nac.
                  </span>
                  <span
                    className={`cla-badge ${getHhiClassification(selectedDeptObj.hhiCreditos).badgeClass}`}
                    title={`CR3: ${formatPercent(selectedDeptObj.cr3Creditos, 1)}`}
                  >
                    HHI {formatInt(selectedDeptObj.hhiCreditos)} ({getHhiClassification(selectedDeptObj.hhiCreditos).short})
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 cla-tabular">
                <div className="p-2.5 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)]">
                  <div className="text-[11px] text-[var(--cla-text-muted)]">Créditos Región</div>
                  <div className="text-sm font-extrabold text-[var(--cla-text-heading)] mt-0.5">
                    {formatPEN(selectedDeptObj.creditos, { compact: true })}
                  </div>
                  <div
                    className={`text-[11px] font-semibold ${
                      (selectedDeptObj.creditosYtd ?? 0) >= 0
                        ? 'text-[var(--cla-green)]'
                        : 'text-[var(--cla-magenta)]'
                    }`}
                  >
                    {ytdTag}: {formatPercent(selectedDeptObj.creditosYtd, 1, true)}
                  </div>
                  <div className="text-[10px] text-[var(--cla-text-muted)]">
                    YoY: {formatPercent(selectedDeptObj.creditosYoy, 1, true)}
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)]">
                  <div className="text-[11px] text-[var(--cla-text-muted)]">Depósitos Región</div>
                  <div className="text-sm font-extrabold text-[var(--cla-text-heading)] mt-0.5">
                    {formatPEN(selectedDeptObj.depositos, { compact: true })}
                  </div>
                  <div className="text-[11px] text-[var(--cla-text-muted)]">
                    {formatInt(selectedDeptObj.oficinas)} ofic. · {selectedDeptObj.numEntidades} ent.
                  </div>
                  <div className="text-[10px] text-[var(--cla-text-muted)]">
                    {formatPEN(selectedDeptObj.creditosPorOficina, { compact: true })}/of.
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)]">
                  <div
                    className="text-[11px] text-[var(--cla-magenta)] font-semibold leading-tight"
                    title={filters.entidadFoco}
                  >
                    {filters.entidadFoco}
                  </div>
                  <div className="text-sm font-extrabold text-[var(--cla-text-heading)] mt-0.5">
                    {selectedDeptObj.focusCreditos > 0
                      ? formatPEN(selectedDeptObj.focusCreditos, { compact: true })
                      : 'Sin presencia'}
                  </div>
                  <div className="text-[11px] text-[var(--cla-text-muted)]">
                    {selectedDeptObj.focusOficinas} oficinas foco
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)]">
                  <div className="text-[11px] text-[var(--cla-text-muted)]">Share Foco Región</div>
                  <div className="text-sm font-extrabold text-[var(--cla-magenta)] mt-0.5">
                    {selectedDeptObj.focusCreditos > 0
                      ? formatPercent(selectedDeptObj.focusShareDepto, 2)
                      : '0.0%'}
                  </div>
                  <div
                    className={`text-[11px] font-semibold ${
                      (selectedDeptObj.focusCreditosYtd ?? 0) >= 0
                        ? 'text-[var(--cla-green)]'
                        : 'text-[var(--cla-magenta)]'
                    }`}
                  >
                    {ytdTag}: {formatPercent(selectedDeptObj.focusCreditosYtd, 1, true)}
                  </div>
                  <div className="text-[10px] text-[var(--cla-text-muted)]">
                    YoY: {formatPercent(selectedDeptObj.focusCreditosYoy, 1, true)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Top 10 Regiones (excluyendo Lima) */}
          <div className="cla-card p-4 flex-1 flex flex-col">
            <div className="mb-2">
              <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                Top 10 Regiones por Créditos (excluyendo Lima)
              </h3>
              <p className="text-xs text-[var(--cla-text-muted)]">
                Haz clic en una barra para inspeccionar sus provincias y distritos
              </p>
            </div>
            <div className="h-[310px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  key={`geo-top-${themeKey}`}
                  data={topExLima}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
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
                    dataKey="departamento"
                    tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    width={96}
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
                          const row = items[0]?.payload as DepartmentAggRow | undefined;
                          if (!row) return [];
                          return [
                            { label: `Crec. ${ytdTag}`, value: formatPercent(row.creditosYtd, 1, true) },
                            { label: 'HHI Región', value: formatInt(row.hhiCreditos) },
                          ];
                        }}
                      />
                    )}
                  />
                  <Bar
                    dataKey="creditos"
                    name="Créditos Directos"
                    radius={[0, 4, 4, 0]}
                    cursor="pointer"
                    isAnimationActive={false}
                    onClick={(barData) => {
                      if (barData?.departamento) {
                        setSelectedDepto(String(barData.departamento));
                        setSelectedProvincia('ALL');
                      }
                    }}
                  >
                    {topExLima.map((entry) => (
                      <Cell
                        key={entry.departamento}
                        fill={entry.departamento === selectedDepto ? '#FA1C71' : palette[0]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* NEW: White-Space Opportunities Radar (Regions where Focus Entity has 0 offices) */}
      {deptSummary && deptSummary.whiteSpaceDepartments.length > 0 && (
        <div className="cla-card p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[var(--cla-border)]">
            <div className="flex items-start gap-2">
              <Compass className="w-4 h-4 text-[var(--cla-magenta)] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                  Radar de Oportunidades Territoriales (&ldquo;White-Space&rdquo;) — Plazas sin Oficinas de {filters.entidadFoco}
                </h3>
                <p className="text-xs text-[var(--cla-text-muted)]">
                  Regiones ordenadas por tamaño de mercado donde {filters.entidadFoco} aún no opera agencias · Haz clic para explorar sus provincias y distritos
                </p>
              </div>
            </div>
            <span className="cla-badge cla-badge-info self-start shrink-0">
              {deptSummary.whiteSpaceDepartments.length} regiones sin presencia
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 cla-tabular">
            {deptSummary.whiteSpaceDepartments.slice(0, 8).map((dep) => {
              const hhiMeta = getHhiClassification(dep.hhiCreditos);
              const isSelected = dep.departamento === selectedDepto;
              return (
                <button
                  key={dep.departamento}
                  type="button"
                  onClick={() => {
                    setSelectedDepto(dep.departamento);
                    setSelectedProvincia('ALL');
                  }}
                  className={`text-left p-3 rounded-lg border transition-all cursor-pointer hover:shadow-sm ${
                    isSelected
                      ? 'border-[var(--cla-magenta)] bg-[var(--cla-info-bg)]'
                      : 'border-[var(--cla-border)] bg-[var(--cla-bg)] hover:border-[var(--cla-cyan)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-extrabold text-[var(--cla-text-heading)] truncate">
                      {dep.departamento}
                    </span>
                    <span className={`cla-badge text-[10px] ${hhiMeta.badgeClass}`}>
                      HHI {formatInt(dep.hhiCreditos)}
                    </span>
                  </div>
                  <div className="text-base font-extrabold text-[var(--cla-text-heading)] mt-1">
                    {formatPEN(dep.creditos, { compact: true })}
                  </div>
                  <div className="flex items-center justify-between text-[11px] mt-1">
                    <span
                      className={`font-semibold ${
                        (dep.creditosYtd ?? 0) >= 0 ? 'text-[var(--cla-green)]' : 'text-[var(--cla-magenta)]'
                      }`}
                    >
                      {ytdTag}: {formatPercent(dep.creditosYtd, 1, true)}
                    </span>
                    <span className="text-[var(--cla-text-muted)]">
                      {formatInt(dep.oficinas)} ofic.
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--cla-text-secondary)] mt-1.5 pt-1.5 border-t border-[var(--cla-border)]">
                    Pares del segmento:{' '}
                    <strong>
                      {dep.segmentPeerOficinas > 0
                        ? `${formatInt(dep.segmentPeerOficinas)} ofic. (${formatPEN(dep.segmentPeerCreditos, { compact: true })})`
                        : 'Sin pares'}
                    </strong>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Drill-Down Section: Departamento -> Provincia -> Distrito */}
      <div className="cla-card p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--cla-border)] pb-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cla-text-muted)]">
              <span>Perú</span>
              <ChevronRight className="w-3.5 h-3.5" />
              <button
                type="button"
                onClick={() => setSelectedProvincia('ALL')}
                className="text-[var(--cla-blue)] hover:underline cursor-pointer"
              >
                {selectedDepto}
              </button>
              {selectedProvincia !== 'ALL' && (
                <>
                  <ChevronRight className="w-3.5 h-3.5" />
                  <span className="text-[var(--cla-magenta)] font-bold">{selectedProvincia}</span>
                </>
              )}
            </div>
            <h3 className="text-sm font-bold text-[var(--cla-text-heading)] mt-0.5">
              Drill-down Provincial y Distrital — {selectedDepto} ({formatPeriodoLong(filters.periodoKey)})
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {loadingDrill && <Loader2 className="w-4 h-4 animate-spin text-[var(--cla-cyan)]" />}
            {selectedProvincia !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedProvincia('ALL')}
                className="px-2.5 py-1 text-xs font-semibold rounded border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] hover:border-[var(--cla-magenta)] cursor-pointer"
              >
                Ver todas las provincias
              </button>
            )}
          </div>
        </div>

        {/* Province Bar Chart */}
        {provinciasChart.length > 0 && (
          <div>
            <p className="text-xs text-[var(--cla-text-muted)] mb-2">
              Top Provincias de {selectedDepto} (clic en una provincia para filtrar sus distritos en la tabla inferior)
            </p>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  key={`geo-prov-${themeKey}`}
                  data={provinciasChart}
                  margin={{ top: 6, right: 12, left: 4, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="provincia"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    angle={provinciasChart.length > 6 ? -18 : 0}
                    textAnchor={provinciasChart.length > 6 ? 'end' : 'middle'}
                    height={provinciasChart.length > 6 ? 48 : 28}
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
                          const row = items[0]?.payload as { oficinas?: number; focusCreditos?: number } | undefined;
                          if (!row) return [];
                          return [
                            { label: 'Oficinas', value: formatInt(row.oficinas) },
                            {
                              label: filters.entidadFoco,
                              value:
                                row.focusCreditos && row.focusCreditos > 0
                                  ? formatPEN(row.focusCreditos, { compact: true })
                                  : 'Sin presencia',
                              accent: '#FDA4AF',
                            },
                          ];
                        }}
                      />
                    )}
                  />
                  <Bar
                    dataKey="creditos"
                    name="Créditos Provincia"
                    radius={[4, 4, 0, 0]}
                    cursor="pointer"
                    isAnimationActive={false}
                    onClick={(barData) => {
                      if (barData?.provincia) {
                        const prov = String(barData.provincia);
                        setSelectedProvincia((curr) => (curr === prov ? 'ALL' : prov));
                      }
                    }}
                  >
                    {provinciasChart.map((p) => (
                      <Cell
                        key={p.provincia}
                        fill={p.provincia === selectedProvincia ? '#FA1C71' : palette[1]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* District Table */}
        <ExecutiveTable
          title={`Distritos de ${selectedDepto}${selectedProvincia !== 'ALL' ? ` · ${selectedProvincia}` : ''}`}
          subtitle="Detalle de colocaciones, depósitos, oficinas y presencia de la entidad foco por distrito"
          rows={distritosRows}
          columns={distColumns}
          rowKey={(r) => `${r.provincia}-${r.distrito}`}
          searchKeys={(r) => `${r.provincia} ${r.distrito}`}
          defaultSortKey="creditos"
          defaultSortDir="desc"
          highlightRow={(r) => r.focusCreditos > 0}
          csvFilename={`distritos_${selectedDepto.replace(/\s+/g, '_')}_${filters.periodoKey}.csv`}
          maxHeightClass="max-h-[360px]"
        />
      </div>

      {/* Full National Department Table */}
      <ExecutiveTable
        title={`Resumen Nacional por Departamento (${formatPeriodoLong(filters.periodoKey)})`}
        subtitle="Haz clic en cualquier departamento para abrir su drill-down provincial y distrital arriba · Incluye HHI y Saldo / Oficina"
        rows={allDeptRows}
        columns={deptColumns}
        rowKey={(r) => r.departamento}
        searchKeys={(r) => r.departamento}
        defaultSortKey="creditos"
        defaultSortDir="desc"
        highlightRow={(r) => r.departamento === selectedDepto}
        onRowClick={(r) => {
          setSelectedDepto(r.departamento);
          setSelectedProvincia('ALL');
        }}
        csvFilename={`departamentos_sbs_${filters.periodoKey}.csv`}
      />
    </div>
  );
}
