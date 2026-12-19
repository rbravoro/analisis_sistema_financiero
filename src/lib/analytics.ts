import {
  AnalysisMetric,
  DashboardFilters,
  EmpresaMercadosPayload,
  EntityComputedRow,
  GrowthBase,
  MarketReference,
  MonedaFilter,
  MultiCurrencyAmount,
  RangoHistorico,
  SbsEntidadDeptoRow,
  SbsEntidadPeriodoRow,
} from '@/types/sbs';
import { calcGrowthPct, formatPeriodoShort } from '@/lib/format';

export function getComparisonPeriodKeys(periodoKey: number) {
  const year = Math.floor(periodoKey / 100);
  const month = periodoKey % 100;

  const prevMonthKey = month === 1 ? (year - 1) * 100 + 12 : year * 100 + (month - 1);
  const prevYearKey = (year - 1) * 100 + month;
  const ytdBaseKey = (year - 1) * 100 + 12;

  return { prevMonthKey, prevYearKey, ytdBaseKey };
}

export function getCreditosByMoneda(
  r: Pick<SbsEntidadPeriodoRow, 'total_creditos_directos' | 'creditos_directos_mn' | 'creditos_directos_me'>,
  moneda: MonedaFilter
): number {
  if (moneda === 'MN') return r.creditos_directos_mn;
  if (moneda === 'ME') return r.creditos_directos_me;
  return r.total_creditos_directos;
}

export function getDepositosByMoneda(
  r: Pick<SbsEntidadPeriodoRow, 'total_depositos' | 'total_depositos_mn' | 'total_depositos_me'>,
  moneda: MonedaFilter
): number {
  if (moneda === 'MN') return r.total_depositos_mn;
  if (moneda === 'ME') return r.total_depositos_me;
  return r.total_depositos;
}

export function getDepositPartsByMoneda(r: SbsEntidadPeriodoRow, moneda: MonedaFilter) {
  if (moneda === 'MN') {
    return {
      vista: r.depositos_vista_mn,
      ahorro: r.depositos_ahorro_mn,
      plazo: r.depositos_plazo_mn,
    };
  }
  if (moneda === 'ME') {
    return {
      vista: r.depositos_vista_me,
      ahorro: r.depositos_ahorro_me,
      plazo: r.depositos_plazo_me,
    };
  }
  return {
    vista: r.depositos_vista_total,
    ahorro: r.depositos_ahorro_total,
    plazo: r.depositos_plazo_total,
  };
}

export function slicePeriodKeys(allSortedAsc: number[], endKey: number, rango: RangoHistorico): number[] {
  const upTo = allSortedAsc.filter((k) => k <= endKey);
  if (rango === 'ALL') return upTo;
  const count = rango === '6M' ? 6 : rango === '12M' ? 12 : 18;
  return upTo.slice(-count);
}

export function getEffectivePeers(
  rows: SbsEntidadPeriodoRow[],
  entidadFoco: string,
  customPeers: string[]
): { focusSegment: string | null; peerSet: Set<string> } {
  const focusRow = rows.find((r) => r.empresa === entidadFoco);
  const focusSegment = focusRow?.tipo_institucion ?? null;

  if (customPeers.length > 0) {
    return { focusSegment, peerSet: new Set(customPeers.filter((p) => p !== entidadFoco)) };
  }

  // Default: all entities in the same Tipo_Institucion (e.g. CRACs for CRAC LOS ANDES)
  const peers = new Set<string>();
  if (focusSegment) {
    for (const r of rows) {
      if (r.tipo_institucion === focusSegment && r.empresa !== entidadFoco) {
        peers.add(r.empresa);
      }
    }
  }
  return { focusSegment, peerSet: peers };
}

export interface SegmentBreakdownItem {
  tipo_institucion: string;
  creditos: number;
  depositos: number;
  shareCreditos: number;
  shareDepositos: number;
  creditosYoy: number | null;
  creditosYtd: number | null;
  creditosMom: number | null;
  depositosYoy: number | null;
  depositosYtd: number | null;
  depositosMom: number | null;
  oficinas: number;
  creditosPorOficina: number | null;
  dolarizacionCreditos: number;
  dolarizacionDepositos: number;
  vistaPct: number;
  ahorroPct: number;
  plazoPct: number;
  ldr: number | null;
  numEntidades: number;
  entities: EntityComputedRow[];
}

export interface ComputedDashboardData {
  activePeriodoKey: number;
  prevMonthKey: number;
  prevYearKey: number;
  ytdBaseKey: number;
  ytdBaseLabel: string;
  hasYoY: boolean;
  hasMoM: boolean;
  hasYTD: boolean;
  focusSegment: string | null;
  peerList: string[];

  // Scope (filtered by Tipo_Institucion & Departamento & Moneda)
  scopeKpis: {
    creditos: number;
    creditosYoy: number | null;
    creditosMom: number | null;
    creditosYtd: number | null;
    depositos: number;
    depositosYoy: number | null;
    depositosMom: number | null;
    depositosYtd: number | null;
    oficinas: number;
    oficinasYoy: number | null;
    oficinasYtd: number | null;
    creditosPorOficina: number | null;
    creditosPorOficinaYoy: number | null;
    creditosPorOficinaYtd: number | null;
    dolarizacionCreditos: number;
    dolarizacionCreditosDeltaPp: number | null;
    dolarizacionCreditosYtdDeltaPp: number | null;
    dolarizacionDepositos: number;
    dolarizacionDepositosDeltaPp: number | null;
    dolarizacionDepositosYtdDeltaPp: number | null;
    ldr: number | null;
    ldrDeltaPp: number | null;
    ldrYtdDeltaPp: number | null;
    numEntidades: number;
  };

  // Focus Entity KPIs (always computed in active Departamento & Moneda, even if Tipo_Institucion filters elsewhere)
  focusKpis: {
    present: boolean;
    empresa: string;
    tipo_institucion: string;
    creditos: number;
    creditosYoy: number | null;
    creditosMom: number | null;
    creditosYtd: number | null;
    creditosYtdDelta: number | null;
    depositos: number;
    depositosYoy: number | null;
    depositosMom: number | null;
    depositosYtd: number | null;
    depositosYtdDelta: number | null;
    oficinas: number;
    oficinasYoy: number | null;
    oficinasYtd: number | null;
    oficinasYtdDelta: number | null;
    creditosPorOficina: number | null;
    creditosPorOficinaYtd: number | null;
    depositosPorOficina: number | null;
    shareSegmentoCreditos: number;
    shareSegmentoCreditosDeltaPp: number | null;
    shareSegmentoCreditosYtdDeltaPp: number | null;
    shareSistemaCreditos: number;
    shareSistemaCreditosDeltaPp: number | null;
    shareSistemaCreditosYtdDeltaPp: number | null;
    shareSegmentoDepositos: number;
    shareSegmentoDepositosYtdDeltaPp: number | null;
    shareSistemaDepositos: number;
    shareSistemaDepositosYtdDeltaPp: number | null;
    rankSegmento: number | null;
    totalSegmentoEntities: number;
    rankSistema: number | null;
    totalSistemaEntities: number;
    dolarizacionCreditos: number;
    dolarizacionDepositos: number;
    ldr: number | null;
    vistaPct: number;
    ahorroPct: number;
    plazoPct: number;
  };

