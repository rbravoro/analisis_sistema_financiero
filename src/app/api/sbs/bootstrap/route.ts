import { NextResponse } from 'next/server';
import { getNacionalEntidadPeriodo, getSbsCatalog } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [catalog, nacionalRows] = await Promise.all([
      getSbsCatalog(),
      getNacionalEntidadPeriodo(),
    ]);
    return NextResponse.json({ catalog, nacionalRows });
  } catch (err) {
    console.error('[API /sbs/bootstrap]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error consultando Supabase' },
      { status: 500 }
    );
  }
}
