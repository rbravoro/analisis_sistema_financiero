'use client';

import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/format';

export interface TableColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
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
}: ExecutiveTableProps<T>) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey ?? null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(defaultSortDir);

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

  const handleExport = () => {
    const headers = columns.map((c) => c.label);
    const csvRows = sorted.map((row) =>
      columns.map((c) => {
        if (c.csvValue) return c.csvValue(row);
        if (c.sortValue) return c.sortValue(row);
        return '';
      })
    );
    exportToCsv(csvFilename, headers, csvRows);
  };

  const hasFooter = columns.some((c) => Boolean(c.footerRender));

  return (
    <div className="cla-card overflow-hidden">
      <div className="p-4 border-b border-[var(--cla-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--cla-text-heading)]">{title}</h3>
          {subtitle && <p className="text-xs text-[var(--cla-text-muted)] mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {searchKeys && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cla-text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-[var(--cla-border-strong)] bg-[var(--cla-bg)] text-[var(--cla-text)] focus:outline-none focus:ring-2 focus:ring-[var(--cla-blue)] w-44 sm:w-52"
              />
            </div>
          )}

          <span className="text-xs cla-tabular text-[var(--cla-text-muted)] px-2 py-1 rounded bg-[var(--cla-bg)] border border-[var(--cla-border)]">
            {sorted.length} {sorted.length === 1 ? 'registro' : 'registros'}
          </span>

          <button
            type="button"
            onClick={handleExport}
            className="cla-btn-success inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      <div className={`overflow-auto ${maxHeightClass}`}>
        <table className="cla-table">
          <thead className="sticky top-0 z-10">
            <tr>
              {columns.map((col) => {
                const sortable = Boolean(col.sortValue);
                const isActive = sortKey === col.key;
                const alignClass =
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                      ? 'text-center'
                      : 'text-left';

                return (
                  <th
                    key={col.key}
                    onClick={sortable ? () => toggleSort(col.key) : undefined}
                    className={`${alignClass} ${sortable ? 'cursor-pointer hover:brightness-110' : ''}`}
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
                  colSpan={columns.length}
                  className="text-center py-8 text-xs text-[var(--cla-text-muted)]"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              sorted.map((row, idx) => {
                const isHighlighted = highlightRow ? highlightRow(row) : false;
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
                    {columns.map((col) => {
                      const alignClass =
                        col.align === 'right'
                          ? 'text-right cla-tabular'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left';
                      return (
                        <td key={col.key} className={alignClass}>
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
            <tfoot className="sticky bottom-0 z-10">
              <tr>
                {columns.map((col) => {
                  const alignClass =
                    col.align === 'right'
                      ? 'text-right cla-tabular'
                      : col.align === 'center'
                        ? 'text-center'
                        : 'text-left';
                  return (
                    <td key={col.key} className={alignClass}>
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