  // Time series for charts
  systemTimeSeries: {
    periodoKey: number;
    label: string;
    creditos: number;
    depositos: number;
    creditosYoy: number | null;
    creditosYtd: number | null;
    depositosYoy: number | null;
    depositosYtd: number | null;
    oficinas: number;
    dolarizacionCreditos: number;
    dolarizacionDepositos: number;
    ldr: number | null;
    vista: number;
    ahorro: number;
    plazo: number;
  }[];

  segmentBreakdown: SegmentBreakdownItem[];

  // Indexed Base 100 growth series (Focus vs Peers Avg vs Segment vs System)
  benchmarkTimeSeries: {
    periodoKey: number;
    label: string;
    focusIndex: number | null;
    peersIndex: number | null;
    segmentIndex: number | null;
    systemIndex: number | null;
    focusCreditos: number;
    focusYoy: number | null;
    segmentYoy: number | null;
    systemYoy: number | null;
    focusYtd: number | null;
    peersYtd: number | null;
    segmentYtd: number | null;
    systemYtd: number | null;
    focusShareSeg: number | null;
  }[];

  // All entities in current scope (for tables & rankings)
  entitiesInScope: EntityComputedRow[];
  // Focus + selected peers (for Benchmarking tab charts)
  benchmarkEntities: EntityComputedRow[];
}

