'use client';

import React, { useEffect } from 'react';
import { BookOpen, Info, ShieldAlert, X } from 'lucide-react';
import { CompositionEvent } from '@/lib/analytics';
import { formatPeriodoLong } from '@/lib/format';

interface MethodologyModalProps {
  open: boolean;
  onClose: () => void;
  activePeriodoKey: number;
  ytdBaseLabel: string;
  compositionEvents: CompositionEvent[];
}

const METRICS_GLOSSARY = [
  {
    name: 'Saldo Promedio por Oficina',
    formula: 'Créditos Directos ÷ N° de Oficinas operativas',
    note: 'Mide la escala promedio de cartera gestionada por agencia en el alcance seleccionado.',
  },
  {
    name: 'Índice HHI y CR3',
    formula: 'HHI = Σ (Share %)² · CR3 = Suma de cuota de las 3 mayores entidades',
    note: 'Escala 0–10,000. <1,500: mercado competitivo; 1,500–2,500: moderadamente concentrado; >2,500: altamente concentrado.',
  },
  {
    name: 'Momentum (3M anualizado vs YoY)',
    formula: '[(Saldo_t / Saldo_{t-3})⁴ − 1] × 100 − YoY 12M %',
    note: 'Positivo (+ pp) indica aceleración reciente por encima del ritmo anual; negativo (− pp) indica desaceleración.',
  },
  {
    name: 'Atribución al Crecimiento (pp)',
    formula: '(Saldo Actual − Saldo Base) ÷ Saldo Base del Segmento/Sistema × 100',
    note: 'Mide cuántos puntos porcentuales del crecimiento agregado explica cada entidad.',
  },
  {
    name: 'Same-Office (Mismas Oficinas)',
    formula: 'Crecimiento en oficinas (Codigo_Oficina) activas tanto en periodo base como actual',
    note: 'Separa el crecimiento orgánico de agencias maduras del impacto por aperturas netas y cierres de red.',
  },
  {
    name: 'Ratio CASA (%)',
    formula: '(Depósitos Vista + Depósitos Ahorro) ÷ Total Depósitos × 100',
    note: 'Proporción de fondeo transaccional y de menor costo frente a depósitos a plazo.',
  },
  {
    name: 'Ratio LDR (Total, MN y ME)',
    formula: 'Créditos Directos ÷ Depósitos Totales × 100 (calculado también por moneda)',
    note: 'Valores >100% implican uso de fuentes complementarias (adeudados/patrimonio). Separar MN y ME detecta tensiones de liquidez por moneda.',
  },
  {
    name: 'Descalce Cambiario (Gap ME)',
    formula: 'Dolarización de Créditos (%) − Dolarización de Depósitos (%)',
    note: 'Mide la brecha estructural en moneda extranjera en puntos porcentuales.',
  },
  {
    name: 'Crecimiento Orgánico (Same-Entity)',
    formula: 'Variación del segmento considerando únicamente entidades presentes en ambos cortes',
    note: 'Aísla distorsiones por cambios de licencia (ej. Financiera → Banco) o salidas del sistema.',
  },
  {
    name: 'Radar White-Space (Plazas sin Presencia)',
    formula: 'Plazas (departamentos, provincias o distritos) con volumen donde la entidad foco tiene 0 oficinas',
    note: 'Prioriza oportunidades territoriales contrastando volumen de mercado, crecimiento y presencia de pares.',
  },
];

export function MethodologyModal({
  open,
  onClose,
  activePeriodoKey,
  ytdBaseLabel,
  compositionEvents,
}: MethodologyModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Metodología, Glosario y Notas de Datos SBS"
    >
      <div
        className="cla-card max-w-3xl w-full max-h-[86vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[var(--cla-border)] flex items-center justify-between bg-[var(--cla-navy)] text-white">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-[#00C8FF]" />
            <div>
              <h2 className="text-sm font-extrabold">Metodología, Glosario y Notas SBS</h2>
              <p className="text-[11px] text-sky-100/90">
                Corte activo: {formatPeriodoLong(activePeriodoKey)} · Base anual: {ytdBaseLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar metodología"
            className="p-1.5 rounded-md hover:bg-white/15 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* Fuente y unidades */}
          <div className="p-3.5 rounded-lg bg-[var(--cla-info-bg)] border border-[var(--cla-cyan)]/40 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[var(--cla-text-heading)]">
              <Info className="w-4 h-4 text-[var(--cla-blue)]" />
              <span>Fuente Oficial y Unidades</span>
            </div>
            <p className="text-[var(--cla-text-secondary)] leading-relaxed">
              Información oficial publicada por la <strong>SBS (Superintendencia de Banca, Seguros y AFP)</strong> a
              nivel de oficina (<code>Codigo_Oficina</code>) y ubicación geográfica (Departamento, Provincia, Distrito).
              Los reportes originales se expresan en <strong>miles de Soles (S/ 000)</strong> y el dashboard los
              convierte automáticamente a Soles completos (abreviados en K / M / MM para miles, millones y miles de millones en tarjetas y ejes). Los nombres con
              variaciones tipográficas SBS (ej. <code>ICBC PERU BANK S,A,</code> o <code>INFINANCE XP*</code>) se
              normalizan en las vistas SQL para asegurar continuidad histórica.
            </p>
          </div>

          {/* Corporate / Composition Events */}
          {compositionEvents.length > 0 && (
            <div className="p-3.5 rounded-lg bg-[var(--cla-warning-bg)] border border-[var(--cla-amber)]/40 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-[var(--cla-warning-text)]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Eventos de Composición Detectados ({ytdBaseLabel} → {formatPeriodoLong(activePeriodoKey)})</span>
              </div>
              <p className="text-[var(--cla-text-secondary)] leading-relaxed">
                Los siguientes cambios de licencia, fusiones o salidas de entidades afectan el crecimiento reportado del
                segmento. Por ello el dashboard ofrece también el <strong>Crecimiento Orgánico (Same-Entity)</strong>:
              </p>
              <div className="space-y-1.5">
                {compositionEvents.map((ev) => (
                  <div
                    key={ev.tipo_institucion}
                    className="flex flex-wrap items-center gap-2 text-[11px] bg-[var(--cla-surface)] px-2.5 py-1.5 rounded border border-[var(--cla-border)]"
                  >
                    <span className="font-bold text-[var(--cla-text-heading)]">{ev.tipo_institucion}:</span>
                    {ev.entered.length > 0 && (
                      <span className="text-[var(--cla-success-text)] font-medium">
                        + Ingresan: {ev.entered.join(', ')}
                      </span>
                    )}
                    {ev.exited.length > 0 && (
                      <span className="text-[var(--cla-danger-text)] font-medium">
                        − Salen / cambian licencia: {ev.exited.join(', ')}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Glossary */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--cla-text-heading)] mb-2.5">
              Diccionario de Indicadores Financieros
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {METRICS_GLOSSARY.map((item) => (
                <div
                  key={item.name}
                  className="p-3 rounded-lg bg-[var(--cla-bg)] border border-[var(--cla-border)] space-y-1"
                >
                  <div className="font-bold text-[var(--cla-text-heading)]">{item.name}</div>
                  <div className="text-[11px] font-mono text-[var(--cla-blue)] bg-[var(--cla-surface)] px-2 py-1 rounded border border-[var(--cla-border)]">
                    {item.formula}
                  </div>
                  <p className="text-[11px] text-[var(--cla-text-muted)] leading-snug">{item.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
