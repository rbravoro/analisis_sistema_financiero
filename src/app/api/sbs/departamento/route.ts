import { NextRequest, NextResponse } from 'next/server';
import { getEntidadPeriodoByDepartamento } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const departamento = req.nextUrl.searchParams.get('departamento');
  if (!departamento || departamento === 'ALL') {
    return NextResponse.json({ error: 'Parámetro departamento requerido' }, { status: 400 });
  }
  try {
    const rows = await getEntidadPeriodoByDepartamento(departamento);
    return NextResponse.json({ departamento, rows });
  } catch (err) {
    console.error('[API /sbs/departamento]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error consultando departamento' },
      { status: 500 }
    );
  }
}