export function computeDashboardData(
  allRows: SbsEntidadPeriodoRow[],
  filters: DashboardFilters
): ComputedDashboardData {
  const { periodoKey, rango, tipoInstitucion, entidadFoco, pares, moneda } = filters;
  const { prevMonthKey, prevYearKey, ytdBaseKey } = getComparisonPeriodKeys(periodoKey);
  const ytdBaseLabel = formatPeriodoShort(ytdBaseKey);

  // All distinct sorted period keys in dataset
  const allPeriodKeys = Array.from(new Set(allRows.map((r) => r.periodo_key))).sort((a, b) => a - b);
  const periodSet = new Set(allPeriodKeys);
  const hasYoY = periodSet.has(prevYearKey);
  const hasMoM = periodSet.has(prevMonthKey);
  const hasYTD = periodSet.has(ytdBaseKey);

  // Group all rows by periodoKey (system-wide for active department)
  const byPeriodAll = new Map<number, SbsEntidadPeriodoRow[]>();
  for (const r of allRows) {
    const arr = byPeriodAll.get(r.periodo_key);
    if (arr) arr.push(r);
    else byPeriodAll.set(r.periodo_key, [r]);
  }

  const currentAll = byPeriodAll.get(periodoKey) ?? [];
  const prevMonthAll = byPeriodAll.get(prevMonthKey) ?? [];
  const prevYearAll = byPeriodAll.get(prevYearKey) ?? [];
  const ytdBaseAll = byPeriodAll.get(ytdBaseKey) ?? [];

  const { focusSegment, peerSet } = getEffectivePeers(currentAll.length ? currentAll : allRows, entidadFoco, pares);

  // Helper to aggregate a set of rows
  const aggRows = (rows: SbsEntidadPeriodoRow[]) => {
    let creditos = 0;
    let depositos = 0;
    let vista = 0;
    let ahorro = 0;
    let plazo = 0;
    let oficinas = 0;
    let credME = 0;
    let credTot = 0;
    let depME = 0;
    let depTot = 0;

    for (const r of rows) {
      creditos += getCreditosByMoneda(r, moneda);
      depositos += getDepositosByMoneda(r, moneda);
      const parts = getDepositPartsByMoneda(r, moneda);
      vista += parts.vista;
      ahorro += parts.ahorro;
      plazo += parts.plazo;
      oficinas += r.num_oficinas;
      credME += r.creditos_directos_me;
      credTot += r.total_creditos_directos;
      depME += r.total_depositos_me;
      depTot += r.total_depositos;
    }

    return {
      creditos,
      depositos,
      vista,
      ahorro,
      plazo,
      oficinas,
      dolarizacionCreditos: credTot > 0 ? (credME / credTot) * 100 : 0,
      dolarizacionDepositos: depTot > 0 ? (depME / depTot) * 100 : 0,
      ldr: depositos > 0 ? (creditos / depositos) * 100 : null,
      creditosPorOficina: oficinas > 0 ? creditos / oficinas : null,
      depositosPorOficina: oficinas > 0 ? depositos / oficinas : null,
    };
  };

  // Scope rows (apply Tipo_Institucion filter)
  const filterByScope = (rows: SbsEntidadPeriodoRow[]) =>
    tipoInstitucion === 'ALL' ? rows : rows.filter((r) => r.tipo_institucion === tipoInstitucion);

  const curScope = aggRows(filterByScope(currentAll));
  const pmScope = hasMoM ? aggRows(filterByScope(prevMonthAll)) : null;
  const pyScope = hasYoY ? aggRows(filterByScope(prevYearAll)) : null;
  const ytdScope = hasYTD ? aggRows(filterByScope(ytdBaseAll)) : null;

  const scopeKpis = {
    creditos: curScope.creditos,
    creditosYoy: pyScope ? calcGrowthPct(curScope.creditos, pyScope.creditos) : null,
    creditosMom: pmScope ? calcGrowthPct(curScope.creditos, pmScope.creditos) : null,
    creditosYtd: ytdScope ? calcGrowthPct(curScope.creditos, ytdScope.creditos) : null,
    depositos: curScope.depositos,
    depositosYoy: pyScope ? calcGrowthPct(curScope.depositos, pyScope.depositos) : null,
    depositosMom: pmScope ? calcGrowthPct(curScope.depositos, pmScope.depositos) : null,
    depositosYtd: ytdScope ? calcGrowthPct(curScope.depositos, ytdScope.depositos) : null,
    oficinas: curScope.oficinas,
    oficinasYoy: pyScope ? calcGrowthPct(curScope.oficinas, pyScope.oficinas) : null,
    oficinasYtd: ytdScope ? calcGrowthPct(curScope.oficinas, ytdScope.oficinas) : null,
    creditosPorOficina: curScope.creditosPorOficina,
    creditosPorOficinaYoy:
      pyScope && curScope.creditosPorOficina !== null && pyScope.creditosPorOficina !== null
        ? calcGrowthPct(curScope.creditosPorOficina, pyScope.creditosPorOficina)
        : null,
    creditosPorOficinaYtd:
      ytdScope && curScope.creditosPorOficina !== null && ytdScope.creditosPorOficina !== null
        ? calcGrowthPct(curScope.creditosPorOficina, ytdScope.creditosPorOficina)
        : null,
    dolarizacionCreditos: curScope.dolarizacionCreditos,
    dolarizacionCreditosDeltaPp: pyScope
      ? curScope.dolarizacionCreditos - pyScope.dolarizacionCreditos
      : null,
    dolarizacionCreditosYtdDeltaPp: ytdScope
      ? curScope.dolarizacionCreditos - ytdScope.dolarizacionCreditos
      : null,
    dolarizacionDepositos: curScope.dolarizacionDepositos,
    dolarizacionDepositosDeltaPp: pyScope
      ? curScope.dolarizacionDepositos - pyScope.dolarizacionDepositos
      : null,
    dolarizacionDepositosYtdDeltaPp: ytdScope
      ? curScope.dolarizacionDepositos - ytdScope.dolarizacionDepositos
      : null,
    ldr: curScope.ldr,
    ldrDeltaPp: pyScope && curScope.ldr !== null && pyScope.ldr !== null ? curScope.ldr - pyScope.ldr : null,
    ldrYtdDeltaPp:
      ytdScope && curScope.ldr !== null && ytdScope.ldr !== null ? curScope.ldr - ytdScope.ldr : null,
    numEntidades: filterByScope(currentAll).length,
  };

  // System totals & segment totals for current, prev month, prev year, and YTD base
  const sysCurTot = aggRows(currentAll);
  const sysPyTot = hasYoY ? aggRows(prevYearAll) : null;
  const sysYtdTot = hasYTD ? aggRows(ytdBaseAll) : null;

  const segCurTotals = new Map<string, ReturnType<typeof aggRows>>();
  const segPmTotals = new Map<string, ReturnType<typeof aggRows>>();
  const segPyTotals = new Map<string, ReturnType<typeof aggRows>>();
  const segYtdTotals = new Map<string, ReturnType<typeof aggRows>>();
  const allSegments = Array.from(new Set(currentAll.map((r) => r.tipo_institucion))).sort();

  for (const seg of allSegments) {
    segCurTotals.set(seg, aggRows(currentAll.filter((r) => r.tipo_institucion === seg)));
    if (hasMoM) {
      segPmTotals.set(seg, aggRows(prevMonthAll.filter((r) => r.tipo_institucion === seg)));
    }
    if (hasYoY) {
      segPyTotals.set(seg, aggRows(prevYearAll.filter((r) => r.tipo_institucion === seg)));
    }
    if (hasYTD) {
      segYtdTotals.set(seg, aggRows(ytdBaseAll.filter((r) => r.tipo_institucion === seg)));
    }
  }

  // Maps by empresa for comparison periods
  const mapByEmp = (rows: SbsEntidadPeriodoRow[]) => {
    const m = new Map<string, SbsEntidadPeriodoRow>();
    for (const r of rows) m.set(r.empresa, r);
    return m;
  };
  const pmMap = mapByEmp(prevMonthAll);
  const pyMap = mapByEmp(prevYearAll);
  const ytdMap = mapByEmp(ytdBaseAll);

  // Build full entity rows (all entities in currentAll)
  const buildEntityRow = (r: SbsEntidadPeriodoRow): EntityComputedRow => {
    const cred = getCreditosByMoneda(r, moneda);
    const dep = getDepositosByMoneda(r, moneda);
    const parts = getDepositPartsByMoneda(r, moneda);
    const pm = pmMap.get(r.empresa);
    const py = pyMap.get(r.empresa);
    const ytd = ytdMap.get(r.empresa);

    const pyCred = py ? getCreditosByMoneda(py, moneda) : null;
    const pmCred = pm ? getCreditosByMoneda(pm, moneda) : null;
    const ytdCred = ytd ? getCreditosByMoneda(ytd, moneda) : null;

    const pyDep = py ? getDepositosByMoneda(py, moneda) : null;
    const pmDep = pm ? getDepositosByMoneda(pm, moneda) : null;
    const ytdDep = ytd ? getDepositosByMoneda(ytd, moneda) : null;

    const segCur = segCurTotals.get(r.tipo_institucion);
    const segPy = segPyTotals.get(r.tipo_institucion);
    const segYtd = segYtdTotals.get(r.tipo_institucion);

    const shareSysCur = sysCurTot.creditos > 0 ? (cred / sysCurTot.creditos) * 100 : 0;
    const shareSysPy =
      sysPyTot && sysPyTot.creditos > 0 && pyCred !== null ? (pyCred / sysPyTot.creditos) * 100 : null;
    const shareSysYtd =
      sysYtdTot && sysYtdTot.creditos > 0 && ytdCred !== null ? (ytdCred / sysYtdTot.creditos) * 100 : null;

    const shareSegCur = segCur && segCur.creditos > 0 ? (cred / segCur.creditos) * 100 : 0;
    const shareSegPy =
      segPy && segPy.creditos > 0 && pyCred !== null ? (pyCred / segPy.creditos) * 100 : null;
    const shareSegYtd =
      segYtd && segYtd.creditos > 0 && ytdCred !== null ? (ytdCred / segYtd.creditos) * 100 : null;

    const shareDepSys = sysCurTot.depositos > 0 ? (dep / sysCurTot.depositos) * 100 : 0;
    const shareDepSeg = segCur && segCur.depositos > 0 ? (dep / segCur.depositos) * 100 : 0;

    return {
      empresa: r.empresa,
      tipo_institucion: r.tipo_institucion,
      creditos: cred,
      depositos: dep,
      vista: parts.vista,
      ahorro: parts.ahorro,
      plazo: parts.plazo,
      oficinas: r.num_oficinas,
      creditosYoyPct: calcGrowthPct(cred, pyCred),
      creditosMomPct: calcGrowthPct(cred, pmCred),
      creditosYtdPct: calcGrowthPct(cred, ytdCred),
      depositosYoyPct: calcGrowthPct(dep, pyDep),
      depositosMomPct: calcGrowthPct(dep, pmDep),
      depositosYtdPct: calcGrowthPct(dep, ytdDep),
      shareCreditosSistema: shareSysCur,
      shareCreditosSistemaDeltaPp: shareSysPy !== null ? shareSysCur - shareSysPy : null,
      shareCreditosSistemaYtdDeltaPp: shareSysYtd !== null ? shareSysCur - shareSysYtd : null,
      shareCreditosSegmento: shareSegCur,
      shareCreditosSegmentoDeltaPp: shareSegPy !== null ? shareSegCur - shareSegPy : null,
      shareCreditosSegmentoYtdDeltaPp: shareSegYtd !== null ? shareSegCur - shareSegYtd : null,
      shareDepositosSistema: shareDepSys,
      shareDepositosSegmento: shareDepSeg,
      dolarizacionCreditos:
        r.total_creditos_directos > 0 ? (r.creditos_directos_me / r.total_creditos_directos) * 100 : 0,
      dolarizacionDepositos: r.total_depositos > 0 ? (r.total_depositos_me / r.total_depositos) * 100 : 0,
      ldr: dep > 0 ? (cred / dep) * 100 : null,
      creditosPorOficina: r.num_oficinas > 0 ? cred / r.num_oficinas : null,
      depositosPorOficina: r.num_oficinas > 0 ? dep / r.num_oficinas : null,
      isFocus: r.empresa === entidadFoco,
      isPeer: peerSet.has(r.empresa),
    };
  };

  const allEntityRows = currentAll.map(buildEntityRow).sort((a, b) => b.creditos - a.creditos);
  const entitiesInScope =
    tipoInstitucion === 'ALL'
      ? allEntityRows
      : allEntityRows.filter((e) => e.tipo_institucion === tipoInstitucion);

  // Focus entity KPIs
  const focusComputed = allEntityRows.find((e) => e.empresa === entidadFoco);
  const focusSegEntities = focusComputed
    ? allEntityRows.filter((e) => e.tipo_institucion === focusComputed.tipo_institucion)
    : [];
  const rankSistema = focusComputed ? allEntityRows.findIndex((e) => e.empresa === entidadFoco) + 1 : null;
  const rankSegmento = focusComputed
    ? focusSegEntities.findIndex((e) => e.empresa === entidadFoco) + 1
    : null;
  const pyFocusRaw = pyMap.get(entidadFoco);
  const ytdFocusRaw = ytdMap.get(entidadFoco);
  const ytdFocusCred = ytdFocusRaw ? getCreditosByMoneda(ytdFocusRaw, moneda) : null;
  const ytdFocusDep = ytdFocusRaw ? getDepositosByMoneda(ytdFocusRaw, moneda) : null;
  const ytdFocusProd =
    ytdFocusRaw && ytdFocusRaw.num_oficinas > 0 && ytdFocusCred !== null
      ? ytdFocusCred / ytdFocusRaw.num_oficinas
      : null;

  const focusSegYtdTot = focusComputed ? segYtdTotals.get(focusComputed.tipo_institucion) ?? null : null;
  const shareDepSegYtd =
    focusSegYtdTot && focusSegYtdTot.depositos > 0 && ytdFocusDep !== null
      ? (ytdFocusDep / focusSegYtdTot.depositos) * 100
      : null;
  const shareDepSysYtd =
    sysYtdTot && sysYtdTot.depositos > 0 && ytdFocusDep !== null
      ? (ytdFocusDep / sysYtdTot.depositos) * 100
      : null;

  const depMixTotal = focusComputed
    ? focusComputed.vista + focusComputed.ahorro + focusComputed.plazo
    : 0;

  const focusKpis = focusComputed
    ? {
        present: true,
        empresa: focusComputed.empresa,
        tipo_institucion: focusComputed.tipo_institucion,
        creditos: focusComputed.creditos,
        creditosYoy: focusComputed.creditosYoyPct,
        creditosMom: focusComputed.creditosMomPct,
        creditosYtd: focusComputed.creditosYtdPct,
        creditosYtdDelta: ytdFocusCred !== null ? focusComputed.creditos - ytdFocusCred : null,
        depositos: focusComputed.depositos,
        depositosYoy: focusComputed.depositosYoyPct,
        depositosMom: focusComputed.depositosMomPct,
        depositosYtd: focusComputed.depositosYtdPct,
        depositosYtdDelta: ytdFocusDep !== null ? focusComputed.depositos - ytdFocusDep : null,
        oficinas: focusComputed.oficinas,
        oficinasYoy: pyFocusRaw ? calcGrowthPct(focusComputed.oficinas, pyFocusRaw.num_oficinas) : null,
        oficinasYtd: ytdFocusRaw ? calcGrowthPct(focusComputed.oficinas, ytdFocusRaw.num_oficinas) : null,
        oficinasYtdDelta: ytdFocusRaw ? focusComputed.oficinas - ytdFocusRaw.num_oficinas : null,
        creditosPorOficina: focusComputed.creditosPorOficina,
        creditosPorOficinaYtd:
          focusComputed.creditosPorOficina !== null && ytdFocusProd !== null
            ? calcGrowthPct(focusComputed.creditosPorOficina, ytdFocusProd)
            : null,
        depositosPorOficina: focusComputed.depositosPorOficina,
        shareSegmentoCreditos: focusComputed.shareCreditosSegmento,
        shareSegmentoCreditosDeltaPp: focusComputed.shareCreditosSegmentoDeltaPp,
        shareSegmentoCreditosYtdDeltaPp: focusComputed.shareCreditosSegmentoYtdDeltaPp,
        shareSistemaCreditos: focusComputed.shareCreditosSistema,
        shareSistemaCreditosDeltaPp: focusComputed.shareCreditosSistemaDeltaPp,
        shareSistemaCreditosYtdDeltaPp: focusComputed.shareCreditosSistemaYtdDeltaPp,
        shareSegmentoDepositos: focusComputed.shareDepositosSegmento,
        shareSegmentoDepositosYtdDeltaPp:
          shareDepSegYtd !== null ? focusComputed.shareDepositosSegmento - shareDepSegYtd : null,
        shareSistemaDepositos: focusComputed.shareDepositosSistema,
        shareSistemaDepositosYtdDeltaPp:
          shareDepSysYtd !== null ? focusComputed.shareDepositosSistema - shareDepSysYtd : null,
        rankSegmento,
        totalSegmentoEntities: focusSegEntities.length,
        rankSistema,
        totalSistemaEntities: allEntityRows.length,
        dolarizacionCreditos: focusComputed.dolarizacionCreditos,
        dolarizacionDepositos: focusComputed.dolarizacionDepositos,
        ldr: focusComputed.ldr,
        vistaPct: depMixTotal > 0 ? (focusComputed.vista / depMixTotal) * 100 : 0,
        ahorroPct: depMixTotal > 0 ? (focusComputed.ahorro / depMixTotal) * 100 : 0,
        plazoPct: depMixTotal > 0 ? (focusComputed.plazo / depMixTotal) * 100 : 0,
      }
    : {
        present: false,
        empresa: entidadFoco,
        tipo_institucion: focusSegment ?? '—',
        creditos: 0,
        creditosYoy: null,
        creditosMom: null,
        creditosYtd: null,
        creditosYtdDelta: null,
        depositos: 0,
        depositosYoy: null,
        depositosMom: null,
        depositosYtd: null,
        depositosYtdDelta: null,
        oficinas: 0,
        oficinasYoy: null,
        oficinasYtd: null,
        oficinasYtdDelta: null,
        creditosPorOficina: null,
        creditosPorOficinaYtd: null,
        depositosPorOficina: null,
        shareSegmentoCreditos: 0,
        shareSegmentoCreditosDeltaPp: null,
        shareSegmentoCreditosYtdDeltaPp: null,
        shareSistemaCreditos: 0,
        shareSistemaCreditosDeltaPp: null,
        shareSistemaCreditosYtdDeltaPp: null,
        shareSegmentoDepositos: 0,
        shareSegmentoDepositosYtdDeltaPp: null,
        shareSistemaDepositos: 0,
        shareSistemaDepositosYtdDeltaPp: null,
        rankSegmento: null,
        totalSegmentoEntities: 0,
        rankSistema: null,
        totalSistemaEntities: allEntityRows.length,
        dolarizacionCreditos: 0,
        dolarizacionDepositos: 0,
        ldr: null,
        vistaPct: 0,
        ahorroPct: 0,
        plazoPct: 0,
      };

  // Segment breakdown (including constituent entities for expandable Page 1 summary)
  const segmentBreakdown: SegmentBreakdownItem[] = allSegments
    .map((seg) => {
      const cur = segCurTotals.get(seg)!;
      const pm = segPmTotals.get(seg) ?? null;
      const py = segPyTotals.get(seg) ?? null;
      const ytd = segYtdTotals.get(seg) ?? null;
      const mixTot = cur.vista + cur.ahorro + cur.plazo;
      const entities = allEntityRows.filter((e) => e.tipo_institucion === seg);
      return {
        tipo_institucion: seg,
        creditos: cur.creditos,
        depositos: cur.depositos,
        shareCreditos: sysCurTot.creditos > 0 ? (cur.creditos / sysCurTot.creditos) * 100 : 0,
        shareDepositos: sysCurTot.depositos > 0 ? (cur.depositos / sysCurTot.depositos) * 100 : 0,
        creditosYoy: py ? calcGrowthPct(cur.creditos, py.creditos) : null,
        creditosYtd: ytd ? calcGrowthPct(cur.creditos, ytd.creditos) : null,
        creditosMom: pm ? calcGrowthPct(cur.creditos, pm.creditos) : null,
        depositosYoy: py ? calcGrowthPct(cur.depositos, py.depositos) : null,
        depositosYtd: ytd ? calcGrowthPct(cur.depositos, ytd.depositos) : null,
        depositosMom: pm ? calcGrowthPct(cur.depositos, pm.depositos) : null,
        oficinas: cur.oficinas,
        creditosPorOficina: cur.creditosPorOficina,
        dolarizacionCreditos: cur.dolarizacionCreditos,
        dolarizacionDepositos: cur.dolarizacionDepositos,
        vistaPct: mixTot > 0 ? (cur.vista / mixTot) * 100 : 0,
        ahorroPct: mixTot > 0 ? (cur.ahorro / mixTot) * 100 : 0,
        plazoPct: mixTot > 0 ? (cur.plazo / mixTot) * 100 : 0,
        ldr: cur.ldr,
        numEntidades: entities.length,
        entities,
      };
    })
    .sort((a, b) => b.creditos - a.creditos);

  // Time series for active range
  const selectedKeys = slicePeriodKeys(allPeriodKeys, periodoKey, rango);

  const systemTimeSeries = selectedKeys.map((pk) => {
    const rows = filterByScope(byPeriodAll.get(pk) ?? []);
    const agg = aggRows(rows);
    const pyRows = byPeriodAll.get(pk - 100);
    const pyAgg = pyRows ? aggRows(filterByScope(pyRows)) : null;
    const pkYtdKey = (Math.floor(pk / 100) - 1) * 100 + 12;
    const ytdRows = byPeriodAll.get(pkYtdKey);
    const ytdAgg = ytdRows ? aggRows(filterByScope(ytdRows)) : null;

    return {
      periodoKey: pk,
      label: formatPeriodoShort(pk),
      creditos: agg.creditos,
      depositos: agg.depositos,
      creditosYoy: pyAgg ? calcGrowthPct(agg.creditos, pyAgg.creditos) : null,
      creditosYtd: ytdAgg ? calcGrowthPct(agg.creditos, ytdAgg.creditos) : null,
      depositosYoy: pyAgg ? calcGrowthPct(agg.depositos, pyAgg.depositos) : null,
      depositosYtd: ytdAgg ? calcGrowthPct(agg.depositos, ytdAgg.depositos) : null,
      oficinas: agg.oficinas,
      dolarizacionCreditos: agg.dolarizacionCreditos,
      dolarizacionDepositos: agg.dolarizacionDepositos,
      ldr: agg.ldr,
      vista: agg.vista,
      ahorro: agg.ahorro,
      plazo: agg.plazo,
    };
  });

  // Benchmark time series (Indexed Base 100 from first period in range + YoY + YTD evolution)
  const firstKey = selectedKeys[0];
  const getBaseVal = (pk: number) => {
    const pRows = byPeriodAll.get(pk) ?? [];
    const fRow = pRows.find((r) => r.empresa === entidadFoco);
    const peersRows = pRows.filter((r) => peerSet.has(r.empresa));
    const segRows = focusSegment ? pRows.filter((r) => r.tipo_institucion === focusSegment) : [];

    return {
      focus: fRow ? getCreditosByMoneda(fRow, moneda) : 0,
      peers: peersRows.reduce((s, r) => s + getCreditosByMoneda(r, moneda), 0),
      segment: segRows.reduce((s, r) => s + getCreditosByMoneda(r, moneda), 0),
      system: pRows.reduce((s, r) => s + getCreditosByMoneda(r, moneda), 0),
    };
  };

  const baseVals = firstKey ? getBaseVal(firstKey) : { focus: 0, peers: 0, segment: 0, system: 0 };

  const benchmarkTimeSeries = selectedKeys.map((pk) => {
    const v = getBaseVal(pk);
    const pyExist = periodSet.has(pk - 100);
    const pyV = pyExist ? getBaseVal(pk - 100) : null;
    const pkYtdKey = (Math.floor(pk / 100) - 1) * 100 + 12;
    const ytdExist = periodSet.has(pkYtdKey);
    const ytdV = ytdExist ? getBaseVal(pkYtdKey) : null;

    return {
      periodoKey: pk,
      label: formatPeriodoShort(pk),
      focusIndex: baseVals.focus > 0 && v.focus > 0 ? (v.focus / baseVals.focus) * 100 : null,
      peersIndex: baseVals.peers > 0 && v.peers > 0 ? (v.peers / baseVals.peers) * 100 : null,
      segmentIndex: baseVals.segment > 0 && v.segment > 0 ? (v.segment / baseVals.segment) * 100 : null,
      systemIndex: baseVals.system > 0 && v.system > 0 ? (v.system / baseVals.system) * 100 : null,
      focusCreditos: v.focus,
      focusYoy: pyV ? calcGrowthPct(v.focus, pyV.focus) : null,
      segmentYoy: pyV ? calcGrowthPct(v.segment, pyV.segment) : null,
      systemYoy: pyV ? calcGrowthPct(v.system, pyV.system) : null,
      focusYtd: ytdV ? calcGrowthPct(v.focus, ytdV.focus) : null,
      peersYtd: ytdV ? calcGrowthPct(v.peers, ytdV.peers) : null,
      segmentYtd: ytdV ? calcGrowthPct(v.segment, ytdV.segment) : null,
      systemYtd: ytdV ? calcGrowthPct(v.system, ytdV.system) : null,
      focusShareSeg: v.segment > 0 && v.focus > 0 ? (v.focus / v.segment) * 100 : null,
    };
  });

  // Benchmark entities: Focus + Peers
  const benchmarkEntities = allEntityRows.filter((e) => e.isFocus || e.isPeer);

  return {
    activePeriodoKey: periodoKey,
    prevMonthKey,
    prevYearKey,
    ytdBaseKey,
    ytdBaseLabel,
    hasYoY,
    hasMoM,
    hasYTD,
    focusSegment,
    peerList: Array.from(peerSet).sort(),
    scopeKpis,
    focusKpis,
    systemTimeSeries,
    segmentBreakdown,
    benchmarkTimeSeries,
    entitiesInScope,
    benchmarkEntities,
  };
}

