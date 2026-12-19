'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  Globe2,
  Landmark,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  TrendingUp,
} from 'lucide-react';
import {
  DashboardFilters,
  SbsCatalog,
  SbsEntidadDeptoRow,
  SbsEntidadPeriodoRow,
  TabId,
} from '@/types/sbs';
import { computeDashboardData } from '@/lib/analytics';
import { formatPeriodoLong, monedaLabel } from '@/lib/format';
import { FilterSidebar } from '@/components/FilterSidebar';
import { PanoramaTab } from '@/components/tabs/PanoramaTab';
import { AnalisisEmpresaTab } from '@/components/tabs/AnalisisEmpresaTab';
import { BenchmarkingTab } from '@/components/tabs/BenchmarkingTab';
import { FondeoTab } from '@/components/tabs/FondeoTab';
import { GeografiaTab } from '@/components/tabs/GeografiaTab';

interface DashboardClientProps {
  catalog: SbsCatalog;
  nacionalRows: SbsEntidadPeriodoRow[];
}

const DEFAULT_FOCUS_CANDIDATES = ['CRAC LOS ANDES', 'LOS ANDES'];

function resolveDefaultFocus(catalog: SbsCatalog): string {
  for (const cand of DEFAULT_FOCUS_CANDIDATES) {
    const exact = catalog.empresas.find((e) => e.empresa.toUpperCase() === cand);
    if (exact) return exact.empresa;
  }
  const partial = catalog.empresas.find((e) => e.empresa.toUpperCase().includes('LOS ANDES'));
  return partial?.empresa ?? catalog.empresas[0]?.empresa ?? 'CRAC LOS ANDES';
}

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'panorama', label: 'Panorama del Sistema', icon: BarChart3 },
  { id: 'empresa', label: 'Análisis por Empresa', icon: Building2 },
  { id: 'benchmarking', label: 'Benchmarking Competitivo', icon: TrendingUp },
  { id: 'fondeo', label: 'Fondeo y Dolarización', icon: Landmark },
  { id: 'geografia', label: 'Cobertura Geográfica', icon: Globe2 },
];

