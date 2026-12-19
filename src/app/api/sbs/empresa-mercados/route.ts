import { NextRequest, NextResponse } from 'next/server';
import {
  getEmpresaMercadosAgregados,
  getEmpresaSameOfficeDecomposition,
} from '@/lib/supabase';
import { getComparisonPeriodKeys } from '@/lib/analytics';
import { MarketLevel } from '@/types/sbs';

export const dynamic = 'force-dynamic';

const VALID_LEVELS: Set<MarketLevel> = new Set(['departamento', 'provincia', 'distrito']);

export async function GET(req: NextRequest) {
  const empresa = req.nextUrl.searchParams.get('empresa')?.trim();
  const pkRaw = req.nextUrl.searchParams.get('periodoKey');
  const nivelRaw = (req.nextUrl.searchParams.get('nivel') || 'departamento') as MarketLevel;
  const departamento = req.nextUrl.searchParams.get('departamento') || 'ALL';
  const periodoKey = Number(pkRaw);

  if (!empresa) {
    return NextResponse.json({ error: 'Parámetro empresa requerido' }, { status: 400 });
  }
  if (!pkRaw || !Number.isInteger(periodoKey) || periodoKey < 199001) {
    return NextResponse.json({ error: 'periodoKey inválido' }, { status: 400 });
  }
  const nivel: MarketLevel = VALID_LEVELS.has(nivelRaw) ? nivelRaw : 'departamento';

  try {
    const { prevYearKey, ytdBaseKey } = getComparisonPeriodKeys(periodoKey);
    const [payload, sameOfficeYtd, sameOfficeYoy] = await Promise.all([
      getEmpresaMercadosAgregados({
        empresa,
        periodoKey,
        ytdBaseKey,
        prevYearKey,
        nivel,
        departamento,
      }),
      getEmpresaSameOfficeDecomposition({
        empresa,
        periodoKey,
        baseKey: ytdBaseKey,
        departamento,
      }).catch(() => null),
      getEmpresaSameOfficeDecomposition({
        empresa,
        periodoKey,
        baseKey: prevYearKey,
        departamento,
      }).catch(() => null),
    ]);

    return NextResponse.json({
      ...payload,
      sameOffice: {
        ytd: sameOfficeYtd,
        yoy: sameOfficeYoy,
      },
    });
  } catch (err) {
    console.error('[API /sbs/empresa-mercados]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error consultando mercados de la empresa' },
      { status: 500 }
    );
  }
}