export interface CompanyTimeSeriesPoint {
  periodoKey: number;
  label: string;
  creditos: number;
  depositos: number;
  vista: number;
  ahorro: number;
  plazo: number;
  oficinas: number;
  creditosMom: number | null;
  creditosYtd: number | null;
  creditosYoy: number | null;
  depositosMom: number | null;
  depositosYtd: number | null;
  depositosYoy: number | null;
  shareSistemaCreditos: number | null;
  shareSegmentoCreditos: number | null;
  shareSistemaDepositos: number | null;
  shareSegmentoDepositos: number | null;
  ldr: number | null;
  dolarizacionCreditos: number;
  dolarizacionDepositos: number;
}

/**
 * Calcula la evolución mensual completa de la entidad foco seleccionada (saldos, crecimientos MoM/YTD/YoY
 * y participación de mercado en su segmento y en el sistema).
 */
export function computeCompanyTimeSeries(
  allRows: SbsEntidadPeriodoRow[],
  filters: Pick<DashboardFilters, 'periodoKey' | 'rango' | 'entidadFoco' | 'moneda'>
): CompanyTimeSeriesPoint[] {
  const { periodoKey, rango, entidadFoco, moneda } = filters;

  const byPeriod = new Map<number, SbsEntidadPeriodoRow[]>();
  for (const r of allRows) {
    const arr = byPeriod.get(r.periodo_key);
    if (arr) arr.push(r);
    else byPeriod.set(r.periodo_key, [r]);
  }

  const allKeys = Array.from(byPeriod.keys()).sort((a, b) => a - b);
  const selectedKeys = slicePeriodKeys(allKeys, periodoKey, rango);

  const focusSegment =
    (byPeriod.get(periodoKey) ?? []).find((r) => r.empresa === entidadFoco)?.tipo_institucion ??
    allRows.find((r) => r.empresa === entidadFoco)?.tipo_institucion ??
    null;

  const getEmpRow = (pk: number) => (byPeriod.get(pk) ?? []).find((r) => r.empresa === entidadFoco) ?? null;

  return selectedKeys.map((pk) => {
    const pRows = byPeriod.get(pk) ?? [];
    const emp = pRows.find((r) => r.empresa === entidadFoco) ?? null;
    const { prevMonthKey, prevYearKey, ytdBaseKey } = getComparisonPeriodKeys(pk);
    const pmEmp = getEmpRow(prevMonthKey);
    const pyEmp = getEmpRow(prevYearKey);
    const ytdEmp = getEmpRow(ytdBaseKey);

    const cred = emp ? getCreditosByMoneda(emp, moneda) : 0;
    const dep = emp ? getDepositosByMoneda(emp, moneda) : 0;
    const parts = emp ? getDepositPartsByMoneda(emp, moneda) : { vista: 0, ahorro: 0, plazo: 0 };

    const pmCred = pmEmp ? getCreditosByMoneda(pmEmp, moneda) : null;
    const pyCred = pyEmp ? getCreditosByMoneda(pyEmp, moneda) : null;
    const ytdCred = ytdEmp ? getCreditosByMoneda(ytdEmp, moneda) : null;

    const pmDep = pmEmp ? getDepositosByMoneda(pmEmp, moneda) : null;
    const pyDep = pyEmp ? getDepositosByMoneda(pyEmp, moneda) : null;
    const ytdDep = ytdEmp ? getDepositosByMoneda(ytdEmp, moneda) : null;

    let sysCred = 0;
    let sysDep = 0;
    let segCred = 0;
    let segDep = 0;
    const activeSeg = emp?.tipo_institucion ?? focusSegment;

    for (const r of pRows) {
      const rc = getCreditosByMoneda(r, moneda);
      const rd = getDepositosByMoneda(r, moneda);
      sysCred += rc;
      sysDep += rd;
      if (activeSeg && r.tipo_institucion === activeSeg) {
        segCred += rc;
        segDep += rd;
      }
    }

    return {
      periodoKey: pk,
      label: formatPeriodoShort(pk),
      creditos: cred,
      depositos: dep,
      vista: parts.vista,
      ahorro: parts.ahorro,
      plazo: parts.plazo,
      oficinas: emp?.num_oficinas ?? 0,
      creditosMom: emp ? calcGrowthPct(cred, pmCred) : null,
      creditosYtd: emp ? calcGrowthPct(cred, ytdCred) : null,
      creditosYoy: emp ? calcGrowthPct(cred, pyCred) : null,
      depositosMom: emp ? calcGrowthPct(dep, pmDep) : null,
      depositosYtd: emp ? calcGrowthPct(dep, ytdDep) : null,
      depositosYoy: emp ? calcGrowthPct(dep, pyDep) : null,
      shareSistemaCreditos: sysCred > 0 && emp ? (cred / sysCred) * 100 : null,
      shareSegmentoCreditos: segCred > 0 && emp ? (cred / segCred) * 100 : null,
      shareSistemaDepositos: sysDep > 0 && emp ? (dep / sysDep) * 100 : null,
      shareSegmentoDepositos: segDep > 0 && emp ? (dep / segDep) * 100 : null,
      ldr: dep > 0 ? (cred / dep) * 100 : null,
      dolarizacionCreditos:
        emp && emp.total_creditos_directos > 0
          ? (emp.creditos_directos_me / emp.total_creditos_directos) * 100
          : 0,
      dolarizacionDepositos:
        emp && emp.total_depositos > 0 ? (emp.total_depositos_me / emp.total_depositos) * 100 : 0,
    };
  });
}