export function DashboardClient({ catalog, nacionalRows }: DashboardClientProps) {
  const defaultPeriodoKey = catalog.periodos[0]?.periodo_key ?? 202610;
  const defaultFocus = useMemo(() => resolveDefaultFocus(catalog), [catalog]);

  const initialFilters: DashboardFilters = useMemo(
    () => ({
      periodoKey: defaultPeriodoKey,
      rango: 'ALL',
      tipoInstitucion: 'ALL',
      entidadFoco: defaultFocus,
      pares: [],
      departamento: 'ALL',
      moneda: 'TOTAL',
    }),
    [defaultPeriodoKey, defaultFocus]
  );

  const [filters, setFilters] = useState<DashboardFilters>(initialFilters);
  const [activeTab, setActiveTab] = useState<TabId>('panorama');
  const [isDark, setIsDark] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Cached department-level rows when global Departamento filter != ALL
  const [deptRowsCache, setDeptRowsCache] = useState<Record<string, SbsEntidadDeptoRow[]>>({});
  const [loadingDept, setLoadingDept] = useState(false);

  // Sync html.dark class
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  // Fetch department series on demand when user selects a specific Departamento in global filters
  useEffect(() => {
    const dep = filters.departamento;
    if (dep === 'ALL' || deptRowsCache[dep]) return;

    let cancelled = false;
    setLoadingDept(true);
    fetch(`/api/sbs/departamento?departamento=${encodeURIComponent(dep)}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((payload: { departamento: string; rows: SbsEntidadDeptoRow[] }) => {
        if (!cancelled) {
          setDeptRowsCache((prev) => ({ ...prev, [dep]: payload.rows }));
        }
      })
      .catch((err) => {
        console.error('Error cargando departamento:', err);
      })
      .finally(() => {
        if (!cancelled) setLoadingDept(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filters.departamento, deptRowsCache]);

  const activeRows: SbsEntidadPeriodoRow[] = useMemo(() => {
    if (filters.departamento === 'ALL') return nacionalRows;
    return deptRowsCache[filters.departamento] ?? nacionalRows;
  }, [filters.departamento, deptRowsCache, nacionalRows]);

  const computed = useMemo(
    () => computeDashboardData(activeRows, filters),
    [activeRows, filters]
  );

  const handleFilterChange = (patch: Partial<DashboardFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleResetFilters = () => {
    setFilters(initialFilters);
  };

  const handleInspectCompany = (empresa: string) => {
    handleFilterChange({ entidadFoco: empresa, pares: [] });
    setActiveTab('empresa');
  };

  const activeFilterCount =
    (filters.periodoKey !== initialFilters.periodoKey ? 1 : 0) +
    (filters.rango !== initialFilters.rango ? 1 : 0) +
    (filters.tipoInstitucion !== 'ALL' ? 1 : 0) +
    (filters.entidadFoco !== defaultFocus ? 1 : 0) +
    (filters.pares.length > 0 ? 1 : 0) +
    (filters.departamento !== 'ALL' ? 1 : 0) +
    (filters.moneda !== 'TOTAL' ? 1 : 0);

  const hasNonDefaultFilters = activeFilterCount > 0;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--cla-bg)] text-[var(--cla-text)]">
      {/* Official CLA Corporate Header */}
      <header className="cla-header sticky top-0 z-30">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base lg:text-lg font-extrabold tracking-tight text-white truncate">
                Crecimiento del Sistema Financiero Peruano
              </h1>
              <p className="text-[11px] sm:text-xs text-sky-100/90 truncate">
                Inteligencia de Mercado y Benchmarking SBS
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 border border-white/25 text-xs font-semibold text-white cla-tabular">
              <span>Corte:</span>
              <span>{formatPeriodoLong(filters.periodoKey)}</span>
            </div>

            {hasNonDefaultFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                title="Reiniciar filtros"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/15 hover:bg-[#FA1C71] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reiniciar</span>
              </button>
            )}

            {/* Desktop filter visibility toggle (hides sidebar to 0px) */}
            <button
              type="button"
              onClick={() => setSidebarHidden((h) => !h)}
              title={sidebarHidden ? 'Mostrar barra de filtros' : 'Ocultar barra de filtros'}
              aria-expanded={!sidebarHidden}
              className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer border ${
                sidebarHidden
                  ? 'bg-[#00C8FF]/25 border-[#00C8FF] text-white hover:bg-[#00C8FF]/35'
                  : 'bg-white/15 border-white/20 text-white hover:bg-white/25'
              }`}
            >
              {sidebarHidden ? (
                <PanelLeftOpen className="w-3.5 h-3.5" />
              ) : (
                <PanelLeftClose className="w-3.5 h-3.5" />
              )}
              <span>{sidebarHidden ? 'Mostrar filtros' : 'Ocultar filtros'}</span>
              {activeFilterCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[#FA1C71] text-white text-[10px] font-bold cla-tabular">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* Mobile filter drawer toggle */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer border border-white/20"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filtros</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 rounded-full bg-[#FA1C71] text-white text-[10px] font-bold cla-tabular">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              title={isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors cursor-pointer border border-white/20"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
              <span className="hidden sm:inline">{isDark ? 'Claro' : 'Oscuro'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace: Hideable CLA Sidebar (0px when hidden) + 5 Executive Tabs */}
      <div
        className={`flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5 flex items-start ${
          sidebarHidden ? 'gap-0' : 'lg:gap-5'
        }`}
      >
        <FilterSidebar
          catalog={catalog}
          filters={filters}
          onChange={handleFilterChange}
          onReset={handleResetFilters}
          collapsed={sidebarHidden}
          onToggleCollapse={() => setSidebarHidden((h) => !h)}
          mobileOpen={mobileFiltersOpen}
          onCloseMobile={() => setMobileFiltersOpen(false)}
          focusSegment={computed.focusSegment}
          loadingDept={loadingDept}
        />

        <main className="flex-1 min-w-0 space-y-4">
          {/* Executive Tab Navigation + Quick Restore Filters + Active Context Badges */}
          <div className="cla-card p-2 flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {sidebarHidden && (
                <button
                  type="button"
                  onClick={() => setSidebarHidden(false)}
                  title="Mostrar barra de filtros"
                  className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border border-[var(--cla-cyan)] bg-[var(--cla-info-bg)] text-[var(--cla-info-text)] hover:brightness-95 transition-all cursor-pointer mr-0.5"
                >
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                  <span>Filtros</span>
                  {activeFilterCount > 0 && (
                    <span className="px-1.5 rounded-full bg-[#FA1C71] text-white text-[10px] font-bold cla-tabular">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              )}

              <nav className="flex flex-wrap gap-1" role="tablist" aria-label="Vistas del Dashboard">
                {TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[var(--cla-navy-btn)] text-white shadow-sm'
                          : 'text-[var(--cla-text-secondary)] hover:bg-[var(--cla-surface-hover)] hover:text-[var(--cla-magenta)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Active Context Badges */}
            <div className="flex flex-wrap items-center gap-1.5 px-1 text-[11px] border-t border-[var(--cla-border)] pt-1.5 2xl:border-t-0 2xl:pt-0">
              <span className="cla-badge cla-badge-info">
                Foco: {filters.entidadFoco}
              </span>
              <span className="cla-badge bg-[var(--cla-bg)] border border-[var(--cla-border)] text-[var(--cla-text-secondary)]">
                {filters.tipoInstitucion === 'ALL' ? 'Todo el Sistema' : filters.tipoInstitucion}
              </span>
              <span className="cla-badge bg-[var(--cla-bg)] border border-[var(--cla-border)] text-[var(--cla-text-secondary)]">
                {filters.departamento === 'ALL' ? 'Nacional' : filters.departamento}
              </span>
              <span className="cla-badge bg-[var(--cla-bg)] border border-[var(--cla-border)] text-[var(--cla-text-secondary)]">
                {monedaLabel(filters.moneda)}
              </span>
            </div>
          </div>

          {/* Active Tab View */}
          {activeTab === 'panorama' && (
            <PanoramaTab
              data={computed}
              filters={filters}
              isDark={isDark}
              onSelectFocusEntity={(empresa) => handleFilterChange({ entidadFoco: empresa, pares: [] })}
              onInspectCompany={handleInspectCompany}
            />
          )}

          {activeTab === 'empresa' && (
            <AnalisisEmpresaTab
              catalog={catalog}
              activeRows={activeRows}
              data={computed}
              filters={filters}
              isDark={isDark}
              onSelectEmpresa={(empresa) => handleFilterChange({ entidadFoco: empresa, pares: [] })}
            />
          )}

          {activeTab === 'benchmarking' && (
            <BenchmarkingTab data={computed} filters={filters} isDark={isDark} />
          )}

          {activeTab === 'fondeo' && (
            <FondeoTab data={computed} filters={filters} isDark={isDark} />
          )}

          {activeTab === 'geografia' && (
            <GeografiaTab filters={filters} isDark={isDark} />
          )}
        </main>
      </div>

      {/* White-Label Institutional Footer */}
      <footer className="border-t border-[var(--cla-border)] bg-[var(--cla-surface)] mt-8">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--cla-text-muted)]">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--cla-text-heading)]">
              Análisis del Sistema Financiero Peruano
            </span>
            <span>·</span>
            <span>Inteligencia de Mercado SBS</span>
          </div>
          <div className="cla-tabular">
            Fuente: SBS (Superintendencia de Banca, Seguros y AFP) · Tabla{' '}
            <code className="text-[11px] font-mono">raw_datos_sbs</code> · Último corte:{' '}
            <strong className="text-[var(--cla-text)]">{formatPeriodoLong(defaultPeriodoKey)}</strong>{' '}
            ({catalog.periodos.length} meses)
          </div>
        </div>
      </footer>
    </div>
  );
}
