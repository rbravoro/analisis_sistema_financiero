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
  ytdDeltaPp?: number | null;
  ytdLabel?: string;
  polarity?: 'higher-is-better' | 'lower-is-better';
  accent?: 'default' | 'magenta' | 'cyan' | 'green';
  badgeTag?: string;
  extraPill?: { text: string; className?: string; title?: string };
  progressPct?: number | null;
  progressLabel?: string;
}

function getBadgeClass(status: 'success' | 'danger' | 'info') {
  if (status === 'success') return 'cla-badge-success';
  if (status === 'danger') return 'cla-badge-danger';
  return 'cla-badge-info';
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
  ytdDeltaPp,
  ytdLabel = 'vs Dic 25',
  polarity = 'higher-is-better',
  accent = 'default',
  badgeTag,
  extraPill,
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
  const primaryStatus = getKpiDeltaStatus(primaryDelta, polarity);
  const badgeClass = getBadgeClass(primaryStatus);

  const ytdMetric = ytdPct !== undefined ? ytdPct : ytdDeltaPp;
  const ytdStatus = getKpiDeltaStatus(ytdMetric, polarity);
  const ytdBadgeClass = getBadgeClass(ytdStatus);

  const Icon =
    primaryDelta === null || primaryDelta === undefined || Math.abs(primaryDelta) < 0.005
      ? Minus
      : primaryDelta > 0
        ? TrendingUp
        : TrendingDown;

  const YtdIcon =
    ytdMetric === null || ytdMetric === undefined || Math.abs(ytdMetric) < 0.005
      ? Minus
      : ytdMetric > 0
        ? TrendingUp
        : TrendingDown;

  return (
    <div className={`cla-kpi-card ${accentClass} p-4 flex flex-col justify-between gap-2.5 min-w-0`}>
      <div className="flex items-start justify-between gap-2 min-w-0">
        <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--cla-text-muted)] leading-snug break-words">
          {label}
        </span>
        {badgeTag && (
          <span className="cla-badge cla-badge-info shrink-0 text-[10px] whitespace-nowrap">
            {badgeTag}
          </span>
        )}
      </div>

      <div className="min-w-0">
        <div className="text-2xl font-extrabold cla-tabular text-[var(--cla-text-heading)] tracking-tight leading-tight truncate">
          {value}
        </div>
        {sublabel && (
          <p className="text-xs text-[var(--cla-text-muted)] mt-1 leading-snug">{sublabel}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        {yoyPct !== undefined && (
          <span className={`cla-badge whitespace-nowrap ${badgeClass}`}>
            <Icon className="w-3 h-3 shrink-0" />
            <span>
              {formatPercent(yoyPct, 1, true)} {yoyLabel}
            </span>
          </span>
        )}
        {yoyPct === undefined && deltaPp !== undefined && (
          <span className={`cla-badge whitespace-nowrap ${badgeClass}`}>
            <Icon className="w-3 h-3 shrink-0" />
            <span>
              {formatPP(deltaPp, 2)} {deltaPpLabel}
            </span>
          </span>
        )}

        {ytdPct !== undefined && ytdPct !== null && (
          <span className={`cla-badge whitespace-nowrap ${ytdBadgeClass}`}>
            <YtdIcon className="w-3 h-3 shrink-0" />
            <span>
              {formatPercent(ytdPct, 1, true)} {ytdLabel}
            </span>
          </span>
        )}

        {ytdPct === undefined && ytdDeltaPp !== undefined && ytdDeltaPp !== null && (
          <span className={`cla-badge whitespace-nowrap ${ytdBadgeClass}`}>
            <YtdIcon className="w-3 h-3 shrink-0" />
            <span>
              {formatPP(ytdDeltaPp, 2)} {ytdLabel}
            </span>
          </span>
        )}

        {momPct !== undefined && momPct !== null && (
          <span className="text-[11px] whitespace-nowrap cla-tabular text-[var(--cla-text-muted)] px-1.5 py-0.5 rounded bg-[var(--cla-bg)] border border-[var(--cla-border)]">
            MoM <strong className="text-[var(--cla-text)]">{formatPercent(momPct, 1, true)}</strong>
          </span>
        )}

        {extraPill && (
          <span
            title={extraPill.title}
            className={`cla-badge whitespace-nowrap text-[11px] ${extraPill.className ?? 'cla-badge-info'}`}
          >
            {extraPill.text}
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