export type MarketQuadrant = 'outperform' | 'lagging' | 'defensive' | 'alert' | 'neutral';

export interface EmpresaMarketComputedRow {
  key: string;
  label: string;
  departamento: string;
  provincia?: string;
  distrito?: string;
  empresaActual: number;
  empresaBase: number;
  empresaDelta: number;
  empresaGrowthPct: number | null;
  empresaYtdPct: number | null;
  empresaYoyPct: number | null;
  mercadoActual: number;
  mercadoBase: number;
  mercadoDelta: number;
  mercadoGrowthPct: number | null;
  mercadoYtdPct: number | null;
  mercadoYoyPct: number | null;
  spreadPp: number | null;
  shareActual: number;
  shareBase: number | null;
  shareDeltaPp: number | null;
  oficinasActual: number;
  oficinasBase: number;
  quadrant: MarketQuadrant;
  isOutlier: boolean;
}

function pickAmount(a: MultiCurrencyAmount, metric: AnalysisMetric, moneda: MonedaFilter): number {
  if (metric === 'creditos') {
    if (moneda === 'MN') return a.credMn;
    if (moneda === 'ME') return a.credMe;
    return a.credTotal;
  }
  if (moneda === 'MN') return a.depMn;
  if (moneda === 'ME') return a.depMe;
  return a.depTotal;
}

