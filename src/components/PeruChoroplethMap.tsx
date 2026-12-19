'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import { Loader2, RotateCcw, ZoomIn } from 'lucide-react';
import peruDeptTopoRaw from '@/data/peru-departments.json';
import { GeoUnitAggRow, MarketLevel } from '@/types/sbs';
import {
  formatGeoTitle,
  normalizeGeoName,
  toAtlasDeptKey,
  toAtlasDistKey,
  toAtlasProvKey,
} from '@/lib/geoMatch';
import { formatInt, formatPEN, formatPercent, getHhiClassification } from '@/lib/format';

export type MapMetric =
  | 'creditos'
  | 'depositos'
  | 'creditosYtd'
  | 'creditosYoy'
  | 'focusShare'
  | 'hhi'
  | 'oficinas';

interface PeruChoroplethMapProps {
  nivel: MarketLevel;
  items: GeoUnitAggRow[];
  extranjero: GeoUnitAggRow | null;
  selectedKey: string | null;
  onSelectItem: (item: GeoUnitAggRow) => void;
  focusDepto: string; // 'ALL' or department name
  focusProvincia: string; // 'ALL' or province name (used in distrito mode)
  availableDeptos: string[];
  availableProvincias: string[];
  onChangeFocusDepto: (dep: string) => void;
  onChangeFocusProvincia: (prov: string) => void;
  metric: MapMetric;
  onChangeMetric: (m: MapMetric) => void;
  entidadFoco: string;
  ytdBaseLabel?: string;
  isDark: boolean;
}

type PeruTopo = Topology<{
  departments?: GeometryCollection<{ name: string }>;
  provinces?: GeometryCollection<{ name: string }>;
  districts?: GeometryCollection<{ name: string }>;
}>;

interface RenderedFeature {
  id: string;
  atlasKey: string;
  depDistKey?: string;
  displayName: string;
  parentLabel?: string;
  deptNorm: string;
  provKey?: string;
  d: string;
  row?: GeoUnitAggRow;
  fill: string;
}

const topologyCache: Partial<Record<MarketLevel, PeruTopo>> = {
  departamento: peruDeptTopoRaw as unknown as PeruTopo,
};

