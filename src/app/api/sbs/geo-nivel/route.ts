import { NextRequest, NextResponse } from 'next/server';
import { getGeoDetalleForPeriods } from '@/lib/supabase';
import { computeGeoLevelSummary, getComparisonPeriodKeys } from '@/lib/analytics';
import { GeoNivelApiPayload, MonedaFilter } from '@/types/sbs';

export const dynamic = 'force-dynamic';

const VALID_MONEDAS: Set<MonedaFilter> = new Set(['TOTAL', 'MN', 'ME']);

export async function GET(req: NextRequest) {
  const pkRaw = req.nextUrl.searchParams.get('periodoKey');
  const tipoInstitucion = req.nextUrl.searchParams.get('tipoInstitucion') || 'ALL';
  const entidadFoco = req.nextUrl.searchParams.get('entidadFoco') || '';
  const monedaRaw = (req.nextUrl.searchParams.get('moneda') || 'TOTAL') as MonedaFilter;
  const moneda: MonedaFilter = VALID_MONEDAS.has(monedaRaw) ? monedaRaw : 'TOTAL';
  const periodoKey = Number(pkRaw);

  if (!pkRaw || !Number.isInteger(periodoKey) || periodoKey < 199001) {
    return NextResponse.json({ error: 'periodoKey inválido' }, { status: 400 });
  }

  try {
    const { prevYearKey, ytdBaseKey } = getComparisonPeriodKeys(periodoKey);
    const rows = await getGeoDetalleForPeriods([periodoKey, prevYearKey, ytdBaseKey]);

    const provincias = computeGeoLevelSummary(rows, {
      nivel: 'provincia',
      periodoKey,
      prevYearKey,
      ytdBaseKey,
      tipoInstitucion,
      entidadFoco,
      moneda,
    });

    const distritos = computeGeoLevelSummary(rows, {
      nivel: 'distrito',
      periodoKey,
      prevYearKey,
      ytdBaseKey,
      tipoInstitucion,
      entidadFoco,
      moneda,
    });

    const payload: GeoNivelApiPayload = {
      periodoKey,
      prevYearKey,
      ytdBaseKey,
      tipoInstitucion,
      entidadFoco,
      moneda,
      provincias,
      distritos,
    };

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch (err) {
    console.error('[API /sbs/geo-nivel]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error consultando resumen geográfico multinivel' },
      { status: 500 }
    );
  }
}