/**
 * Transforma el payload pre-agregado por mercado en métricas listas para rankings,
 * gráfico de dispersión (Mercado vs Empresa) y tabla ejecutiva.
 */
export function computeEmpresaMarketMetrics(
  payload: EmpresaMercadosPayload,
  options: {
    metric: AnalysisMetric;
    moneda: MonedaFilter;
    reference: MarketReference;
    growthBase: GrowthBase;
  }
): EmpresaMarketComputedRow[] {
  const { metric, moneda, reference, growthBase } = options;

  return payload.mercados
    .map((m) => {
      const mktTriple = reference === 'sistema' ? m.sistema : m.segmento;

      const empCur = pickAmount(m.empresa.cur, metric, moneda);
      const empYtd = pickAmount(m.empresa.ytd, metric, moneda);
      const empPy = pickAmount(m.empresa.py, metric, moneda);

      const mktCur = pickAmount(mktTriple.cur, metric, moneda);
      const mktYtd = pickAmount(mktTriple.ytd, metric, moneda);
      const mktPy = pickAmount(mktTriple.py, metric, moneda);

      const empBase = growthBase === 'ytd' ? empYtd : empPy;
      const mktBase = growthBase === 'ytd' ? mktYtd : mktPy;

      const empresaYtdPct = calcGrowthPct(empCur, empYtd);
      const empresaYoyPct = calcGrowthPct(empCur, empPy);
      const mercadoYtdPct = calcGrowthPct(mktCur, mktYtd);
      const mercadoYoyPct = calcGrowthPct(mktCur, mktPy);

      const empresaGrowthPct = growthBase === 'ytd' ? empresaYtdPct : empresaYoyPct;
      const mercadoGrowthPct = growthBase === 'ytd' ? mercadoYtdPct : mercadoYoyPct;

      const spreadPp =
        empresaGrowthPct !== null && mercadoGrowthPct !== null
          ? empresaGrowthPct - mercadoGrowthPct
          : null;

      const shareActual = mktCur > 0 ? (empCur / mktCur) * 100 : 0;
      const shareBase = mktBase > 0 ? (empBase / mktBase) * 100 : null;
      const shareDeltaPp = shareBase !== null ? shareActual - shareBase : null;

      let quadrant: MarketQuadrant = 'neutral';
      if (empresaGrowthPct !== null && mercadoGrowthPct !== null) {
        if (empresaGrowthPct >= 0 && empresaGrowthPct >= mercadoGrowthPct) {
          quadrant = 'outperform';
        } else if (empresaGrowthPct > 0 && empresaGrowthPct < mercadoGrowthPct) {
          quadrant = 'lagging';
        } else if (empresaGrowthPct <= 0 && empresaGrowthPct >= mercadoGrowthPct) {
          quadrant = 'defensive';
        } else {
          quadrant = 'alert';
        }
      }

      // Umbral de atípicos para dispersión: saldo < S/ 100K, salida total (-100%) o variación extrema > ±150%
      const isOutlier =
        Math.max(empCur, empBase) < 100 ||
        (empCur === 0 && empBase > 0) ||
        (empresaGrowthPct !== null && Math.abs(empresaGrowthPct) > 150) ||
        (mercadoGrowthPct !== null && Math.abs(mercadoGrowthPct) > 150);

      return {
        key: m.key,
        label: m.label,
        departamento: m.departamento,
        provincia: m.provincia,
        distrito: m.distrito,
        empresaActual: empCur,
        empresaBase: empBase,
        empresaDelta: empCur - empBase,
        empresaGrowthPct,
        empresaYtdPct,
        empresaYoyPct,
        mercadoActual: mktCur,
        mercadoBase: mktBase,
        mercadoDelta: mktCur - mktBase,
        mercadoGrowthPct,
        mercadoYtdPct,
        mercadoYoyPct,
        spreadPp,
        shareActual,
        shareBase,
        shareDeltaPp,
        oficinasActual: m.empresa.cur.oficinas,
        oficinasBase: growthBase === 'ytd' ? m.empresa.ytd.oficinas : m.empresa.py.oficinas,
        quadrant,
        isOutlier,
      };
    })
    .filter((row) => row.empresaActual > 0 || row.empresaBase > 0)
    .sort((a, b) => b.empresaActual - a.empresaActual);
}

