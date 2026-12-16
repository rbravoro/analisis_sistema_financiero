'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Globe2,
  Landmark,
  Moon,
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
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

  const hasNonDefaultFilters =
    filters.periodoKey !== initialFilters.periodoKey ||
    filters.rango !== initialFilters.rango ||
    filters.tipoInstitucion !== 'ALL' ||
    filters.entidadFoco !== defaultFocus ||
    filters.pares.length > 0 ||
    filters.departamento !== 'ALL' ||
    filters.moneda !== 'TOTAL';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--cla-bg)] text-[var(--cla-text)]">
      {/* Official CLA Corporate Header */}
      <header className="cla-header sticky top-0 z-30">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/img/cla-logo-white.png"
              alt="Los Andes"
              className="h-9 sm:h-10 w-auto shrink-0 object-contain"
            />
            <div className="h-7 w-px bg-white/30 hidden sm:block shrink-0" />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base lg:text-lg font-extrabold tracking-tight text-white truncate">
                Crecimiento del Sistema Financiero Peruano
              </h1>
              <p className="text-[11px] sm:text-xs text-sky-100/90 truncate">
                Inteligencia de Mercado y Benchmarking SBS · Plataforma de Datos Los Andes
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

            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filtros</span>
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

      {/* Main Content Workspace: Collapsible CLA Sidebar + 4 Executive Tabs */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5 flex gap-5 items-start">
        <FilterSidebar
          catalog={catalog}
          filters={filters}
          onChange={handleFilterChange}
          onReset={handleResetFilters}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          mobileOpen={mobileFiltersOpen}
          onCloseMobile={() => setMobileFiltersOpen(false)}
          focusSegment={computed.focusSegment}
          loadingDept={loadingDept}
        />

        <main className="flex-1 min-w-0 space-y-4">
          {/* Executive Tab Navigation + Active Filter Pills */}
          <div className="cla-card p-2 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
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
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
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

            {/* Active Context Badges */}
            <div className="flex flex-wrap items-center gap-1.5 px-1.5 text-[11px]">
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

      {/* Official CLA Institutional Footer */}
      <footer className="border-t border-[var(--cla-border)] bg-[var(--cla-surface)] mt-8">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--cla-text-muted)]">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--cla-text-heading)]">
              © Los Andes · Plataforma de Datos
            </span>
            <span>·</span>
            <span>Formato Dashboard CLA</span>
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
