'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Coins,
  Filter,
  MapPin,
  PanelLeftClose,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { DashboardFilters, MonedaFilter, RangoHistorico, SbsCatalog } from '@/types/sbs';
import { formatPeriodoLong, formatPeriodoShort } from '@/lib/format';

interface FilterSidebarProps {
  catalog: SbsCatalog;
  filters: DashboardFilters;
  onChange: (next: Partial<DashboardFilters>) => void;
  onReset: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  focusSegment: string | null;
  loadingDept: boolean;
  activeEntityNames: Set<string>;
}

const RANGOS: { id: RangoHistorico; label: string }[] = [
  { id: '6M', label: '6M' },
  { id: '12M', label: '12M' },
  { id: '18M', label: '18M' },
  { id: 'ALL', label: 'Todo' },
];

const MONEDAS: { id: MonedaFilter; label: string }[] = [
  { id: 'TOTAL', label: 'Total' },
  { id: 'MN', label: 'MN (S/)' },
  { id: 'ME', label: 'ME (eq.)' },
];

export function FilterSidebar({
  catalog,
  filters,
  onChange,
  onReset,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  focusSegment,
  loadingDept,
  activeEntityNames,
}: FilterSidebarProps) {
  const [peerSearch, setPeerSearch] = useState('');
  const [focusSearch, setFocusSearch] = useState('');

  const { activeFocusOptions, historicalFocusOptions } = useMemo(() => {
    const q = focusSearch.trim().toLowerCase();
    const matched = catalog.empresas.filter(
      (e) => !q || e.empresa.toLowerCase().includes(q) || e.tipo_institucion.toLowerCase().includes(q)
    );
    const active = matched.filter((e) => activeEntityNames.has(e.empresa));
    const historical = matched.filter((e) => !activeEntityNames.has(e.empresa));
    return { activeFocusOptions: active, historicalFocusOptions: historical };
  }, [catalog.empresas, focusSearch, activeEntityNames]);

  const availablePeers = useMemo(() => {
    const q = peerSearch.trim().toLowerCase();
    return catalog.empresas
      .filter((e) => e.empresa !== filters.entidadFoco)
      .filter((e) => activeEntityNames.has(e.empresa) || filters.pares.includes(e.empresa))
      .filter((e) => !q || e.empresa.toLowerCase().includes(q) || e.tipo_institucion.toLowerCase().includes(q));
  }, [catalog.empresas, filters.entidadFoco, filters.pares, peerSearch, activeEntityNames]);

  const togglePeer = (empresa: string) => {
    const exists = filters.pares.includes(empresa);
    const next = exists ? filters.pares.filter((p) => p !== empresa) : [...filters.pares, empresa];
    onChange({ pares: next });
  };

  const applyMicrofinancePreset = () => {
    const candidates = [
      'CRAC CENCOSUD SCOTIA',
      'CRAC DEL CENTRO',
      'CRAC INCASUR',
      'CRAC PRYMERA',
      'CMAC AREQUIPA',
      'CMAC CUSCO',
      'CMAC HUANCAYO',
      'CMAC PIURA',
      'FINANCIERA CONFIANZA',
      'COMPARTAMOS BANCO',
      'MIBANCO',
    ];
    const valid = candidates.filter(
      (c) => c !== filters.entidadFoco && activeEntityNames.has(c)
    );
    onChange({ pares: valid });
  };

  const content = (
    <div className="flex flex-col h-full">
      {/* Sidebar header */}
      <div className="px-4 py-3 border-b border-[var(--cla-border)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-[var(--cla-navy)] dark:text-[var(--cla-cyan)]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--cla-text-heading)]">
            Filtros Globales
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onReset}
            title="Reiniciar filtros"
            className="p-1.5 rounded hover:bg-[var(--cla-surface-hover)] text-[var(--cla-text-muted)] hover:text-[var(--cla-magenta)] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Ocultar barra de filtros"
            aria-label="Ocultar barra de filtros"
            className="hidden lg:inline-flex items-center gap-1 px-1.5 py-1 rounded hover:bg-[var(--cla-surface-hover)] text-[var(--cla-text-muted)] hover:text-[var(--cla-text)] transition-colors cursor-pointer text-[11px] font-medium"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            title="Cerrar filtros"
            className="lg:hidden p-1.5 rounded hover:bg-[var(--cla-surface-hover)] text-[var(--cla-text-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filter controls */}
      <div className="p-4 space-y-4 overflow-y-auto flex-1">
        {/* 1. Periodo + Rango histórico */}
        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cla-text-heading)]">
            <Calendar className="w-3.5 h-3.5 text-[var(--cla-blue)]" />
            <span>Periodo de Corte</span>
          </label>
          <select
            value={filters.periodoKey}
            onChange={(e) => onChange({ periodoKey: Number(e.target.value) })}
            className="w-full text-xs px-2.5 py-2 rounded-md border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] text-[var(--cla-text)] focus:outline-none focus:ring-2 focus:ring-[var(--cla-blue)] cla-tabular"
          >
            {catalog.periodos.map((p) => (
              <option key={p.periodo_key} value={p.periodo_key}>
                {p.periodo_mes_nombre} {p.periodo_anio} ({formatPeriodoLong(p.periodo_key)})
              </option>
            ))}
          </select>

          <div className="grid grid-cols-4 gap-1 pt-0.5">
            {RANGOS.map((r) => {
              const active = filters.rango === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onChange({ rango: r.id })}
                  className={`py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--cla-navy-btn)] text-white shadow-sm'
                      : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)] border border-[var(--cla-border)] hover:border-[var(--cla-blue)]'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Moneda */}
        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cla-text-heading)]">
            <Coins className="w-3.5 h-3.5 text-[var(--cla-blue)]" />
            <span>Moneda</span>
          </label>
          <div className="grid grid-cols-3 gap-1">
            {MONEDAS.map((m) => {
              const active = filters.moneda === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange({ moneda: m.id })}
                  className={`py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--cla-navy-btn)] text-white shadow-sm'
                      : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)] border border-[var(--cla-border)] hover:border-[var(--cla-blue)]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Tipo de Institución */}
        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cla-text-heading)]">
            <Building2 className="w-3.5 h-3.5 text-[var(--cla-blue)]" />
            <span>Tipo de Institución</span>
          </label>
          <select
            value={filters.tipoInstitucion}
            onChange={(e) => onChange({ tipoInstitucion: e.target.value })}
            className="w-full text-xs px-2.5 py-2 rounded-md border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] text-[var(--cla-text)] focus:outline-none focus:ring-2 focus:ring-[var(--cla-blue)]"
          >
            <option value="ALL">Todo el Sistema Financiero</option>
            {catalog.tipos_institucion.map((tipo) => (
              <option key={tipo} value={tipo}>
                {tipo}
              </option>
            ))}
          </select>
        </div>

        {/* 4. Departamento */}
        <div className="space-y-2">
          <label className="flex items-center justify-between text-xs font-semibold text-[var(--cla-text-heading)]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[var(--cla-blue)]" />
              <span>Departamento</span>
            </span>
            {loadingDept && (
              <span className="text-[11px] font-medium text-[var(--cla-cyan)] animate-pulse">
                Cargando...
              </span>
            )}
          </label>
          <select
            value={filters.departamento}
            onChange={(e) => onChange({ departamento: e.target.value })}
            className="w-full text-xs px-2.5 py-2 rounded-md border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] text-[var(--cla-text)] focus:outline-none focus:ring-2 focus:ring-[var(--cla-blue)]"
          >
            <option value="ALL">Todo el Perú (+ Extranjero)</option>
            {catalog.departamentos.map((dep) => (
              <option key={dep} value={dep}>
                {dep}
              </option>
            ))}
          </select>
        </div>

        <hr className="border-[var(--cla-border)]" />

        {/* 5. Entidad Foco (con buscador + separación activas/históricas) */}
        <div className="space-y-2">
          <label className="flex items-center justify-between text-xs font-semibold text-[var(--cla-text-heading)]">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[var(--cla-magenta)]" />
              <span>Entidad Foco</span>
            </span>
            {focusSegment && <span className="cla-badge cla-badge-info text-[11px]">{focusSegment}</span>}
          </label>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cla-text-muted)]" />
            <input
              type="text"
              value={focusSearch}
              onChange={(e) => setFocusSearch(e.target.value)}
              placeholder="Buscar entidad foco..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md border border-[var(--cla-border)] bg-[var(--cla-bg)] text-[var(--cla-text)] focus:outline-none focus:ring-1 focus:ring-[var(--cla-cyan)]"
            />
          </div>

          <select
            value={filters.entidadFoco}
            onChange={(e) => onChange({ entidadFoco: e.target.value, pares: [] })}
            className="w-full text-xs px-2.5 py-2 rounded-md border-2 border-[var(--cla-cyan)] bg-[var(--cla-bg)] text-[var(--cla-text)] font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--cla-cyan)]"
          >
            {activeFocusOptions.length > 0 && (
              <optgroup label={`Activas en ${formatPeriodoShort(filters.periodoKey)} (${activeFocusOptions.length})`}>
                {activeFocusOptions.map((e) => (
                  <option key={`act-${e.empresa}`} value={e.empresa}>
                    {e.empresa} ({e.tipo_institucion})
                  </option>
                ))}
              </optgroup>
            )}
            {historicalFocusOptions.length > 0 && (
              <optgroup label={`Históricas / Sin saldo en corte (${historicalFocusOptions.length})`}>
                {historicalFocusOptions.map((e) => (
                  <option key={`hist-${e.empresa}`} value={e.empresa}>
                    {e.empresa} ({e.tipo_institucion}
                    {e.last_periodo_key ? ` · últ. ${formatPeriodoShort(e.last_periodo_key)}` : ''})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {/* Multi-selector de Pares */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--cla-text-heading)]">
              Pares de Benchmarking
            </span>
            <span className="text-[11px] text-[var(--cla-text-muted)]">
              {filters.pares.length === 0 ? `Auto (${focusSegment ?? 'Segmento'})` : `${filters.pares.length} sel.`}
            </span>
          </div>

          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => onChange({ pares: [] })}
              className={`px-2 py-1 text-[11px] rounded font-medium cursor-pointer transition-colors ${
                filters.pares.length === 0
                  ? 'bg-[var(--cla-navy-btn)] text-white'
                  : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)] border border-[var(--cla-border)] hover:border-[var(--cla-blue)]'
              }`}
            >
              Mismo segmento
            </button>
            <button
              type="button"
              onClick={applyMicrofinancePreset}
              className="px-2 py-1 text-[11px] rounded font-medium bg-[var(--cla-bg)] text-[var(--cla-text-secondary)] border border-[var(--cla-border)] hover:border-[var(--cla-magenta)] hover:text-[var(--cla-magenta)] cursor-pointer transition-colors"
            >
              + Top Microfinanzas
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cla-text-muted)]" />
            <input
              type="text"
              value={peerSearch}
              onChange={(e) => setPeerSearch(e.target.value)}
              placeholder="Filtrar pares activos..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md border border-[var(--cla-border)] bg-[var(--cla-bg)] text-[var(--cla-text)] focus:outline-none focus:ring-1 focus:ring-[var(--cla-blue)]"
            />
          </div>

          <div className="max-h-44 overflow-y-auto rounded-md border border-[var(--cla-border)] bg-[var(--cla-bg)] divide-y divide-[var(--cla-border)]">
            {availablePeers.map((item) => {
              const checked = filters.pares.includes(item.empresa);
              return (
                <label
                  key={`${item.tipo_institucion}-${item.empresa}`}
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs cursor-pointer hover:bg-[var(--cla-surface-hover)]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePeer(item.empresa)}
                    className="rounded border-[var(--cla-border-strong)] text-[var(--cla-navy)] focus:ring-[var(--cla-blue)]"
                  />
                  <span className="truncate flex-1 text-[var(--cla-text)]" title={item.empresa}>
                    {item.empresa}
                  </span>
                  <span className="text-[10px] text-[var(--cla-text-muted)] shrink-0">
                    {item.tipo_institucion}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop hideable sidebar (0px when hidden) */}
      {!collapsed && (
        <aside className="hidden lg:flex flex-col shrink-0 w-[260px] cla-card sticky top-[76px] max-h-[calc(100vh-5.5rem)] overflow-hidden">
          {content}
        </aside>
      )}

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative w-80 max-w-[85vw] bg-[var(--cla-surface)] h-full shadow-2xl z-10">
            {content}
          </div>
        </div>
      )}
    </>
  );
}
