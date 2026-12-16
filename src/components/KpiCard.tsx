'use client';

import React from 'react';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { formatPercent, formatPP, getKpiDeltaStatus } from '@/lib/format';

export interface KpiCardProps {
  label: string;
  value: string;
  sublabel?: string;
  yoyPct?: number | null;
  yoyLabel?: string;
  deltaPp?: number | null;
  deltaPpLabel?: string;
  momPct?: number | null;
  ytdPct?: number | null;
  polarity?: 'higher-is-better' | 'lower-is-better';
  accent?: 'default' | 'magenta' | 'cyan' | 'green';
  badgeTag?: string;
  progressPct?: number | null;
  progressLabel?: string;
}

export function KpiCard({
  label,
  value,
  sublabel,
  yoyPct,
  yoyLabel = 'YoY',
  deltaPp,
  deltaPpLabel = 'YoY',
  momPct,
  ytdPct,
  polarity = 'higher-is-better',
  accent = 'default',
  badgeTag,
  progressPct,
  progressLabel,
}: KpiCardProps) {
  const accentClass =
    accent === 'magenta'
      ? 'cla-kpi-card-accent'
      : accent === 'cyan'
        ? 'cla-kpi-card-cyan'
        : accent === 'green'
          ? 'cla-kpi-card-green'
          : '';

  const primaryDelta = yoyPct !== undefined ? yoyPct : deltaPp;
  const status = getKpiDeltaStatus(primaryDelta, polarity);
  const badgeClass =
    status === 'success'
      ? 'cla-badge-success'
      : status === 'danger'
        ? 'cla-badge-danger'
        : 'cla-badge-info';

  const Icon =
    primaryDelta === null || primaryDelta === undefined || Math.abs(primaryDelta) < 0.005
      ? Minus
      : primaryDelta > 0
        ? TrendingUp
        : TrendingDown;

  return (
    <div className={`cla-kpi-card ${accentClass} p-4 flex flex-col justify-between gap-2.5`}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--cla-text-muted)] leading-snug">
          {label}
        </span>
        {badgeTag && (
          <span className="cla-badge cla-badge-info shrink-0 text-[11px]">{badgeTag}</span>
        )}
      </div>

      <div>
        <div className="text-2xl font-extrabold cla-tabular text-[var(--cla-text-heading)] tracking-tight leading-tight">
          {value}
        </div>
        {sublabel && (
          <p className="text-xs text-[var(--cla-text-muted)] mt-1 leading-snug">{sublabel}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        {yoyPct !== undefined && (
          <span className={`cla-badge ${badgeClass}`}>
            <Icon className="w-3 h-3" />
            <span>
              {formatPercent(yoyPct, 1, true)} {yoyLabel}
            </span>
          </span>
        )}
        {yoyPct === undefined && deltaPp !== undefined && (
          <span className={`cla-badge ${badgeClass}`}>
            <Icon className="w-3 h-3" />
            <span>
              {formatPP(deltaPp, 2)} {deltaPpLabel}
            </span>
          </span>
        )}

        {momPct !== undefined && momPct !== null && (
          <span className="text-xs cla-tabular text-[var(--cla-text-muted)] px-1.5 py-0.5 rounded bg-[var(--cla-bg)] border border-[var(--cla-border)]">
            MoM <strong className="text-[var(--cla-text)]">{formatPercent(momPct, 1, true)}</strong>
          </span>
        )}

        {ytdPct !== undefined && ytdPct !== null && (
          <span className="text-xs cla-tabular text-[var(--cla-text-muted)] px-1.5 py-0.5 rounded bg-[var(--cla-bg)] border border-[var(--cla-border)]">
            YTD <strong className="text-[var(--cla-text)]">{formatPercent(ytdPct, 1, true)}</strong>
          </span>
        )}
      </div>

      {progressPct !== undefined && progressPct !== null && (
        <div className="pt-1">
          <div className="flex justify-between text-[11px] text-[var(--cla-text-muted)] mb-1 cla-tabular">
            <span>{progressLabel ?? 'Participación'}</span>
            <span className="font-semibold text-[var(--cla-text)]">{formatPercent(progressPct, 1)}</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--cla-border)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(2, progressPct))}%`,
                background:
                  accent === 'magenta'
                    ? 'var(--cla-magenta)'
                    : accent === 'green'
                      ? 'var(--cla-green)'
                      : 'var(--cla-cyan)',
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