export interface DepartmentAggRow {
  departamento: string;
  creditos: number;
  depositos: number;
  oficinas: number;
  creditosYoy: number | null;
  creditosYtd: number | null;
  depositosYoy: number | null;
  depositosYtd: number | null;
  shareNacionalCreditos: number;
  shareNacionalDepositos: number;
  creditosPorOficina: number | null;
  focusCreditos: number;
  focusDepositos: number;
  focusOficinas: number;
  focusShareDepto: number;
  focusCreditosYoy: number | null;
  focusCreditosYtd: number | null;
  numEntidades: number;
}

export function computeDepartmentSummary(
  rows: SbsEntidadDeptoRow[],
  params: {
    periodoKey: number;
    prevYearKey: number;
    ytdBaseKey?: number;
    tipoInstitucion: string;
    entidadFoco: string;
    moneda: MonedaFilter;
  }
): {
  peruDepartments: DepartmentAggRow[];
  extranjero: DepartmentAggRow | null;
  totalCreditos: number;
  totalDepositos: number;
  totalOficinas: number;
} {
  const { periodoKey, prevYearKey, tipoInstitucion, entidadFoco, moneda } = params;
  const ytdBaseKey = params.ytdBaseKey ?? getComparisonPeriodKeys(periodoKey).ytdBaseKey;
  const scoped =
    tipoInstitucion === 'ALL' ? rows : rows.filter((r) => r.tipo_institucion === tipoInstitucion);

  const curRows = scoped.filter((r) => r.periodo_key === periodoKey);
  const pyRows = scoped.filter((r) => r.periodo_key === prevYearKey);
  const ytdRows = scoped.filter((r) => r.periodo_key === ytdBaseKey);

  // Also grab focus rows regardless of tipoInstitucion so we always know CLA presence in each region
  const curFocusRows = rows.filter((r) => r.periodo_key === periodoKey && r.empresa === entidadFoco);
  const pyFocusRows = rows.filter((r) => r.periodo_key === prevYearKey && r.empresa === entidadFoco);
  const ytdFocusRows = rows.filter((r) => r.periodo_key === ytdBaseKey && r.empresa === entidadFoco);

  const deptoSet = new Set<string>();
  curRows.forEach((r) => deptoSet.add(r.departamento));
  curFocusRows.forEach((r) => deptoSet.add(r.departamento));

  let totalCreditos = 0;
  let totalDepositos = 0;
  let totalOficinas = 0;
  for (const r of curRows) {
    totalCreditos += getCreditosByMoneda(r, moneda);
    totalDepositos += getDepositosByMoneda(r, moneda);
    totalOficinas += r.num_oficinas;
  }

  const results: DepartmentAggRow[] = [];

  for (const dep of Array.from(deptoSet).sort()) {
    const cList = curRows.filter((r) => r.departamento === dep);
    const pList = pyRows.filter((r) => r.departamento === dep);
    const yList = ytdRows.filter((r) => r.departamento === dep);
    const fcList = curFocusRows.filter((r) => r.departamento === dep);
    const fpList = pyFocusRows.filter((r) => r.departamento === dep);
    const fyList = ytdFocusRows.filter((r) => r.departamento === dep);

    const creditos = cList.reduce((s, r) => s + getCreditosByMoneda(r, moneda), 0);
    const depositos = cList.reduce((s, r) => s + getDepositosByMoneda(r, moneda), 0);
    const oficinas = cList.reduce((s, r) => s + r.num_oficinas, 0);

    const pyCreditos = pList.reduce((s, r) => s + getCreditosByMoneda(r, moneda), 0);
    const pyDepositos = pList.reduce((s, r) => s + getDepositosByMoneda(r, moneda), 0);

    const ytdCreditos = yList.reduce((s, r) => s + getCreditosByMoneda(r, moneda), 0);
    const ytdDepositos = yList.reduce((s, r) => s + getDepositosByMoneda(r, moneda), 0);

    const focusCreditos = fcList.reduce((s, r) => s + getCreditosByMoneda(r, moneda), 0);
    const focusDepositos = fcList.reduce((s, r) => s + getDepositosByMoneda(r, moneda), 0);
    const focusOficinas = fcList.reduce((s, r) => s + r.num_oficinas, 0);
    const pyFocusCreditos = fpList.reduce((s, r) => s + getCreditosByMoneda(r, moneda), 0);
    const ytdFocusCreditos = fyList.reduce((s, r) => s + getCreditosByMoneda(r, moneda), 0);

    results.push({
      departamento: dep,
      creditos,
      depositos,
      oficinas,
      creditosYoy: calcGrowthPct(creditos, pyCreditos),
      creditosYtd: calcGrowthPct(creditos, ytdCreditos),
      depositosYoy: calcGrowthPct(depositos, pyDepositos),
      depositosYtd: calcGrowthPct(depositos, ytdDepositos),
      shareNacionalCreditos: totalCreditos > 0 ? (creditos / totalCreditos) * 100 : 0,
      shareNacionalDepositos: totalDepositos > 0 ? (depositos / totalDepositos) * 100 : 0,
      creditosPorOficina: oficinas > 0 ? creditos / oficinas : null,
      focusCreditos,
      focusDepositos,
      focusOficinas,
      focusShareDepto: creditos > 0 ? (focusCreditos / creditos) * 100 : 0,
      focusCreditosYoy: calcGrowthPct(focusCreditos, pyFocusCreditos),
      focusCreditosYtd: calcGrowthPct(focusCreditos, ytdFocusCreditos),
      numEntidades: new Set(cList.map((r) => r.empresa)).size,
    });
  }

  const extranjero = results.find((d) => d.departamento.toLowerCase() === 'extranjero') ?? null;
  const peruDepartments = results
    .filter((d) => d.departamento.toLowerCase() !== 'extranjero')
    .sort((a, b) => b.creditos - a.creditos);

  return { peruDepartments, extranjero, totalCreditos, totalDepositos, totalOficinas };
}
