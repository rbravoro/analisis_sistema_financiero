import { NextRequest, NextResponse } from 'next/server';
import { getDepartamentosSummaryForPeriods } from '@/lib/supabase';
import { getComparisonPeriodKeys } from '@/lib/analytics';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const pkRaw = req.nextUrl.searchParams.get('periodoKey');
  const periodoKey = Number(pkRaw);
  if (!pkRaw || !Number.isInteger(periodoKey) || periodoKey < 199001) {
    return NextResponse.json({ error: 'periodoKey inválido' }, { status: 400 });
  }

  try {
    const { prevMonthKey, prevYearKey, ytdBaseKey } = getComparisonPeriodKeys(periodoKey);
    const keys = [periodoKey, prevMonthKey, prevYearKey, ytdBaseKey].filter(
      (k): k is number => typeof k === 'number'
    );
    const rows = await getDepartamentosSummaryForPeriods(keys);
    return NextResponse.json({
      periodoKey,
      prevMonthKey,
      prevYearKey,
      ytdBaseKey,
      rows,
    });
  } catch (err) {
    console.error('[API /sbs/geo-summary]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error consultando resumen geográfico' },
      { status: 500 }
    );
  }
}
