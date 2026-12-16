import React from 'react';
import { getNacionalEntidadPeriodo, getSbsCatalog } from '@/lib/supabase';
import { DashboardClient } from '@/components/DashboardClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  try {
    const [catalog, nacionalRows] = await Promise.all([
      getSbsCatalog(),
      getNacionalEntidadPeriodo(),
    ]);

    return <DashboardClient catalog={catalog} nacionalRows={nacionalRows} />;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido conectando a Supabase';
    return (
      <div className="min-h-screen bg-[var(--cla-bg)] flex items-center justify-center p-6">
        <div className="cla-card max-w-xl w-full p-6 border-t-4 border-[var(--cla-magenta)] space-y-3">
          <div className="flex items-center gap-3">
            <img src="/img/cla-logo.png" alt="Los Andes" className="h-9 w-auto" />
            <div>
              <h1 className="text-base font-extrabold text-[var(--cla-navy)]">
                Error de Conexión con Supabase
              </h1>
              <p className="text-xs text-[var(--cla-text-muted)]">
                Dashboard del Sistema Financiero Peruano · Formato CLA
              </p>
            </div>
          </div>

          <p className="text-xs text-[var(--cla-text)] bg-[var(--cla-danger-bg)] text-[var(--cla-danger-text)] p-3 rounded-md font-mono break-all">
            {message}
          </p>

          <div className="text-xs text-[var(--cla-text-secondary)] space-y-1.5 pt-1">
            <p className="font-semibold text-[var(--cla-text-heading)]">Verificaciones rápidas:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Confirma que <code className="font-mono">SUPABASE_URL</code> y{' '}
                <code className="font-mono">SUPABASE_KEY</code> estén configuradas en{' '}
                <code className="font-mono">.env.local</code> (o en Environment Variables de Vercel).
              </li>
              <li>
                Confirma haber ejecutado{' '}
                <code className="font-mono">supabase/migrations/001_dashboard_views.sql</code> en el
                SQL Editor de Supabase.
              </li>
            </ul>
          </div>
        </div>
      </div>
    );
  }
}
