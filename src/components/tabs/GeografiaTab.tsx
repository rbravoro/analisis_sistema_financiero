'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { Building2, ChevronRight, Compass, Layers, Loader2, MapPin, X } from 'lucide-react';
import {
  computeDepartmentSummary,
  departmentRowToGeoUnit,
  getComparisonPeriodKeys,
  getCreditosByMoneda,
  getDepositosByMoneda,
} from '@/lib/analytics';
import {
  DashboardFilters,
  GeoLevelSummaryResult,
  GeoNivelApiPayload,
  GeoUnitAggRow,
  MarketLevel,
  SbsEntidadDeptoRow,
  SbsGeoDetalleRow,
} from '@/types/sbs';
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

interface PlazaEntityRow {
  empresa: string;
  tipo_institucion: string;
  creditos: number;
  creditosYtd: number | null;
  creditosYoy: number | null;
  sharePlaza: number;
  depositos: number;
  oficinas: number;
  creditosPorOficina: number | null;
  isFocus: boolean;
}

const NIVEL_OPTIONS: { id: MarketLevel; label: string }[] = [
  { id: 'departamento', label: 'Departamental' },
  { id: 'provincia', label: 'Provincial' },
  { id: 'distrito', label: 'Distrital' },
];

export function GeografiaTab({
  filters,
  isDark,
  requestedDepartamento,
  onConsumedRequestedDepto,
}: GeografiaTabProps) {
  const [nivel, setNivel] = useState<MarketLevel>('departamento');
  const [mapMetric, setMapMetric] = useState<MapMetric>('creditos');
  const [excludeLimaTop, setExcludeLimaTop] = useState(true);
  const [provDrillMode, setProvDrillMode] = useState<'distritos' | 'entidades'>('distritos');

  // Regional zoom scope for Provincial & Distrital views
  const [focusDepto, setFocusDepto] = useState<string>(
    requestedDepartamento || (filters.departamento !== 'ALL' ? filters.departamento : 'ALL')
  );
  const [focusProvincia, setFocusProvincia] = useState<string>('ALL');

  // Currently selected hierarchy for spotlight + drill-down
  const [selectedDepto, setSelectedDepto] = useState<string>(
    requestedDepartamento || (filters.departamento !== 'ALL' ? filters.departamento : 'Puno')
  );
  const [selectedProvincia, setSelectedProvincia] = useState<string>('ALL');
  const [selectedDistrito, setSelectedDistrito] = useState<string | null>(null);

  // Departamental summary (fast endpoint, client-filtered by tipo/moneda/foco)
  const [summary, setSummary] = useState<GeoSummaryPayload | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // Provincial & Distrital server-aggregated summary cache
  const [nivelCache, setNivelCache] = useState<Record<string, GeoNivelApiPayload>>({});
  const [loadingNivel, setLoadingNivel] = useState(false);
  const [nivelError, setNivelError] = useState<string | null>(null);

  // Per-department detail rows (for drill-down & entity competition breakdown)
  const [drilldown, setDrilldown] = useState<GeoDrilldownPayload | null>(null);
  const [loadingDrill, setLoadingDrill] = useState(false);

  const themeKey = isDark ? 'dark' : 'light';
  const nivelCacheKey = `${filters.periodoKey}|${filters.tipoInstitucion}|${filters.entidadFoco}|${filters.moneda}`;
  const activeNivelPayload = nivelCache[nivelCacheKey] ?? null;

  // Consume cross-tab jump target from Análisis por Empresa
  useEffect(() => {
    if (requestedDepartamento) {
      setSelectedDepto(requestedDepartamento);
      setSelectedProvincia('ALL');
      setSelectedDistrito(null);
      setFocusDepto(requestedDepartamento);
      setFocusProvincia('ALL');
      onConsumedRequestedDepto?.();
    }
  }, [requestedDepartamento, onConsumedRequestedDepto]);

  // Sync with global department filter when changed
  useEffect(() => {
    if (filters.departamento !== 'ALL') {
      setSelectedDepto(filters.departamento);
      setSelectedProvincia('ALL');
      setSelectedDistrito(null);
      setFocusDepto(filters.departamento);
      setFocusProvincia('ALL');
    } else {
      setFocusDepto('ALL');
      setFocusProvincia('ALL');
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

  // Fetch Provincial & Distrital summary lazily when user selects Provincial or Distrital
  useEffect(() => {
    if (nivel === 'departamento') return;
    if (nivelCache[nivelCacheKey]) {
      setNivelError(null);
      return;
    }

    let cancelled = false;
    setLoadingNivel(true);
    setNivelError(null);

    const params = new URLSearchParams({
      periodoKey: String(filters.periodoKey),
      tipoInstitucion: filters.tipoInstitucion,
      entidadFoco: filters.entidadFoco,
      moneda: filters.moneda,
    });

    fetch(`/api/sbs/geo-nivel?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((payload: GeoNivelApiPayload) => {
        if (!cancelled) {
          setNivelCache((prev) => ({ ...prev, [nivelCacheKey]: payload }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setNivelError(
            err instanceof Error ? err.message : 'Error cargando resumen provincial y distrital'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingNivel(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    nivel,
    nivelCache,
    nivelCacheKey,
    filters.periodoKey,
    filters.tipoInstitucion,
    filters.entidadFoco,
    filters.moneda,
  ]);

  const ytdBaseKey = summary?.ytdBaseKey ?? getComparisonPeriodKeys(filters.periodoKey).ytdBaseKey;
  const ytdBaseLabel = formatPeriodoShort(ytdBaseKey);
  const ytdTag = `vs ${ytdBaseLabel}`;

  // Departamental summary converted to unified GeoLevelSummaryResult
  const deptLevelSummary: GeoLevelSummaryResult | null = useMemo(() => {
    if (!summary) return null;
    const raw = computeDepartmentSummary(summary.rows, {
      periodoKey: summary.periodoKey,
      prevYearKey: summary.prevYearKey,
      ytdBaseKey: summary.ytdBaseKey,
      tipoInstitucion: filters.tipoInstitucion,
      entidadFoco: filters.entidadFoco,
      moneda: filters.moneda,
    });
    const items = raw.peruDepartments.map(departmentRowToGeoUnit);
    return {
      items,
      extranjero: raw.extranjero ? departmentRowToGeoUnit(raw.extranjero) : null,
      totalCreditos: raw.totalCreditos,
      totalDepositos: raw.totalDepositos,
      totalOficinas: raw.totalOficinas,
      whiteSpace: raw.whiteSpaceDepartments.map(departmentRowToGeoUnit),
    };
  }, [summary, filters.tipoInstitucion, filters.entidadFoco, filters.moneda]);

  // Active level raw summary (national)
  const rawActiveLevelSummary: GeoLevelSummaryResult | null = useMemo(() => {
    if (nivel === 'departamento') return deptLevelSummary;
    if (!activeNivelPayload) return null;
    return nivel === 'provincia' ? activeNivelPayload.provincias : activeNivelPayload.distritos;
  }, [nivel, deptLevelSummary, activeNivelPayload]);

  // Available departments & provinces for zoom selectors
  const availableDeptos = useMemo(() => {
    const src = deptLevelSummary?.items ?? rawActiveLevelSummary?.items ?? [];
    return Array.from(new Set(src.map((d) => d.departamento)))
      .filter((d) => d.toLowerCase() !== 'extranjero')
      .sort((a, b) => a.localeCompare(b, 'es'));
  }, [deptLevelSummary, rawActiveLevelSummary]);

  const availableProvincias = useMemo(() => {
    if (focusDepto === 'ALL' || !activeNivelPayload) return [];
    return Array.from(
      new Set(
        activeNivelPayload.provincias.items
          .filter((p) => p.departamento === focusDepto && p.provincia)
          .map((p) => p.provincia as string)
      )
    ).sort((a, b) => a.localeCompare(b, 'es'));
  }, [focusDepto, activeNivelPayload]);

  // Scoped items for active level (filtered by focusDepto / focusProvincia in Provincial/Distrital modes)
  const scopedItems = useMemo(() => {
    if (!rawActiveLevelSummary) return [] as GeoUnitAggRow[];
    if (nivel === 'departamento') return rawActiveLevelSummary.items;
    return rawActiveLevelSummary.items.filter((item) => {
      if (focusDepto !== 'ALL' && item.departamento !== focusDepto) return false;
      if (nivel === 'distrito' && focusProvincia !== 'ALL' && item.provincia !== focusProvincia) {
        return false;
      }
      return true;
    });
  }, [rawActiveLevelSummary, nivel, focusDepto, focusProvincia]);

  const scopedWhiteSpace = useMemo(
    () => scopedItems.filter((item) => item.isWhiteSpace),
    [scopedItems]
  );

  const allTableRows = useMemo(() => {
    if (!rawActiveLevelSummary) return [] as GeoUnitAggRow[];
    if (nivel === 'departamento' || focusDepto === 'ALL') {
      return rawActiveLevelSummary.extranjero
        ? [...scopedItems, rawActiveLevelSummary.extranjero]
        : scopedItems;
    }
    return scopedItems;
  }, [rawActiveLevelSummary, nivel, focusDepto, scopedItems]);

  // Resolve the active selected unit for the current Geographic Level
  const selectedUnit: GeoUnitAggRow | null = useMemo(() => {
    if (!rawActiveLevelSummary) return null;
    const pool = allTableRows;
    if (pool.length === 0) return null;

    if (nivel === 'departamento') {
      return pool.find((d) => d.departamento === selectedDepto) ?? pool[0];
    }

    if (nivel === 'provincia') {
      if (selectedDepto.toLowerCase() === 'extranjero' && rawActiveLevelSummary.extranjero) {
        return rawActiveLevelSummary.extranjero;
      }
      if (selectedProvincia !== 'ALL') {
        const exact = pool.find(
          (p) => p.departamento === selectedDepto && p.provincia === selectedProvincia
        );
        if (exact) return exact;
      }
      const inDepto = pool.find((p) => p.departamento === selectedDepto);
      return inDepto ?? pool[0];
    }

    // nivel === 'distrito'
    if (selectedDepto.toLowerCase() === 'extranjero' && rawActiveLevelSummary.extranjero) {
      return rawActiveLevelSummary.extranjero;
    }
    if (selectedDistrito) {
      const exact = pool.find(
        (d) =>
          d.departamento === selectedDepto &&
          (selectedProvincia === 'ALL' || d.provincia === selectedProvincia) &&
          d.distrito === selectedDistrito
      );
      if (exact) return exact;
    }
    if (selectedProvincia !== 'ALL') {
      const inProv = pool.find(
        (d) => d.departamento === selectedDepto && d.provincia === selectedProvincia
      );
      if (inProv) return inProv;
    }
    const inDepto = pool.find((d) => d.departamento === selectedDepto);
    return inDepto ?? pool[0];
  }, [rawActiveLevelSummary, allTableRows, nivel, selectedDepto, selectedProvincia, selectedDistrito]);

  // Active department for fetching drill-down rows
  const drilldownDepto = selectedUnit?.departamento ?? selectedDepto;

  // Fetch Provincia/Distrito drill-down when drilldownDepto or periodo or tipoInstitucion changes
  useEffect(() => {
    if (!drilldownDepto) return;
    let cancelled = false;
    setLoadingDrill(true);
    const params = new URLSearchParams({
      periodoKey: String(filters.periodoKey),
      departamento: drilldownDepto,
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
  }, [filters.periodoKey, drilldownDepto, filters.tipoInstitucion]);

  const handleSelectUnit = useCallback((unit: GeoUnitAggRow) => {
    setSelectedDepto(unit.departamento);
    if (unit.nivel === 'departamento') {
      setSelectedProvincia('ALL');
      setSelectedDistrito(null);
    } else if (unit.nivel === 'provincia') {
      setSelectedProvincia(unit.provincia ?? 'ALL');
      setSelectedDistrito(null);
    } else {
      setSelectedProvincia(unit.provincia ?? 'ALL');
      setSelectedDistrito(unit.distrito ?? null);
    }
  }, []);

  const handleChangeFocusDepto = useCallback((dep: string) => {
    setFocusDepto(dep);
    setFocusProvincia('ALL');
    if (dep !== 'ALL') {
      setSelectedDepto(dep);
      setSelectedProvincia('ALL');
      setSelectedDistrito(null);
    }
  }, []);

  const handleChangeFocusProvincia = useCallback((prov: string) => {
    setFocusProvincia(prov);
    if (prov !== 'ALL') {
      setSelectedProvincia(prov);
      setSelectedDistrito(null);
    }
  }, []);

  // Aggregate Provincia, Distrito, and Entity rows from drilldown payload
  const { provinciasChart, distritosRows, plazaEntities } = useMemo(() => {
    if (!drilldown) {
      return {
        provinciasChart: [] as { provincia: string; creditos: number; focusCreditos: number; oficinas: number }[],
        distritosRows: [] as DistrictComputedRow[],
        plazaEntities: [] as PlazaEntityRow[],
      };
    }

    const activeProvFilter =
      nivel === 'departamento'
        ? selectedProvincia
        : selectedUnit?.provincia ?? selectedProvincia;
    const activeDistFilter = nivel === 'distrito' ? selectedUnit?.distrito ?? selectedDistrito : null;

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

    // Entity competition accumulator (for selected province or district)
    const entCurMap = new Map<
      string,
      { empresa: string; tipo_institucion: string; creditos: number; depositos: number; oficinas: number }
    >();
    const entPyMap = new Map<string, number>();
    const entYtdMap = new Map<string, number>();

    const matchesPlazaForEntities = (r: SbsGeoDetalleRow) => {
      if (nivel === 'distrito' && activeDistFilter) {
        return (
          (!activeProvFilter || activeProvFilter === 'ALL' || r.provincia === activeProvFilter) &&
          r.distrito === activeDistFilter
        );
      }
      if (nivel === 'provincia' && activeProvFilter && activeProvFilter !== 'ALL') {
        return r.provincia === activeProvFilter;
      }
      return false;
    };

    for (const r of py) {
      const cred = getCreditosByMoneda(r, filters.moneda);
      const key = `${r.provincia}|||${r.distrito}`;
      distPyMap.set(key, (distPyMap.get(key) ?? 0) + cred);
      if (matchesPlazaForEntities(r)) {
        entPyMap.set(r.empresa, (entPyMap.get(r.empresa) ?? 0) + cred);
      }
    }

    for (const r of ytd) {
      const cred = getCreditosByMoneda(r, filters.moneda);
      const key = `${r.provincia}|||${r.distrito}`;
      distYtdMap.set(key, (distYtdMap.get(key) ?? 0) + cred);
      if (matchesPlazaForEntities(r)) {
        entYtdMap.set(r.empresa, (entYtdMap.get(r.empresa) ?? 0) + cred);
      }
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

      if (matchesPlazaForEntities(r)) {
        const e = entCurMap.get(r.empresa) ?? {
          empresa: r.empresa,
          tipo_institucion: r.tipo_institucion,
          creditos: 0,
          depositos: 0,
          oficinas: 0,
        };
        e.creditos += cred;
        e.depositos += dep;
        e.oficinas += r.num_oficinas;
        entCurMap.set(r.empresa, e);
      }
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
      .filter((r) => !activeProvFilter || activeProvFilter === 'ALL' || r.provincia === activeProvFilter)
      .sort((a, b) => b.creditos - a.creditos);

    const totalPlazaCred = Array.from(entCurMap.values()).reduce((s, e) => s + e.creditos, 0);
    const plazaEntities: PlazaEntityRow[] = Array.from(entCurMap.values())
      .map((e) => ({
        empresa: e.empresa,
        tipo_institucion: e.tipo_institucion,
        creditos: e.creditos,
        creditosYtd: calcGrowthPct(e.creditos, entYtdMap.get(e.empresa) ?? null),
        creditosYoy: calcGrowthPct(e.creditos, entPyMap.get(e.empresa) ?? null),
        sharePlaza: totalPlazaCred > 0 ? (e.creditos / totalPlazaCred) * 100 : 0,
        depositos: e.depositos,
        oficinas: e.oficinas,
        creditosPorOficina: e.oficinas > 0 ? e.creditos / e.oficinas : null,
        isFocus: e.empresa === filters.entidadFoco,
      }))
      .sort((a, b) => b.creditos - a.creditos);

    return { provinciasChart, distritosRows, plazaEntities };
  }, [drilldown, filters.moneda, filters.entidadFoco, nivel, selectedProvincia, selectedDistrito, selectedUnit]);

  const palette = isDark ? CLA_CHART_COLORS.dark : CLA_CHART_COLORS.light;
  const gridColor = isDark ? 'rgba(148,163,184,0.16)' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';

  // Top 10 horizontal bar chart items (adapts to nivel + optional Lima exclusion at national scope)
  const isNationalScope = nivel === 'departamento' || focusDepto === 'ALL';
  const topChartRows = useMemo(() => {
    let base = scopedItems;
    if (isNationalScope && excludeLimaTop) {
      base = base.filter((item) => item.departamento.toLowerCase() !== 'lima');
    }
    return base.slice(0, 10).map((item) => ({
      ...item,
      chartLabel:
        nivel === 'departamento'
          ? item.label
          : item.label.length > 16
            ? `${item.label.slice(0, 15)}…`
            : item.label,
    }));
  }, [scopedItems, isNationalScope, excludeLimaTop, nivel]);

  const nivelLabels = useMemo(() => {
    if (nivel === 'departamento') {
      return {
        singular: 'Departamento',
        plural: 'departamentos',
        pluralCap: 'Departamentos',
        selectedTitle: 'Departamento Seleccionado para Drill-down',
        csvPrefix: 'departamentos_sbs',
      };
    }
    if (nivel === 'provincia') {
      return {
        singular: 'Provincia',
        plural: 'provincias',
        pluralCap: 'Provincias',
        selectedTitle: 'Provincia Seleccionada',
        csvPrefix: 'provincias_sbs',
      };
    }
    return {
      singular: 'Distrito',
      plural: 'distritos',
      pluralCap: 'Distritos',
      selectedTitle: 'Distrito Seleccionado',
      csvPrefix: 'distritos_sbs',
    };
  }, [nivel]);

  const summaryColumns: TableColumn<GeoUnitAggRow>[] = useMemo(
    () => [
      {
        key: 'label',
        label: nivelLabels.singular,
        sortValue: (r) => r.label,
        render: (r) => (
          <div className="min-w-[140px]">
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[var(--cla-blue)] shrink-0" />
              <span className="font-semibold text-[var(--cla-text-heading)]">{r.label}</span>
            </div>
            {r.sublabel && (
              <div className="text-[11px] text-[var(--cla-text-muted)] pl-5">{r.sublabel}</div>
            )}
          </div>
        ),
        csvValue: (r) => (r.sublabel ? `${r.label} (${r.sublabel})` : r.label),
        footerRender: (rows) => `Total (${rows.length} ${nivelLabels.plural})`,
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
            <span
              title={`${meta.label} · CR3: ${formatPercent(r.cr3Creditos, 1)}`}
              className={`cla-badge ${meta.badgeClass}`}
            >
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
        sortValue: (r) => r.focusShare,
        render: (r) => (r.focusCreditos > 0 ? formatPercent(r.focusShare, 2) : '—'),
        csvValue: (r) => Number(r.focusShare.toFixed(2)),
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
    ],
    [nivelLabels, ytdTag, filters.entidadFoco]
  );

  const distColumns: TableColumn<DistrictComputedRow>[] = useMemo(
    () => [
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
    ],
    [ytdTag, filters.entidadFoco]
  );

  const entityColumns: TableColumn<PlazaEntityRow>[] = useMemo(
    () => [
      {
        key: 'empresa',
        label: 'Entidad Financiera',
        sortValue: (r) => r.empresa,
        render: (r) => (
          <div className="flex items-center gap-1.5 min-w-[160px]">
            <Building2
              className={`w-3.5 h-3.5 shrink-0 ${
                r.isFocus ? 'text-[var(--cla-magenta)]' : 'text-[var(--cla-blue)]'
              }`}
            />
            <span className={r.isFocus ? 'font-extrabold text-[var(--cla-magenta)]' : 'font-semibold'}>
              {r.empresa}
            </span>
          </div>
        ),
        csvValue: (r) => r.empresa,
        footerRender: (rows) => `Total (${rows.length} entidades)`,
      },
      {
        key: 'tipo',
        label: 'Tipo',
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
        key: 'share',
        label: 'Share Plaza',
        align: 'right',
        sortValue: (r) => r.sharePlaza,
        render: (r) => <span className="font-semibold">{formatPercent(r.sharePlaza, 2)}</span>,
        csvValue: (r) => Number(r.sharePlaza.toFixed(2)),
        footerRender: () => '100.0%',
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
        key: 'saldoOfic',
        label: 'Saldo / Ofic.',
        align: 'right',
        optional: true,
        sortValue: (r) => r.creditosPorOficina,
        render: (r) => formatPEN(r.creditosPorOficina, { compact: true }),
        csvValue: (r) => (r.creditosPorOficina !== null ? Math.round(r.creditosPorOficina * 1000) : ''),
      },
    ],
    [ytdTag]
  );

  if (loadingSummary && !deptLevelSummary) {
    return (
      <div className="cla-card p-12 flex flex-col items-center justify-center gap-3 text-[var(--cla-text-muted)]">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--cla-cyan)]" />
        <span className="text-xs font-medium">Cargando distribución geográfica SBS desde Supabase...</span>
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

  const isLoadingActiveLevel = nivel !== 'departamento' && loadingNivel && !activeNivelPayload;

  return (
    <div className="space-y-5">
      {/* Geographic Level Selector & Scope Control Bar */}
      <div className="cla-card p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[var(--cla-magenta)] shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--cla-text-heading)]">
              Nivel Geográfico:
            </span>
          </div>

          <div
            className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden"
            role="group"
            aria-label="Seleccionar nivel geográfico"
          >
            {NIVEL_OPTIONS.map((opt) => {
              const active = nivel === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setNivel(opt.id)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[var(--cla-navy-btn)] text-white'
                      : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)] hover:text-[var(--cla-text-heading)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {(loadingNivel || loadingSummary) && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--cla-cyan)] font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Actualizando nivel...</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {nivel !== 'departamento' && focusDepto !== 'ALL' && (
            <span className="cla-badge cla-badge-info">
              <span>
                Enfoque: {focusDepto}
                {nivel === 'distrito' && focusProvincia !== 'ALL' ? ` · ${focusProvincia}` : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  setFocusDepto('ALL');
                  setFocusProvincia('ALL');
                }}
                title="Volver a todo el Perú"
                className="hover:text-[var(--cla-magenta)] cursor-pointer ml-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          <span className="cla-badge bg-[var(--cla-bg)] border border-[var(--cla-border)] text-[var(--cla-text-secondary)] cla-tabular">
            {formatInt(scopedItems.length)} {nivelLabels.plural} con presencia SBS
          </span>

          <span className="text-[11px] text-[var(--cla-text-muted)] cla-tabular hidden sm:inline">
            Corte: <strong className="text-[var(--cla-text)]">{formatPeriodoLong(filters.periodoKey)}</strong>
          </span>
        </div>
      </div>

      {nivelError && nivel !== 'departamento' && (
        <div className="cla-card p-4 border-l-4 border-[var(--cla-magenta)] text-xs text-[var(--cla-danger-text)]">
          Error cargando datos a nivel {nivel}: {nivelError}
        </div>
      )}

      {isLoadingActiveLevel ? (
        <div className="cla-card p-12 flex flex-col items-center justify-center gap-3 text-[var(--cla-text-muted)]">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--cla-cyan)]" />
          <span className="text-xs font-medium">
            Agregando cobertura nacional a nivel {nivel === 'provincia' ? 'Provincial' : 'Distrital'} desde SBS...
          </span>
        </div>
      ) : (
        <>
          {/* Row 1: Peru Choropleth Map + Right Regional Insights */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6">
              {rawActiveLevelSummary && (
                <PeruChoroplethMap
                  nivel={nivel}
                  items={scopedItems}
                  extranjero={rawActiveLevelSummary.extranjero}
                  selectedKey={selectedUnit?.key ?? null}
                  onSelectItem={handleSelectUnit}
                  focusDepto={focusDepto}
                  focusProvincia={focusProvincia}
                  availableDeptos={availableDeptos}
                  availableProvincias={availableProvincias}
                  onChangeFocusDepto={handleChangeFocusDepto}
                  onChangeFocusProvincia={handleChangeFocusProvincia}
                  metric={mapMetric}
                  onChangeMetric={setMapMetric}
                  entidadFoco={filters.entidadFoco}
                  ytdBaseLabel={ytdBaseLabel}
                  isDark={isDark}
                />
              )}
            </div>

            <div className="lg:col-span-6 flex flex-col gap-4">
              {/* Selected Geographic Unit Spotlight Card */}
              {selectedUnit && (
                <div className="cla-kpi-card cla-kpi-card-cyan p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--cla-blue)]">
                        {nivelLabels.selectedTitle}
                      </span>
                      <h3 className="text-lg font-extrabold text-[var(--cla-text-heading)] leading-tight">
                        {selectedUnit.label}
                      </h3>
                      {selectedUnit.sublabel && (
                        <p className="text-xs text-[var(--cla-text-muted)]">{selectedUnit.sublabel}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="cla-badge cla-badge-info">
                        {formatPercent(selectedUnit.shareNacionalCreditos, 2)} nac.
                      </span>
                      <span
                        className={`cla-badge ${getHhiClassification(selectedUnit.hhiCreditos).badgeClass}`}
                        title={`CR3: ${formatPercent(selectedUnit.cr3Creditos, 1)}`}
                      >
                        HHI {formatInt(selectedUnit.hhiCreditos)} ({getHhiClassification(selectedUnit.hhiCreditos).short})
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 cla-tabular">
                    <div className="p-2.5 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)]">
                      <div className="text-[11px] text-[var(--cla-text-muted)]">Créditos Plaza</div>
                      <div className="text-sm font-extrabold text-[var(--cla-text-heading)] mt-0.5">
                        {formatPEN(selectedUnit.creditos, { compact: true })}
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          (selectedUnit.creditosYtd ?? 0) >= 0
                            ? 'text-[var(--cla-green)]'
                            : 'text-[var(--cla-magenta)]'
                        }`}
                      >
                        {ytdTag}: {formatPercent(selectedUnit.creditosYtd, 1, true)}
                      </div>
                      <div className="text-[10px] text-[var(--cla-text-muted)]">
                        YoY: {formatPercent(selectedUnit.creditosYoy, 1, true)}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)]">
                      <div className="text-[11px] text-[var(--cla-text-muted)]">Depósitos Plaza</div>
                      <div className="text-sm font-extrabold text-[var(--cla-text-heading)] mt-0.5">
                        {formatPEN(selectedUnit.depositos, { compact: true })}
                      </div>
                      <div className="text-[11px] text-[var(--cla-text-muted)]">
                        {formatInt(selectedUnit.oficinas)} ofic. · {selectedUnit.numEntidades} ent.
                      </div>
                      <div className="text-[10px] text-[var(--cla-text-muted)]">
                        {formatPEN(selectedUnit.creditosPorOficina, { compact: true })}/of.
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
                        {selectedUnit.focusCreditos > 0
                          ? formatPEN(selectedUnit.focusCreditos, { compact: true })
                          : 'Sin presencia'}
                      </div>
                      <div className="text-[11px] text-[var(--cla-text-muted)]">
                        {selectedUnit.focusOficinas} oficinas foco
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)]">
                      <div className="text-[11px] text-[var(--cla-text-muted)]">Share Foco Plaza</div>
                      <div className="text-sm font-extrabold text-[var(--cla-magenta)] mt-0.5">
                        {selectedUnit.focusCreditos > 0
                          ? formatPercent(selectedUnit.focusShare, 2)
                          : '0.0%'}
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          (selectedUnit.focusCreditosYtd ?? 0) >= 0
                            ? 'text-[var(--cla-green)]'
                            : 'text-[var(--cla-magenta)]'
                        }`}
                      >
                        {ytdTag}: {formatPercent(selectedUnit.focusCreditosYtd, 1, true)}
                      </div>
                      <div className="text-[10px] text-[var(--cla-text-muted)]">
                        YoY: {formatPercent(selectedUnit.focusCreditosYoy, 1, true)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Top 10 Geographic Units Bar Chart */}
              <div className="cla-card p-4 flex-1 flex flex-col">
                <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                      Top 10 {nivelLabels.pluralCap} por Créditos
                      {isNationalScope && excludeLimaTop ? ' (excluyendo Lima)' : ''}
                      {!isNationalScope ? ` — ${focusDepto}` : ''}
                    </h3>
                    <p className="text-xs text-[var(--cla-text-muted)]">
                      Haz clic en una barra para seleccionar e inspeccionar su detalle
                    </p>
                  </div>
                  {isNationalScope && (
                    <button
                      type="button"
                      onClick={() => setExcludeLimaTop((v) => !v)}
                      className={`px-2 py-1 text-[11px] font-semibold rounded border cursor-pointer transition-colors whitespace-nowrap ${
                        excludeLimaTop
                          ? 'bg-[var(--cla-info-bg)] border-[var(--cla-cyan)] text-[var(--cla-info-text)]'
                          : 'bg-[var(--cla-bg)] border-[var(--cla-border)] text-[var(--cla-text-secondary)] hover:border-[var(--cla-blue)]'
                      }`}
                    >
                      {excludeLimaTop ? 'Sin Lima (ver con Lima)' : 'Con Lima (excluir Lima)'}
                    </button>
                  )}
                </div>
                <div className="h-[310px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      key={`geo-top-${nivel}-${themeKey}`}
                      data={topChartRows}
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
                        dataKey="chartLabel"
                        tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                        width={112}
                      />
                      <Tooltip
                        content={(props) => (
                          <ClaChartTooltip
                            active={props.active}
                            payload={props.payload as never}
                            label={(() => {
                              const row = (props.payload as { payload?: GeoUnitAggRow }[] | undefined)?.[0]?.payload;
                              if (!row) return String(props.label ?? '');
                              return row.sublabel ? `${row.label} (${row.sublabel})` : row.label;
                            })()}
                            isDark={isDark}
                            valueFormatter={(v) => formatPEN(v, { compact: true })}
                            extraRows={(items) => {
                              const row = items[0]?.payload as GeoUnitAggRow | undefined;
                              if (!row) return [];
                              return [
                                { label: `Crec. ${ytdTag}`, value: formatPercent(row.creditosYtd, 1, true) },
                                { label: 'HHI Plaza', value: formatInt(row.hhiCreditos) },
                                {
                                  label: filters.entidadFoco,
                                  value:
                                    row.focusCreditos > 0
                                      ? `${formatPEN(row.focusCreditos, { compact: true })} (${formatPercent(row.focusShare, 1)})`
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
                        name="Créditos Directos"
                        radius={[0, 4, 4, 0]}
                        cursor="pointer"
                        isAnimationActive={false}
                        onClick={(barData) => {
                          const unit = (barData?.payload ?? barData) as GeoUnitAggRow | undefined;
                          if (unit?.key) handleSelectUnit(unit);
                        }}
                      >
                        {topChartRows.map((entry) => (
                          <Cell
                            key={entry.key}
                            fill={entry.key === selectedUnit?.key ? '#FA1C71' : palette[0]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          {/* White-Space Opportunities Radar (Adapts to Departamental / Provincial / Distrital) */}
          {scopedWhiteSpace.length > 0 && (
            <div className="cla-card p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[var(--cla-border)]">
                <div className="flex items-start gap-2">
                  <Compass className="w-4 h-4 text-[var(--cla-magenta)] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
                      Radar de Oportunidades Territoriales (&ldquo;White-Space&rdquo;) — {nivelLabels.pluralCap} sin Oficinas de {filters.entidadFoco}
                    </h3>
                    <p className="text-xs text-[var(--cla-text-muted)]">
                      Top {nivelLabels.plural} ordenados por tamaño de mercado donde {filters.entidadFoco} aún no opera agencias · Haz clic para inspeccionar
                    </p>
                  </div>
                </div>
                <span className="cla-badge cla-badge-info self-start shrink-0">
                  {formatInt(scopedWhiteSpace.length)} {nivelLabels.plural} sin presencia
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 cla-tabular">
                {scopedWhiteSpace.slice(0, 8).map((unit) => {
                  const hhiMeta = getHhiClassification(unit.hhiCreditos);
                  const isSelected = unit.key === selectedUnit?.key;
                  return (
                    <button
                      key={unit.key}
                      type="button"
                      onClick={() => handleSelectUnit(unit)}
                      className={`text-left p-3 rounded-lg border transition-all cursor-pointer hover:shadow-sm ${
                        isSelected
                          ? 'border-[var(--cla-magenta)] bg-[var(--cla-info-bg)]'
                          : 'border-[var(--cla-border)] bg-[var(--cla-bg)] hover:border-[var(--cla-cyan)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[var(--cla-text-heading)] truncate">
                            {unit.label}
                          </div>
                          {unit.sublabel && (
                            <div className="text-[10px] text-[var(--cla-text-muted)] truncate">
                              {unit.sublabel}
                            </div>
                          )}
                        </div>
                        <span className={`cla-badge text-[10px] shrink-0 ${hhiMeta.badgeClass}`}>
                          HHI {formatInt(unit.hhiCreditos)}
                        </span>
                      </div>
                      <div className="text-base font-extrabold text-[var(--cla-text-heading)] mt-1">
                        {formatPEN(unit.creditos, { compact: true })}
                      </div>
                      <div className="flex items-center justify-between text-[11px] mt-1">
                        <span
                          className={`font-semibold ${
                            (unit.creditosYtd ?? 0) >= 0 ? 'text-[var(--cla-green)]' : 'text-[var(--cla-magenta)]'
                          }`}
                        >
                          {ytdTag}: {formatPercent(unit.creditosYtd, 1, true)}
                        </span>
                        <span className="text-[var(--cla-text-muted)]">
                          {formatInt(unit.oficinas)} ofic.
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--cla-text-secondary)] mt-1.5 pt-1.5 border-t border-[var(--cla-border)]">
                        Pares del segmento:{' '}
                        <strong>
                          {unit.segmentPeerOficinas > 0
                            ? `${formatInt(unit.segmentPeerOficinas)} ofic. (${formatPEN(unit.segmentPeerCreditos, { compact: true })})`
                            : 'Sin pares'}
                        </strong>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Contextual Drill-Down Section (Adapts cleanly by Geographic Level) */}
          <div className="cla-card p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--cla-border)] pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[var(--cla-text-muted)]">
                  <span>Perú</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                  <button
                    type="button"
                    onClick={() => {
                      if (nivel === 'departamento') setSelectedProvincia('ALL');
                      else {
                        setNivel('departamento');
                        setSelectedProvincia('ALL');
                        setSelectedDistrito(null);
                      }
                    }}
                    className="text-[var(--cla-blue)] hover:underline cursor-pointer"
                  >
                    {drilldownDepto}
                  </button>
                  {((nivel === 'departamento' && selectedProvincia !== 'ALL') ||
                    (nivel !== 'departamento' && selectedUnit?.provincia)) && (
                    <>
                      <ChevronRight className="w-3.5 h-3.5" />
                      <span
                        className={
                          nivel === 'distrito'
                            ? 'text-[var(--cla-text-secondary)]'
                            : 'text-[var(--cla-magenta)] font-bold'
                        }
                      >
                        {nivel === 'departamento' ? selectedProvincia : selectedUnit?.provincia}
                      </span>
                    </>
                  )}
                  {nivel === 'distrito' && selectedUnit?.distrito && (
                    <>
                      <ChevronRight className="w-3.5 h-3.5" />
                      <span className="text-[var(--cla-magenta)] font-bold">{selectedUnit.distrito}</span>
                    </>
                  )}
                </div>

                <h3 className="text-sm font-bold text-[var(--cla-text-heading)] mt-0.5">
                  {nivel === 'departamento'
                    ? `Drill-down Provincial y Distrital — ${drilldownDepto} (${formatPeriodoLong(filters.periodoKey)})`
                    : nivel === 'provincia'
                      ? `Detalle de Provincia: ${selectedUnit?.label ?? ''} (${drilldownDepto}) — ${formatPeriodoLong(filters.periodoKey)}`
                      : `Entidades Financieras en Distrito: ${selectedUnit?.label ?? ''} (${selectedUnit?.sublabel ?? drilldownDepto}) — ${formatPeriodoLong(filters.periodoKey)}`}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {loadingDrill && <Loader2 className="w-4 h-4 animate-spin text-[var(--cla-cyan)]" />}

                {nivel === 'departamento' && selectedProvincia !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedProvincia('ALL')}
                    className="px-2.5 py-1 text-xs font-semibold rounded border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] hover:border-[var(--cla-magenta)] cursor-pointer"
                  >
                    Ver todas las provincias
                  </button>
                )}

                {nivel === 'provincia' && (
                  <div className="inline-flex rounded-md border border-[var(--cla-border)] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setProvDrillMode('distritos')}
                      className={`px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        provDrillMode === 'distritos'
                          ? 'bg-[var(--cla-navy-btn)] text-white'
                          : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                      }`}
                    >
                      Distritos ({distritosRows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setProvDrillMode('entidades')}
                      className={`px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        provDrillMode === 'entidades'
                          ? 'bg-[var(--cla-navy-btn)] text-white'
                          : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)]'
                      }`}
                    >
                      Entidades ({plazaEntities.length})
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Departamental Drill-down: Province Bar Chart + Districts Table */}
            {nivel === 'departamento' && (
              <>
                {provinciasChart.length > 0 && (
                  <div>
                    <p className="text-xs text-[var(--cla-text-muted)] mb-2">
                      Top Provincias de {drilldownDepto} (clic en una provincia para filtrar sus distritos en la tabla inferior)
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
                                  const row = items[0]?.payload as
                                    | { oficinas?: number; focusCreditos?: number }
                                    | undefined;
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

                <ExecutiveTable
                  title={`Distritos de ${drilldownDepto}${selectedProvincia !== 'ALL' ? ` · ${selectedProvincia}` : ''}`}
                  subtitle="Detalle de colocaciones, depósitos, oficinas y presencia de la entidad foco por distrito"
                  rows={distritosRows}
                  columns={distColumns}
                  rowKey={(r) => `${r.provincia}-${r.distrito}`}
                  searchKeys={(r) => `${r.provincia} ${r.distrito}`}
                  defaultSortKey="creditos"
                  defaultSortDir="desc"
                  highlightRow={(r) => r.focusCreditos > 0}
                  csvFilename={`distritos_${drilldownDepto.replace(/\s+/g, '_')}_${filters.periodoKey}.csv`}
                  maxHeightClass="max-h-[360px]"
                />
              </>
            )}

            {/* Provincial Drill-down: Districts in Province OR Competing Entities */}
            {nivel === 'provincia' && (
              <>
                {provDrillMode === 'distritos' ? (
                  <ExecutiveTable
                    title={`Distritos de ${selectedUnit?.label ?? ''} (${drilldownDepto})`}
                    subtitle="Desglose distrital de créditos, depósitos, oficinas y presencia de la entidad foco"
                    rows={distritosRows}
                    columns={distColumns}
                    rowKey={(r) => `${r.provincia}-${r.distrito}`}
                    searchKeys={(r) => `${r.provincia} ${r.distrito}`}
                    defaultSortKey="creditos"
                    defaultSortDir="desc"
                    highlightRow={(r) => r.focusCreditos > 0}
                    onRowClick={(r) => {
                      setSelectedDepto(drilldownDepto);
                      setSelectedProvincia(r.provincia);
                      setSelectedDistrito(r.distrito);
                      setNivel('distrito');
                    }}
                    csvFilename={`distritos_${(selectedUnit?.label ?? drilldownDepto).replace(/\s+/g, '_')}_${filters.periodoKey}.csv`}
                    maxHeightClass="max-h-[360px]"
                  />
                ) : (
                  <ExecutiveTable
                    title={`Entidades operando en la provincia de ${selectedUnit?.label ?? ''} (${drilldownDepto})`}
                    subtitle="Participación de mercado, saldos y oficinas por entidad financiera en esta provincia"
                    rows={plazaEntities}
                    columns={entityColumns}
                    rowKey={(r) => r.empresa}
                    searchKeys={(r) => `${r.empresa} ${r.tipo_institucion}`}
                    defaultSortKey="creditos"
                    defaultSortDir="desc"
                    highlightRow={(r) => r.isFocus}
                    csvFilename={`entidades_prov_${(selectedUnit?.label ?? drilldownDepto).replace(/\s+/g, '_')}_${filters.periodoKey}.csv`}
                    maxHeightClass="max-h-[360px]"
                  />
                )}
              </>
            )}

            {/* Distrital Drill-down: Competing Entities Bar Chart + Table */}
            {nivel === 'distrito' && (
              <>
                {plazaEntities.length > 0 && (
                  <div>
                    <p className="text-xs text-[var(--cla-text-muted)] mb-2">
                      Top Entidades por Créditos en {selectedUnit?.label ?? ''} (entidad foco resaltada en magenta)
                    </p>
                    <div className="h-[220px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          key={`geo-dist-ent-${themeKey}`}
                          data={plazaEntities.slice(0, 10)}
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
                            dataKey="empresa"
                            tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
                            axisLine={false}
                            tickLine={false}
                            width={140}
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
                                  const row = items[0]?.payload as PlazaEntityRow | undefined;
                                  if (!row) return [];
                                  return [
                                    { label: 'Share Distrito', value: formatPercent(row.sharePlaza, 2) },
                                    { label: 'Oficinas', value: formatInt(row.oficinas) },
                                  ];
                                }}
                              />
                            )}
                          />
                          <Bar dataKey="creditos" name="Créditos Directos" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                            {plazaEntities.slice(0, 10).map((e) => (
                              <Cell key={e.empresa} fill={e.isFocus ? '#FA1C71' : palette[1]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                <ExecutiveTable
                  title={`Entidades operando en ${selectedUnit?.label ?? ''} (${selectedUnit?.sublabel ?? drilldownDepto})`}
                  subtitle="Ranking competitivo de entidades financieras con oficinas registradas en el distrito seleccionado"
                  rows={plazaEntities}
                  columns={entityColumns}
                  rowKey={(r) => r.empresa}
                  searchKeys={(r) => `${r.empresa} ${r.tipo_institucion}`}
                  defaultSortKey="creditos"
                  defaultSortDir="desc"
                  highlightRow={(r) => r.isFocus}
                  csvFilename={`entidades_dist_${(selectedUnit?.label ?? drilldownDepto).replace(/\s+/g, '_')}_${filters.periodoKey}.csv`}
                  maxHeightClass="max-h-[360px]"
                />
              </>
            )}
          </div>

          {/* Full Summary Table (Adapts to Departamental / Provincial / Distrital) */}
          <ExecutiveTable
            key={`geo-summary-${nivel}`}
            title={`Resumen ${
              nivel === 'departamento' || focusDepto === 'ALL'
                ? 'Nacional'
                : focusDepto + (nivel === 'distrito' && focusProvincia !== 'ALL' ? ` · ${focusProvincia}` : '')
            } por ${nivelLabels.singular} (${formatPeriodoLong(filters.periodoKey)})`}
            subtitle={`Haz clic en cualquier ${nivelLabels.singular.toLowerCase()} para seleccionarlo en el mapa y abrir su detalle arriba · Incluye HHI y Saldo / Oficina`}
            rows={allTableRows}
            columns={summaryColumns}
            rowKey={(r) => r.key}
            searchKeys={(r) => `${r.label} ${r.sublabel ?? ''} ${r.departamento}`}
            defaultSortKey="creditos"
            defaultSortDir="desc"
            highlightRow={(r) => r.key === selectedUnit?.key}
            onRowClick={handleSelectUnit}
            csvFilename={`${nivelLabels.csvPrefix}_${filters.periodoKey}.csv`}
          />
        </>
      )}
    </div>
  );
}