async function loadTopology(nivel: MarketLevel): Promise<PeruTopo> {
  const cached = topologyCache[nivel];
  if (cached) return cached;
  const url = nivel === 'provincia' ? '/geo/peru-provinces.json' : '/geo/peru-districts.json';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error cargando geometría ${nivel} (HTTP ${res.status})`);
  const data = (await res.json()) as PeruTopo;
  topologyCache[nivel] = data;
  return data;
}

function interpolateSequential(t: number, isDark: boolean, magentaMode = false): string {
  const clamped = Math.max(0, Math.min(1, t));
  if (magentaMode) {
    const stops = isDark
      ? ['#1E293B', '#4C1D42', '#9D174D', '#DB2777', '#FA1C71']
      : ['#FDF2F8', '#FBCFE8', '#F472B6', '#EC4899', '#FA1C71'];
    const idx = Math.min(stops.length - 1, Math.floor(clamped * stops.length));
    return stops[idx];
  }
  const stops = isDark
    ? ['#1E3A5F', '#0369A1', '#0284C7', '#00A3E0', '#00C8FF']
    : ['#E0F2FE', '#BAE6FD', '#38BDF8', '#0B5ED7', '#003462'];
  const idx = Math.min(stops.length - 1, Math.floor(clamped * stops.length));
  return stops[idx];
}

function colorForYoY(yoy: number | null, isDark: boolean): string {
  if (yoy === null) return isDark ? '#1E293B' : '#E2E8F0';
  if (yoy >= 12) return '#0E9F6E';
  if (yoy >= 6) return '#34D399';
  if (yoy >= 1) return isDark ? '#0284C7' : '#7DD3FC';
  if (yoy >= -1) return isDark ? '#334155' : '#CBD5E1';
  if (yoy >= -6) return '#F59E0B';
  return '#FA1C71';
}

function colorForHhi(hhi: number, isDark: boolean): string {
  if (hhi <= 0) return isDark ? '#1E293B' : '#E2E8F0';
  if (hhi < 1500) return '#0E9F6E';
  if (hhi < 2000) return '#34D399';
  if (hhi < 2500) return '#F59E0B';
  if (hhi < 3500) return '#EC4899';
  return '#FA1C71';
}

/**
 * Capa SVG memoizada de polígonos base + fronteras padre.
 * Se separa del estado de hover para mantener 60fps incluso con 1,873 distritos.
 */
const StaticChoroplethLayer = React.memo(function StaticChoroplethLayer({
  features,
  boundaryPath,
  strokeColor,
  strokeWidth,
  boundaryColor,
  boundaryWidth,
  onFeatureHover,
  onFeatureClick,
}: {
  features: RenderedFeature[];
  boundaryPath: string | null;
  strokeColor: string;
  strokeWidth: number;
  boundaryColor: string;
  boundaryWidth: number;
  onFeatureHover: (feat: RenderedFeature, clientX: number, clientY: number) => void;
  onFeatureClick: (feat: RenderedFeature) => void;
}) {
  return (
    <g>
      {features.map((f) => (
        <path
          key={f.id}
          d={f.d}
          fill={f.fill}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          className={f.row ? 'cursor-pointer' : 'cursor-default'}
          onMouseMove={(e) => onFeatureHover(f, e.clientX, e.clientY)}
          onClick={() => onFeatureClick(f)}
        />
      ))}
      {boundaryPath && (
        <path
          d={boundaryPath}
          fill="none"
          stroke={boundaryColor}
          strokeWidth={boundaryWidth}
          strokeLinejoin="round"
          pointerEvents="none"
        />
      )}
    </g>
  );
});

export function PeruChoroplethMap({
  nivel,
  items,
  extranjero,
  selectedKey,
  onSelectItem,
  focusDepto,
  focusProvincia,
  availableDeptos,
  availableProvincias,
  onChangeFocusDepto,
  onChangeFocusProvincia,
  metric,
  onChangeMetric,
  entidadFoco,
  ytdBaseLabel = 'Dic 25',
  isDark,
}: PeruChoroplethMapProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeTopo, setActiveTopo] = useState<PeruTopo | null>(
    () => topologyCache[nivel] ?? null
  );
  const [loadingTopo, setLoadingTopo] = useState(false);
  const [topoError, setTopoError] = useState<string | null>(null);

  const [hovered, setHovered] = useState<{
    feat: RenderedFeature;
    x: number;
    y: number;
  } | null>(null);

  // Lazy-load provincial / district TopoJSON on demand
  useEffect(() => {
    let cancelled = false;
    const cached = topologyCache[nivel];
    if (cached) {
      setActiveTopo(cached);
      setTopoError(null);
      setLoadingTopo(false);
      return;
    }

    setLoadingTopo(true);
    setTopoError(null);
    loadTopology(nivel)
      .then((topo) => {
        if (!cancelled) {
          setActiveTopo(topo);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setTopoError(err instanceof Error ? err.message : 'Error cargando mapa');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTopo(false);
      });

    return () => {
      cancelled = true;
    };
  }, [nivel]);

  // Clear hover when level or zoom changes
  useEffect(() => {
    setHovered(null);
  }, [nivel, focusDepto, focusProvincia]);

  const metricOptions: { id: MapMetric; label: string }[] = useMemo(
    () => [
      { id: 'creditos', label: 'Créditos' },
      { id: 'depositos', label: 'Depósitos' },
      { id: 'creditosYtd', label: `vs ${ytdBaseLabel}` },
      { id: 'creditosYoy', label: 'YoY %' },
      { id: 'focusShare', label: 'Share Foco' },
      { id: 'hhi', label: 'HHI Conc.' },
      { id: 'oficinas', label: 'Oficinas' },
    ],
    [ytdBaseLabel]
  );

  // Index SBS rows by normalized exact atlas key
  const rowByAtlasKey = useMemo(() => {
    const exact = new Map<string, GeoUnitAggRow>();

    for (const item of items) {
      if (nivel === 'departamento') {
        exact.set(toAtlasDeptKey(item.departamento), item);
      } else if (nivel === 'provincia') {
        exact.set(toAtlasProvKey(item.departamento, item.provincia ?? item.label), item);
      } else {
        const prov = item.provincia ?? '';
        const dist = item.distrito ?? item.label;
        exact.set(toAtlasDistKey(item.departamento, prov, dist), item);
      }
    }

    return exact;
  }, [items, nivel]);

  const maxVal = useMemo(() => {
    if (metric === 'creditosYoy' || metric === 'creditosYtd' || metric === 'hhi') return 1;
    const vals = items.map((d) => {
      if (metric === 'creditos') return d.creditos;
      if (metric === 'depositos') return d.depositos;
      if (metric === 'focusShare') return d.focusShare;
      return d.oficinas;
    });
    return Math.max(1, ...vals);
  }, [items, metric]);

  const getFill = useCallback(
    (row: GeoUnitAggRow | undefined) => {
      if (!row) return isDark ? '#141E30' : '#EDF2F7';
      if (metric === 'creditosYtd') return colorForYoY(row.creditosYtd, isDark);
      if (metric === 'creditosYoy') return colorForYoY(row.creditosYoy, isDark);
      if (metric === 'hhi') return colorForHhi(row.hhiCreditos, isDark);
      if (metric === 'focusShare') {
        if (row.focusCreditos <= 0) return isDark ? '#162235' : '#F1F5F9';
        const t = Math.log1p(row.focusShare) / Math.log1p(Math.max(1, maxVal));
        return interpolateSequential(t, isDark, true);
      }
      const raw =
        metric === 'creditos' ? row.creditos : metric === 'depositos' ? row.depositos : row.oficinas;
      if (raw <= 0) return isDark ? '#162235' : '#F1F5F9';
      const t = Math.log1p(raw) / Math.log1p(maxVal);
      return interpolateSequential(t, isDark, false);
    },
    [isDark, metric, maxVal]
  );

  // Project TopoJSON features for current level & zoom scope
  const { projectedBase, boundaryPath } = useMemo(() => {
    if (!activeTopo) {
      return { projectedBase: [] as Omit<RenderedFeature, 'row' | 'fill'>[], boundaryPath: null as string | null };
    }

    const width = 440;
    const height = 560;
    const pad = 18;

    const deptObj = activeTopo.objects.departments;
    const provObj = activeTopo.objects.provinces;
    const distObj = activeTopo.objects.districts;

    // Lookup tables from UBIGEO prefixes
    const readGeomName = (props: unknown): string =>
      typeof props === 'object' && props !== null && 'name' in props
        ? String((props as { name?: unknown }).name ?? '')
        : '';

    const deptNameById = new Map<string, { raw: string; norm: string }>();
    if (deptObj) {
      for (const g of deptObj.geometries) {
        const raw = readGeomName(g.properties);
        deptNameById.set(String(g.id), { raw, norm: normalizeGeoName(raw) });
      }
    }

    const provInfoById = new Map<
      string,
      { raw: string; norm: string; deptRaw: string; deptNorm: string; provKey: string }
    >();
    if (provObj) {
      for (const g of provObj.geometries) {
        const id = String(g.id);
        const dep = deptNameById.get(id.slice(0, 2)) ?? { raw: '', norm: '' };
        const raw = readGeomName(g.properties);
        const norm = normalizeGeoName(raw);
        provInfoById.set(id, {
          raw,
          norm,
          deptRaw: dep.raw,
          deptNorm: dep.norm,
          provKey: `${dep.norm}|${norm}`,
        });
      }
    }

    const targetObj =
      nivel === 'departamento' ? deptObj : nivel === 'provincia' ? provObj : distObj;
    if (!targetObj) {
      return { projectedBase: [] as Omit<RenderedFeature, 'row' | 'fill'>[], boundaryPath: null as string | null };
    }

    const fc = feature(activeTopo, targetObj) as FeatureCollection<Geometry, { name: string }>;

    const targetDeptNorm = focusDepto !== 'ALL' ? toAtlasDeptKey(focusDepto) : null;
    const targetProvKey =
      nivel === 'distrito' && focusDepto !== 'ALL' && focusProvincia !== 'ALL'
        ? toAtlasProvKey(focusDepto, focusProvincia)
        : null;

    const annotated = fc.features.map((f) => {
      const id = String(f.id ?? '');
      const rawName = f.properties?.name ?? '';
      const normName = normalizeGeoName(rawName);

      if (nivel === 'departamento') {
        return {
          feature: f,
          id,
          atlasKey: normName,
          displayName: formatGeoTitle(rawName),
          deptNorm: normName,
        };
      }

      if (nivel === 'provincia') {
        const dep = deptNameById.get(id.slice(0, 2)) ?? { raw: '', norm: '' };
        const atlasKey = `${dep.norm}|${normName}`;
        return {
          feature: f,
          id,
          atlasKey,
          displayName: formatGeoTitle(rawName),
          parentLabel: formatGeoTitle(dep.raw),
          deptNorm: dep.norm,
          provKey: atlasKey,
        };
      }

      // distrito
      const prov = provInfoById.get(id.slice(0, 4));
      const deptNorm = prov?.deptNorm ?? deptNameById.get(id.slice(0, 2))?.norm ?? '';
      const provNorm = prov?.norm ?? '';
      const atlasKey = `${deptNorm}|${provNorm}|${normName}`;
      return {
        feature: f,
        id,
        atlasKey,
        depDistKey: `${deptNorm}|${normName}`,
        displayName: formatGeoTitle(rawName),
        parentLabel: prov
          ? `${formatGeoTitle(prov.raw)} · ${formatGeoTitle(prov.deptRaw)}`
          : undefined,
        deptNorm,
        provKey: `${deptNorm}|${provNorm}`,
      };
    });

    // Apply geographic zoom filter when in Provincial or Distrital mode
    let visible = annotated;
    if (nivel !== 'departamento' && targetDeptNorm) {
      const byDept = annotated.filter((item) => item.deptNorm === targetDeptNorm);
      if (targetProvKey) {
        const byProv = byDept.filter((item) => item.provKey === targetProvKey);
        if (byProv.length > 0) visible = byProv;
        else if (byDept.length > 0) visible = byDept;
      } else if (byDept.length > 0) {
        visible = byDept;
      }
    }

    const visibleFc: FeatureCollection<Geometry> = {
      type: 'FeatureCollection',
      features: visible.map((v) => v.feature),
    };

    const projection = geoMercator().fitExtent(
      [
        [pad, pad],
        [width - pad, height - pad],
      ],
      visibleFc
    );
    const pathGen = geoPath().projection(projection);

    const projectedBase = visible.map((v) => ({
      id: v.id,
      atlasKey: v.atlasKey,
      depDistKey: v.depDistKey,
      displayName: v.displayName,
      parentLabel: v.parentLabel,
      deptNorm: v.deptNorm,
      provKey: v.provKey,
      d: pathGen(v.feature) ?? '',
    }));

    // Subtle parent boundary mesh for visual orientation in provincial & district views
    let bPath: string | null = null;
    if (nivel === 'provincia' && !targetDeptNorm && deptObj) {
      bPath = pathGen(mesh(activeTopo, deptObj)) ?? null;
    } else if (nivel === 'distrito' && !targetDeptNorm && deptObj) {
      bPath = pathGen(mesh(activeTopo, deptObj)) ?? null;
    } else if (nivel === 'distrito' && targetDeptNorm && !targetProvKey && provObj) {
      const provMesh = mesh(activeTopo, provObj, (a, b) => {
        const aDept = deptNameById.get(String(a.id).slice(0, 2))?.norm;
        const bDept = deptNameById.get(String(b.id).slice(0, 2))?.norm;
        return aDept === targetDeptNorm || bDept === targetDeptNorm;
      });
      bPath = pathGen(provMesh) ?? null;
    }

    return { projectedBase, boundaryPath: bPath };
  }, [activeTopo, nivel, focusDepto, focusProvincia]);

  // Attach SBS data rows and choropleth colors
  const renderedFeatures: RenderedFeature[] = useMemo(() => {
    return projectedBase.map((base) => {
      const row = rowByAtlasKey.get(base.atlasKey);
      return {
        ...base,
        row,
        fill: getFill(row),
      };
    });
  }, [projectedBase, rowByAtlasKey, getFill]);

  const selectedFeature = useMemo(() => {
    if (!selectedKey) return null;
    return renderedFeatures.find((f) => f.row?.key === selectedKey) ?? null;
  }, [renderedFeatures, selectedKey]);

  const handleFeatureHover = useCallback((feat: RenderedFeature, clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    setHovered({
      feat,
      x: clientX - rect.left,
      y: clientY - rect.top,
    });
  }, []);

  const handleFeatureClick = useCallback(
    (feat: RenderedFeature) => {
      if (feat.row) {
        onSelectItem(feat.row);
      }
    },
    [onSelectItem]
  );

  const callaoItem = useMemo(() => {
    if (nivel === 'departamento') return rowByAtlasKey.get('CALLAO') ?? null;
    if (nivel === 'provincia') return rowByAtlasKey.get('CALLAO|CALLAO') ?? null;
    return null;
  }, [nivel, rowByAtlasKey]);

  const isGrowthMetric = metric === 'creditosYoy' || metric === 'creditosYtd';
  const isZoomed = nivel !== 'departamento' && focusDepto !== 'ALL';

  const mapTitle =
    nivel === 'departamento'
      ? 'Mapa Coroplético del Perú — Nivel Departamental (24 Deptos. + Callao)'
      : nivel === 'provincia'
        ? isZoomed
          ? `Mapa Provincial — ${focusDepto}`
          : 'Mapa Coroplético del Perú — Nivel Provincial (196 Provincias)'
        : isZoomed
          ? `Mapa Distrital — ${focusDepto}${focusProvincia !== 'ALL' ? ` · ${focusProvincia}` : ''}`
          : 'Mapa Coroplético del Perú — Nivel Distrital (1,873 Distritos)';

  const mapSubtitle =
    nivel === 'departamento'
      ? 'Haz clic en cualquier departamento para inspeccionar sus provincias y distritos'
      : nivel === 'provincia'
        ? 'Haz clic en cualquier provincia para analizar sus distritos y competidores · Usa el zoom para enfocar una región'
        : 'Haz clic en cualquier distrito con presencia SBS para ver sus entidades · Enfoca un departamento o provincia para mayor detalle';

  const strokeColor = isDark ? '#0F172A' : '#FFFFFF';
  const strokeWidth =
    nivel === 'departamento'
      ? 0.9
      : nivel === 'provincia'
        ? isZoomed
          ? 0.95
          : 0.45
        : isZoomed
          ? 0.6
          : 0.2;

  const boundaryColor = isDark ? 'rgba(224,242,254,0.45)' : 'rgba(0,52,98,0.42)';
  const boundaryWidth = nivel === 'distrito' && !isZoomed ? 0.75 : 0.95;

  const activeCountWithData = useMemo(
    () => renderedFeatures.filter((f) => Boolean(f.row)).length,
    [renderedFeatures]
  );

  return (
    <div className="cla-card p-4 flex flex-col h-full">
      <div className="flex flex-col gap-2 mb-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">{mapTitle}</h3>
          <p className="text-xs text-[var(--cla-text-muted)]">{mapSubtitle}</p>
        </div>

        {/* Metric selector pills */}
        <div className="flex flex-wrap gap-1">
          {metricOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeMetric(opt.id)}
              className={`px-2 py-1 text-xs font-semibold rounded cursor-pointer transition-colors whitespace-nowrap ${
                metric === opt.id
                  ? 'bg-[var(--cla-navy-btn)] text-white'
                  : 'bg-[var(--cla-bg)] text-[var(--cla-text-secondary)] border border-[var(--cla-border)] hover:border-[var(--cla-blue)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Geographic zoom bar for Provincial / Distrital views */}
        {nivel !== 'departamento' && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--cla-border)] text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--cla-text-muted)]">
              <ZoomIn className="w-3.5 h-3.5 text-[var(--cla-blue)]" />
              <span>Enfocar:</span>
            </span>
            <select
              value={focusDepto}
              onChange={(e) => {
                onChangeFocusDepto(e.target.value);
                onChangeFocusProvincia('ALL');
              }}
              aria-label="Enfocar departamento en el mapa"
              className="text-xs px-2 py-1 rounded border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] text-[var(--cla-text)] focus:outline-none focus:ring-1 focus:ring-[var(--cla-blue)]"
            >
              <option value="ALL">Todo el Perú</option>
              {availableDeptos.map((dep) => (
                <option key={dep} value={dep}>
                  {dep}
                </option>
              ))}
            </select>

            {nivel === 'distrito' && focusDepto !== 'ALL' && availableProvincias.length > 0 && (
              <select
                value={focusProvincia}
                onChange={(e) => onChangeFocusProvincia(e.target.value)}
                aria-label="Enfocar provincia en el mapa"
                className="text-xs px-2 py-1 rounded border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] text-[var(--cla-text)] focus:outline-none focus:ring-1 focus:ring-[var(--cla-blue)]"
              >
                <option value="ALL">Todas las provincias</option>
                {availableProvincias.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            )}

            {isZoomed && (
              <button
                type="button"
                onClick={() => {
                  onChangeFocusDepto('ALL');
                  onChangeFocusProvincia('ALL');
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] text-[var(--cla-text-secondary)] hover:border-[var(--cla-magenta)] hover:text-[var(--cla-magenta)] font-semibold cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Todo el Perú</span>
              </button>
            )}

            <span className="ml-auto text-[11px] text-[var(--cla-text-muted)] cla-tabular">
              {activeCountWithData} con oficinas SBS
            </span>
          </div>
        )}
      </div>

      <div className="relative flex-1 flex flex-col items-center justify-center min-h-[430px]">
        {loadingTopo && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-lg bg-[var(--cla-surface)]/80 backdrop-blur-[1px]">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--cla-cyan)]" />
            <span className="text-xs font-medium text-[var(--cla-text-muted)]">
              Cargando cartografía {nivel === 'provincia' ? 'provincial' : 'distrital'}...
            </span>
          </div>
        )}

        {topoError && !loadingTopo && (
          <div className="text-xs text-[var(--cla-danger-text)] p-4 text-center">{topoError}</div>
        )}

        <svg
          ref={svgRef}
          viewBox="0 0 440 560"
          className="w-full max-w-[390px] h-auto select-none"
          role="img"
          aria-label={`Mapa ${nivel} del Perú`}
          onMouseLeave={() => setHovered(null)}
        >
          <StaticChoroplethLayer
            features={renderedFeatures}
            boundaryPath={boundaryPath}
            strokeColor={strokeColor}
            strokeWidth={strokeWidth}
            boundaryColor={boundaryColor}
            boundaryWidth={boundaryWidth}
            onFeatureHover={handleFeatureHover}
            onFeatureClick={handleFeatureClick}
          />

          {/* Lightweight highlight overlay for hovered polygon */}
          {hovered && hovered.feat.id !== selectedFeature?.id && (
            <path
              d={hovered.feat.d}
              fill="none"
              stroke="#00C8FF"
              strokeWidth={nivel === 'distrito' && !isZoomed ? 1.2 : 1.9}
              pointerEvents="none"
            />
          )}

          {/* Lightweight highlight overlay for selected polygon */}
          {selectedFeature && (
            <path
              d={selectedFeature.d}
              fill="none"
              stroke="#FA1C71"
              strokeWidth={nivel === 'distrito' && !isZoomed ? 1.6 : 2.4}
              pointerEvents="none"
            />
          )}
        </svg>

        {/* Callao quick inset & Extranjero pill + Color Scale Legend */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2 mt-2 pt-2 border-t border-[var(--cla-border)]">
          <div className="flex flex-wrap items-center gap-2">
            {callaoItem && !isZoomed && (
              <button
                type="button"
                onClick={() => onSelectItem(callaoItem)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer cla-tabular ${
                  selectedKey === callaoItem.key
                    ? 'border-[var(--cla-magenta)] bg-[var(--cla-danger-bg)] text-[var(--cla-danger-text)]'
                    : 'border-[var(--cla-border-strong)] bg-[var(--cla-bg)] text-[var(--cla-text)] hover:border-[var(--cla-blue)]'
                }`}
              >
                Callao: {formatPEN(callaoItem.creditos, { compact: true })} ({formatInt(callaoItem.oficinas)} ofic.)
              </button>
            )}
            {extranjero && !isZoomed && (
              <button
                type="button"
                onClick={() => onSelectItem(extranjero)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer cla-tabular ${
                  selectedKey === extranjero.key
                    ? 'border-[var(--cla-magenta)] bg-[var(--cla-danger-bg)] text-[var(--cla-danger-text)]'
                    : 'border-[var(--cla-border)] bg-[var(--cla-bg)] text-[var(--cla-text-muted)] hover:border-[var(--cla-blue)]'
                }`}
              >
                Extranjero: {formatPEN(extranjero.creditos, { compact: true })}
              </button>
            )}
          </div>

          {/* Color scale legend */}
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--cla-text-muted)]">
            {metric === 'hhi' ? (
              <>
                <span className="inline-block w-3 h-2.5 rounded-sm bg-[#0E9F6E]" />
                <span>&lt;1.5K Comp.</span>
                <span className="inline-block w-3 h-2.5 rounded-sm bg-[#F59E0B]" />
                <span>Mod.</span>
                <span className="inline-block w-3 h-2.5 rounded-sm bg-[#FA1C71]" />
                <span>&gt;2.5K Conc.</span>
              </>
            ) : isGrowthMetric ? (
              <>
                <span className="inline-block w-3 h-2.5 rounded-sm bg-[#FA1C71]" />
                <span>&lt;-6%</span>
                <span className="inline-block w-3 h-2.5 rounded-sm bg-[#F59E0B]" />
                <span>0%</span>
                <span className="inline-block w-3 h-2.5 rounded-sm bg-[#34D399]" />
                <span className="inline-block w-3 h-2.5 rounded-sm bg-[#0E9F6E]" />
                <span>+12%+</span>
              </>
            ) : (
              <>
                <span>Menor</span>
                {[0.1, 0.35, 0.6, 0.85, 1].map((t) => (
                  <span
                    key={t}
                    className="inline-block w-3.5 h-2.5 rounded-sm border border-black/10"
                    style={{
                      backgroundColor: interpolateSequential(t, isDark, metric === 'focusShare'),
                    }}
                  />
                ))}
                <span>Mayor (log)</span>
              </>
            )}
          </div>
        </div>

        {/* Floating hover tooltip */}
        {hovered && (
          <div
            className="pointer-events-none absolute z-30 rounded-lg border border-[var(--cla-cyan)] bg-[#003462] text-white px-3 py-2.5 shadow-xl text-xs w-64"
            style={{
              left: Math.min(Math.max(10, hovered.x + 14), 220),
              top: Math.max(8, Math.min(hovered.y - 20, 320)),
            }}
          >
            {hovered.feat.row ? (
              <>
                <div className="font-bold text-sm text-[#00C8FF] flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate">{hovered.feat.row.label}</div>
                    {hovered.feat.row.sublabel && (
                      <div className="text-[10px] font-medium text-sky-200/90 truncate">
                        {hovered.feat.row.sublabel}
                      </div>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-sky-200 cla-tabular shrink-0">
                    {formatPercent(hovered.feat.row.shareNacionalCreditos, 2)} nac.
                  </span>
                </div>
                <div className="mt-1.5 space-y-1 cla-tabular">
                  <div className="flex justify-between">
                    <span className="text-sky-200">Créditos:</span>
                    <span className="font-semibold">
                      {formatPEN(hovered.feat.row.creditos, { compact: true })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sky-200">Crec. vs {ytdBaseLabel}:</span>
                    <span
                      className={`font-semibold ${
                        (hovered.feat.row.creditosYtd ?? 0) >= 0 ? 'text-emerald-300' : 'text-pink-300'
                      }`}
                    >
                      {formatPercent(hovered.feat.row.creditosYtd, 1, true)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sky-200">Crec. YoY 12M:</span>
                    <span
                      className={`font-semibold ${
                        (hovered.feat.row.creditosYoy ?? 0) >= 0 ? 'text-emerald-300' : 'text-pink-300'
                      }`}
                    >
                      {formatPercent(hovered.feat.row.creditosYoy, 1, true)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sky-200">HHI / CR3:</span>
                    <span className="font-semibold">
                      {formatInt(hovered.feat.row.hhiCreditos)} (
                      {getHhiClassification(hovered.feat.row.hhiCreditos).short}) ·{' '}
                      {formatPercent(hovered.feat.row.cr3Creditos, 0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sky-200">Oficinas / Saldo:</span>
                    <span className="font-semibold">
                      {formatInt(hovered.feat.row.oficinas)} ·{' '}
                      {formatPEN(hovered.feat.row.creditosPorOficina, { compact: true })}
                    </span>
                  </div>
                  <div className="pt-1 mt-1 border-t border-sky-700/70 flex justify-between">
                    <span className="text-pink-300 truncate max-w-[125px]">{entidadFoco}:</span>
                    <span className="font-bold text-white">
                      {hovered.feat.row.focusCreditos > 0
                        ? `${formatPEN(hovered.feat.row.focusCreditos, { compact: true })} (${formatPercent(
                            hovered.feat.row.focusShare,
                            2
                          )})`
                        : 'Sin presencia'}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <div>
                <div className="font-bold text-sm text-[#00C8FF]">{hovered.feat.displayName}</div>
                {hovered.feat.parentLabel && (
                  <div className="text-[11px] text-sky-200/90">{hovered.feat.parentLabel}</div>
                )}
                <div className="mt-1.5 text-[11px] text-sky-100/80">
                  Sin oficinas SBS registradas en el alcance actual
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
