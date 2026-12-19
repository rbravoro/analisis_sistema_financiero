'use client';

import React from 'react';

interface TooltipPayloadItem {
  name?: string;
  dataKey?: string | number;
  value?: unknown;
  color?: string;
  fill?: string;
  stroke?: string;
  payload?: Record<string, unknown>;
}

interface ClaChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
  isDark?: boolean;
  labelFormatter?: (label: string | number) => string;
  valueFormatter: (value: number, name: string, item: TooltipPayloadItem) => string;
  extraRows?: (payload: TooltipPayloadItem[]) => { label: string; value: string; accent?: string }[];
}

/**
 * Ensures dot/marker color stays brightly visible against the dark navy CLA tooltip surface.
 */
function resolveBrightSwatch(rawColor?: string): string {
  if (!rawColor) return '#00C8FF';
  const normalized = rawColor.trim().toLowerCase();
  // Dark navy primary palette colors blend into the #003462/#0F172A tooltip background
  if (
    normalized === '#003462' ||
    normalized === '#00274d' ||
    normalized === '#003b73' ||
    normalized === '#0f172a' ||
    normalized === '#1e3a5f'
  ) {
    return '#38BDF8';
  }
  return rawColor;
}

/**
 * Tooltip unificado de alto contraste para todos los gráficos Recharts del dashboard CLA.
 * Elimina el problema por defecto de Recharts donde el color de serie oscuro se pinta
 * sobre el fondo azul marino del tooltip.
 */
export function ClaChartTooltip({
  active,
  payload,
  label,
  isDark = false,
  labelFormatter,
  valueFormatter,
  extraRows,
}: ClaChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const visibleItems = payload.filter(
    (item) => item.value !== null && item.value !== undefined && !Number.isNaN(Number(item.value))
  );
  if (visibleItems.length === 0) return null;

  const formattedLabel =
    label !== undefined && label !== null
      ? labelFormatter
        ? labelFormatter(label)
        : String(label)
      : '';

  const extras = extraRows ? extraRows(visibleItems) : [];

  return (
    <div
      className="rounded-lg border border-[#00C8FF] px-3 py-2.5 text-xs shadow-xl cla-tabular min-w-[185px] max-w-[290px]"
      style={{
        backgroundColor: isDark ? '#0F172A' : '#003462',
        color: '#FFFFFF',
      }}
    >
      {formattedLabel && (
        <div className="font-bold text-[#00C8FF] pb-1.5 mb-1.5 border-b border-white/15 truncate">
          {formattedLabel}
        </div>
      )}

      <div className="space-y-1">
        {visibleItems.map((item, idx) => {
          const seriesName = String(item.name ?? item.dataKey ?? `Serie ${idx + 1}`);
          const swatch = resolveBrightSwatch(item.color || item.stroke || item.fill);
          const formattedVal = valueFormatter(Number(item.value), seriesName, item);
          return (
            <div key={`${seriesName}-${idx}`} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30"
                  style={{ backgroundColor: swatch }}
                />
                <span className="text-sky-100 truncate">{seriesName}:</span>
              </div>
              <span className="font-bold text-white shrink-0">{formattedVal}</span>
            </div>
          );
        })}
      </div>

      {extras.length > 0 && (
        <div className="mt-1.5 pt-1.5 border-t border-white/15 space-y-1">
          {extras.map((ex, i) => (
            <div key={i} className="flex items-center justify-between gap-3 text-[11px]">
              <span className="text-sky-200">{ex.label}:</span>
              <span className="font-semibold" style={{ color: ex.accent ?? '#E0F2FE' }}>
                {ex.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
