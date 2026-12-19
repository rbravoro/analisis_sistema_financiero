'use client';

import React, { useMemo, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import peruTopoRaw from '@/data/peru-departments.json';
import { DepartmentAggRow } from '@/lib/analytics';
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
  departments: DepartmentAggRow[];
  extranjero: DepartmentAggRow | null;
  selectedDepartamento: string | null;
  onSelectDepartamento: (dep: string) => void;
  metric: MapMetric;
  onChangeMetric: (m: MapMetric) => void;
  entidadFoco: string;
  ytdBaseLabel?: string;
  isDark: boolean;
}

function normalizeKey(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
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
  if (hhi < 1500) return '#0E9F6E'; // Competitivo
  if (hhi < 2000) return '#34D399';
  if (hhi < 2500) return '#F59E0B'; // Moderado
  if (hhi < 3500) return '#EC4899'; // Concentrado
  return '#FA1C71'; // Muy concentrado
}

export function PeruChoroplethMap({
  departments,
  extranjero,
  selectedDepartamento,
  onSelectDepartamento,
  metric,
  onChangeMetric,
  entidadFoco,
  ytdBaseLabel = 'Dic 25',
  isDark,
}: PeruChoroplethMapProps) {
  const [hovered, setHovered] = useState<{ dep: DepartmentAggRow; x: number; y: number } | null>(null);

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

  const deptByNorm = useMemo(() => {
    const map = new Map<string, DepartmentAggRow>();
    for (const d of departments) {
      map.set(normalizeKey(d.departamento), d);
    }
    return map;
  }, [departments]);

  const { paths } = useMemo(() => {
    const topo = peruTopoRaw as unknown as Topology<{
      departments: GeometryCollection<{ name: string }>;
    }>;
    const fc = feature(topo, topo.objects.departments) as FeatureCollection<Geometry, { name: string }>;

    const width = 440;
    const height = 560;
    const projection = geoMercator().fitExtent(
      [
        [18, 18],
        [width - 18, height - 18],
      ],
      fc
    );
    const pathGen = geoPath().projection(projection);

    const items = fc.features.map((f) => {
      const rawName = f.properties?.name ?? '';
      const norm = normalizeKey(rawName);
      return {
        id: String(f.id ?? norm),
        normName: norm,
        displayName: rawName,
        d: pathGen(f) ?? '',
      };
    });

    return { paths: items };
  }, []);

  const maxVal = useMemo(() => {
    if (metric === 'creditosYoy' || metric === 'creditosYtd' || metric === 'hhi') return 1;
    const vals = departments.map((d) => {
      if (metric === 'creditos') return d.creditos;
      if (metric === 'depositos') return d.depositos;
      if (metric === 'focusShare') return d.focusShareDepto;
      return d.oficinas;
    });
    return Math.max(1, ...vals);
  }, [departments, metric]);

  const getFill = (row: DepartmentAggRow | undefined) => {
    if (!row) return isDark ? '#1E293B' : '#E2E8F0';
    if (metric === 'creditosYtd') return colorForYoY(row.creditosYtd, isDark);
    if (metric === 'creditosYoy') return colorForYoY(row.creditosYoy, isDark);
    if (metric === 'hhi') return colorForHhi(row.hhiCreditos, isDark);
    if (metric === 'focusShare') {
      if (row.focusCreditos <= 0) return isDark ? '#162235' : '#F1F5F9';
      const t = Math.log1p(row.focusShareDepto) / Math.log1p(Math.max(1, maxVal));
      return interpolateSequential(t, isDark, true);
    }
    const raw =
      metric === 'creditos' ? row.creditos : metric === 'depositos' ? row.depositos : row.oficinas;
    if (raw <= 0) return isDark ? '#162235' : '#F1F5F9';
    const t = Math.log1p(raw) / Math.log1p(maxVal);
    return interpolateSequential(t, isDark, false);
  };

  const callaoRow = deptByNorm.get('CALLAO');
  const isGrowthMetric = metric === 'creditosYoy' || metric === 'creditosYtd';

  return (
    <div className="cla-card p-4 flex flex-col h-full">
      <div className="flex flex-col gap-2 mb-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">
            Mapa Coroplético del Perú (24 Departamentos + Callao)
          </h3>
          <p className="text-xs text-[var(--cla-text-muted)]">
            Haz clic en cualquier región para abrir el drill-down por Provincia y Distrito
          </p>
        </div>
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
      </div>

      <div className="relative flex-1 flex flex-col items-center justify-center min-h-[430px]">
        <svg
          viewBox="0 0 440 560"
          className="w-full max-w-[390px] h-auto select-none"
          role="img"
          aria-label="Mapa departamental del Perú"
        >
          {paths.map((p) => {
            const row = deptByNorm.get(p.normName);
            const isSelected =
              selectedDepartamento && normalizeKey(selectedDepartamento) === p.normName;
            const isHovered = hovered && normalizeKey(hovered.dep.departamento) === p.normName;

            return (
              <path
                key={p.id}
                d={p.d}
                fill={getFill(row)}
                stroke={
                  isSelected
                    ? '#FA1C71'
                    : isHovered
                      ? '#00C8FF'
                      : isDark
                        ? '#0F172A'
                        : '#FFFFFF'
                }
                strokeWidth={isSelected ? 2.4 : isHovered ? 1.8 : 0.9}
                className="transition-all duration-150 cursor-pointer"
                onMouseMove={(e) => {
                  if (!row) return;
                  const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                  if (!rect) return;
                  setHovered({
                    dep: row,
                    x: e.clientX - rect.left,
                    y: e.clientY - rect.top,
                  });
                }}
                onMouseLeave={() => setHovered(null)}
                onClick={() => {
                  if (row) onSelectDepartamento(row.departamento);
                }}
              />
            );
          })}
        </svg>

        {/* Callao quick inset & Extranjero pill */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2 mt-2 pt-2 border-t border-[var(--cla-border)]">
          <div className="flex flex-wrap items-center gap-2">
            {callaoRow && (
              <button
                type="button"
                onClick={() => onSelectDepartamento(callaoRow.departamento)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer cla-tabular ${
                  selectedDepartamento === callaoRow.departamento
                    ? 'border-[var(--cla-magenta)] bg-[var(--cla-danger-bg)] text-[var(--cla-danger-text)]'
                    : 'border-[var(--cla-border-strong)] bg-[var(--cla-bg)] text-[var(--cla-text)] hover:border-[var(--cla-blue)]'
                }`}
              >
                Callao: {formatPEN(callaoRow.creditos, { compact: true })} ({formatInt(callaoRow.oficinas)} ofic.)
              </button>
            )}
            {extranjero && (
              <button
                type="button"
                onClick={() => onSelectDepartamento(extranjero.departamento)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer cla-tabular ${
                  selectedDepartamento === extranjero.departamento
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
              top: Math.max(8, hovered.y - 20),
            }}
          >
            <div className="font-bold text-sm text-[#00C8FF] flex items-center justify-between">
              <span>{hovered.dep.departamento}</span>
              <span className="text-[11px] font-medium text-sky-200 cla-tabular">
                {formatPercent(hovered.dep.shareNacionalCreditos, 1)} nac.
              </span>
            </div>
            <div className="mt-1.5 space-y-1 cla-tabular">
              <div className="flex justify-between">
                <span className="text-sky-200">Créditos:</span>
                <span className="font-semibold">{formatPEN(hovered.dep.creditos, { compact: true })}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sky-200">Crec. vs {ytdBaseLabel}:</span>
                <span
                  className={`font-semibold ${
                    (hovered.dep.creditosYtd ?? 0) >= 0 ? 'text-emerald-300' : 'text-pink-300'
                  }`}
                >
                  {formatPercent(hovered.dep.creditosYtd, 1, true)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sky-200">Crec. YoY 12M:</span>
                <span
                  className={`font-semibold ${
                    (hovered.dep.creditosYoy ?? 0) >= 0 ? 'text-emerald-300' : 'text-pink-300'
                  }`}
                >
                  {formatPercent(hovered.dep.creditosYoy, 1, true)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sky-200">HHI / CR3:</span>
                <span className="font-semibold">
                  {formatInt(hovered.dep.hhiCreditos)} ({getHhiClassification(hovered.dep.hhiCreditos).short}) · {formatPercent(hovered.dep.cr3Creditos, 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sky-200">Saldo / Oficina:</span>
                <span className="font-semibold">
                  {formatPEN(hovered.dep.creditosPorOficina, { compact: true })}
                </span>
              </div>
              <div className="pt-1 mt-1 border-t border-sky-700/70 flex justify-between">
                <span className="text-pink-300 truncate max-w-[125px]">{entidadFoco}:</span>
                <span className="font-bold text-white">
                  {hovered.dep.focusCreditos > 0
                    ? `${formatPEN(hovered.dep.focusCreditos, { compact: true })} (${formatPercent(
                        hovered.dep.focusShareDepto,
                        2
                      )})`
                    : 'Sin presencia'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
