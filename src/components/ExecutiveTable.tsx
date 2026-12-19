'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Columns3,
  Copy,
  Download,
  Search,
} from 'lucide-react';
import { copyTableAsTsv, exportToCsv } from '@/lib/format';

export interface TableColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  /** Si es true, la columna se oculta en Vista Compacta para evitar scroll horizontal a 1280px */
  optional?: boolean;
  sortValue?: (row: T) => number | string | null;
  render: (row: T) => React.ReactNode;
  csvValue?: (row: T) => string | number | null | undefined;
  footerRender?: (rows: T[]) => React.ReactNode;
}

interface ExecutiveTableProps<T> {
  title: string;
  subtitle?: string;
  rows: T[];
  columns: TableColumn<T>[];
  rowKey: (row: T, index: number) => string;
  searchKeys?: (row: T) => string;
  defaultSortKey?: string;
  defaultSortDir?: 'asc' | 'desc';
  highlightRow?: (row: T) => boolean;
  csvFilename: string;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  maxHeightClass?: string;
  defaultCompact?: boolean;
}

export function ExecutiveTable<T>({
  title,
  subtitle,
  rows,
  columns,
  rowKey,
  searchKeys,
  defaultSortKey,
  defaultSortDir = 'desc',
  highlightRow,
  csvFilename,
  onRowClick,
  emptyMessage = 'No se encontraron registros con los filtros actuales.',
  maxHeightClass = 'max-h-[460px]',
  defaultCompact = true,
}: ExecutiveTableProps<T>) {
  const hasOptionalColumns = useMemo(() => columns.some((c) => c.optional), [columns]);
  const [compactView, setCompactView] = useState(defaultCompact && hasOptionalColumns);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey ?? null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(defaultSortDir);
  const [copied, setCopied] = useState(false);

  const visibleColumns = useMemo(() => {
    if (!hasOptionalColumns || !compactView) return columns;
    return columns.filter((c) => !c.optional);
  }, [columns, hasOptionalColumns, compactView]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !searchKeys) return rows;
    return rows.filter((r) => searchKeys(r).toLowerCase().includes(q));
  }, [rows, search, searchKeys]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filtered;
    const getter = col.sortValue;
    return [...filtered].sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      return sortDir === 'asc'
        ? String(va).localeCompare(String(vb), 'es')
        : String(vb).localeCompare(String(va), 'es');
    });
  }, [filtered, sortKey, sortDir, columns]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const buildExportMatrix = () => {
    const headers = columns.map((c) => c.label);
    const dataRows = sorted.map((row) =>
      columns.map((c) => {
        if (c.csvValue) return c.csvValue(row);
        if (c.sortValue) return c.sortValue(row);
        return '';
      })
    );
    return { headers, dataRows };
  };

  const handleExport = () => {
    const { headers, dataRows } = buildExportMatrix();
    exportToCsv(csvFilename, headers, dataRows);
  };

  const handleCopyTsv = async () => {
    const { headers, dataRows } = buildExportMatrix();
    const ok = await copyTableAsTsv(headers, dataRows);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const hasFooter = visibleColumns.some((c) => Boolean(c.footerRender));

  return (
    <div className="cla-card overflow-hidden">
      <div className="p-4 border-b border-[var(--cla-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">{title}</h3>
          {subtitle && <p className="text-xs text-[var(--cla-text-muted)] mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {searchKeys && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cla-text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] text-[var(--cla-text)] focus:outline-none focus:ring-2 focus:ring-[var(--cla-blue)] w-40 sm:w-48"
              />
            </div>
          )}

          {hasOptionalColumns && (
            <button
              type="button"
              onClick={() => setCompactView((v) => !v)}
              title={
                compactView
                  ? `Mostrar todas las columnas (${columns.length})`
                  : `Cambiar a vista compacta (${columns.filter((c) => !c.optional).length} cols.)`
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                !compactView
                  ? 'bg-[var(--cla-info-bg)] border-[var(--cla-cyan)] text-[var(--cla-info-text)]'
                  : 'bg-[var(--cla-bg)] border-[var(--cla-border-strong)] text-[var(--cla-text-secondary)] hover:border-[var(--cla-blue)]'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>{compactView ? `+ Cols (${columns.length})` : 'Compacta'}</span>
            </button>
          )}

          <span className="text-xs cla-tabular text-[var(--cla-text-muted)] px-2 py-1 rounded bg-[var(--cla-bg)] border border-[var(--cla-border)] whitespace-nowrap">
            {sorted.length} {sorted.length === 1 ? 'registro' : 'registros'}
          </span>

          <button
            type="button"
            onClick={handleCopyTsv}
            title="Copiar tabla para pegar en Excel o Google Sheets"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] hover:border-[var(--cla-blue)] text-xs font-semibold text-[var(--cla-text-secondary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[var(--cla-green)]" />
                <span className="text-[var(--cla-green)]">Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Copiar</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExport}
            className="cla-btn-success inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      <div className={`overflow-auto ${maxHeightClass}`}>
        <table className="cla-table">
          <thead className="sticky top-0 z-20">
            <tr>
              {visibleColumns.map((col, colIdx) => {
                const sortable = Boolean(col.sortValue);
                const isActive = sortKey === col.key;
                const alignClass =
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                      ? 'text-center'
                      : 'text-left';
                const stickyHeadClass =
                  colIdx === 0
                    ? 'sticky left-0 z-30 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.22)]'
                    : '';

                return (
                  <th
                    key={col.key}
                    onClick={sortable ? () => toggleSort(col.key) : undefined}
                    className={`${alignClass} ${stickyHeadClass} ${sortable ? 'cursor-pointer hover:brightness-110' : ''}`}
                  >
                    <span
                      className={`inline-flex items-center gap-1 ${
                        col.align === 'right'
                          ? 'justify-end'
                          : col.align === 'center'
                            ? 'justify-center'
                            : 'justify-start'
                      }`}
                    >
                      <span>{col.label}</span>
                      {sortable &&
                        (isActive ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-55" />
                        ))}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleColumns.length}
                  className="text-center py-8 text-xs text-[var(--cla-text-muted)]"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              sorted.map((row, idx) => {
                const isHighlighted = highlightRow ? highlightRow(row) : false;
                const stickyBgClass = isHighlighted
                  ? 'bg-[var(--cla-surface)]'
                  : idx % 2 === 1
                    ? 'bg-[var(--cla-surface)]'
                    : 'bg-[var(--cla-surface)]';

                return (
                  <tr
                    key={rowKey(row, idx)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`${onRowClick ? 'cursor-pointer' : ''} ${
                      isHighlighted
                        ? '!bg-[var(--cla-info-bg)] font-semibold ring-1 ring-inset ring-[var(--cla-cyan)]'
                        : ''
                    }`}
                  >
                    {visibleColumns.map((col, colIdx) => {
                      const alignClass =
                        col.align === 'right'
                          ? 'text-right cla-tabular whitespace-nowrap'
                          : col.align === 'center'
                            ? 'text-center whitespace-nowrap'
                            : 'text-left';
                      const stickyCellClass =
                        colIdx === 0
                          ? `sticky left-0 z-10 ${stickyBgClass} shadow-[2px_0_6px_-3px_rgba(0,52,98,0.18)]`
                          : '';
                      return (
                        <td key={col.key} className={`${alignClass} ${stickyCellClass}`}>
                          {col.render(row)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>

          {hasFooter && sorted.length > 0 && (
            <tfoot className="sticky bottom-0 z-20">
              <tr>
                {visibleColumns.map((col, colIdx) => {
                  const alignClass =
                    col.align === 'right'
                      ? 'text-right cla-tabular whitespace-nowrap'
                      : col.align === 'center'
                        ? 'text-center whitespace-nowrap'
                        : 'text-left';
                  const stickyFootClass =
                    colIdx === 0
                      ? 'sticky left-0 z-30 shadow-[2px_0_6px_-3px_rgba(0,52,98,0.2)]'
                      : '';
                  return (
                    <td key={col.key} className={`${alignClass} ${stickyFootClass}`}>
                      {col.footerRender ? col.footerRender(sorted) : ''}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
