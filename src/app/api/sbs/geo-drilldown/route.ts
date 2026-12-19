import { NextRequest, NextResponse } from 'next/server';
import { getGeoDrilldownRows } from '@/lib/supabase';
import { getComparisonPeriodKeys } from '@/lib/analytics';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const pkRaw = req.nextUrl.searchParams.get('periodoKey');
  const departamento = req.nextUrl.searchParams.get('departamento');
  const tipoInstitucion = req.nextUrl.searchParams.get('tipoInstitucion') || 'ALL';
  const periodoKey = Number(pkRaw);

  if (!pkRaw || !Number.isInteger(periodoKey) || !departamento) {
    return NextResponse.json({ error: 'periodoKey y departamento son requeridos' }, { status: 400 });
  }

  try {
    const { prevYearKey, ytdBaseKey } = getComparisonPeriodKeys(periodoKey);
    const rows = await getGeoDrilldownRows({
      periodoKeys: [periodoKey, prevYearKey, ytdBaseKey],
      departamento,
      tipoInstitucion,
    });
    return NextResponse.json({
      periodoKey,
      prevYearKey,
      ytdBaseKey,
      departamento,
      rows,
    });
  } catch (err) {
    console.error('[API /sbs/geo-drilldown]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error consultando drill-down geográfico' },
      { status: 500 }
    );
  }
}
