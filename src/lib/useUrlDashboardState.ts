'use client';

import { useEffect, useRef } from 'react';
import { DashboardFilters, MonedaFilter, RangoHistorico, SbsCatalog, TabId } from '@/types/sbs';

const VALID_TABS: Set<TabId> = new Set(['panorama', 'empresa', 'benchmarking', 'fondeo', 'geografia']);
const VALID_RANGOS: Set<RangoHistorico> = new Set(['6M', '12M', '18M', 'ALL']);
const VALID_MONEDAS: Set<MonedaFilter> = new Set(['TOTAL', 'MN', 'ME']);

/**
 * Lee el estado inicial desde query params (si existen y son válidos en el catálogo)
 * y mantiene la URL sincronizada al cambiar pestaña o filtros sin recargar la página.
 */
export function useUrlDashboardState(params: {
  catalog: SbsCatalog;
  initialFilters: DashboardFilters;
  filters: DashboardFilters;
  activeTab: TabId;
  onHydrate: (patch: { filters?: Partial<DashboardFilters>; tab?: TabId }) => void;
}) {
  const { catalog, initialFilters, filters, activeTab, onHydrate } = params;
  const hydratedRef = useRef(false);

  // Hydrate once on mount from window.location.search
  useEffect(() => {
    if (hydratedRef.current || typeof window === 'undefined') return;
    hydratedRef.current = true;

    const sp = new URLSearchParams(window.location.search);
    if (Array.from(sp.keys()).length === 0) return;

    const patch: Partial<DashboardFilters> = {};
    let nextTab: TabId | undefined;

    const tabParam = sp.get('tab') as TabId | null;
    if (tabParam && VALID_TABS.has(tabParam)) {
      nextTab = tabParam;
    }

    const pkRaw = sp.get('periodo');
    if (pkRaw) {
      const pk = Number(pkRaw);
      if (catalog.periodos.some((p) => p.periodo_key === pk)) {
        patch.periodoKey = pk;
      }
    }

    const rangoRaw = sp.get('rango') as RangoHistorico | null;
    if (rangoRaw && VALID_RANGOS.has(rangoRaw)) {
      patch.rango = rangoRaw;
    }

    const monedaRaw = sp.get('moneda') as MonedaFilter | null;
    if (monedaRaw && VALID_MONEDAS.has(monedaRaw)) {
      patch.moneda = monedaRaw;
    }

    const tipoRaw = sp.get('tipo');
    if (tipoRaw && (tipoRaw === 'ALL' || catalog.tipos_institucion.includes(tipoRaw))) {
      patch.tipoInstitucion = tipoRaw;
    }

    const depRaw = sp.get('depto');
    if (depRaw && (depRaw === 'ALL' || catalog.departamentos.includes(depRaw))) {
      patch.departamento = depRaw;
    }

    const focoRaw = sp.get('foco');
    if (focoRaw && catalog.empresas.some((e) => e.empresa === focoRaw)) {
      patch.entidadFoco = focoRaw;
    }

    if (Object.keys(patch).length > 0 || nextTab) {
      onHydrate({ filters: patch, tab: nextTab });
    }
  }, [catalog, onHydrate]);

  // Keep URL query params updated whenever filters or activeTab change
  useEffect(() => {
    if (!hydratedRef.current || typeof window === 'undefined') return;

    const sp = new URLSearchParams();
    if (activeTab !== 'panorama') sp.set('tab', activeTab);
    if (filters.periodoKey !== initialFilters.periodoKey) sp.set('periodo', String(filters.periodoKey));
    if (filters.rango !== initialFilters.rango) sp.set('rango', filters.rango);
    if (filters.moneda !== initialFilters.moneda) sp.set('moneda', filters.moneda);
    if (filters.tipoInstitucion !== initialFilters.tipoInstitucion) sp.set('tipo', filters.tipoInstitucion);
    if (filters.departamento !== initialFilters.departamento) sp.set('depto', filters.departamento);
    if (filters.entidadFoco !== initialFilters.entidadFoco) sp.set('foco', filters.entidadFoco);

    const qs = sp.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [activeTab, filters, initialFilters]);
}
