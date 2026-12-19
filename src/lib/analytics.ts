import {
  AnalysisMetric,
  DashboardFilters,
  EmpresaMercadosPayload,
  EntityComputedRow,
  GeoLevelSummaryResult,
  GeoUnitAggRow,
  GrowthBase,
  MarketReference,
  MonedaFilter,
  MultiCurrencyAmount,
  RangoHistorico,
  SameOfficeCurrencyAmounts,
  SameOfficeDecomposition,
  SbsEntidadDeptoRow,
  SbsEntidadPeriodoRow,
  SbsGeoDetalleRow,
} from '@/types/sbs';
import { calcGrowthPct, formatPeriodoShort } from '@/lib/format';

export function shiftPeriodoKey(periodoKey: number, deltaMonths: number): number {
  const year = Math.floor(periodoKey / 100);
  const month = periodoKey % 100;
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return nextYear * 100 + nextMonth;
}

export function getComparisonPeriodKeys(periodoKey: number) {
  const year = Math.floor(periodoKey / 100);
  const month = periodoKey % 100;

  const prevMonthKey = month === 1 ? (year - 1) * 100 + 12 : year * 100 + (month - 1);
  const prev3mKey = shiftPeriodoKey(periodoKey, -3);
  const prevYearKey = (year - 1) * 100 + month;
  const ytdBaseKey = (year - 1) * 100 + 12;

  return { prevMonthKey, prev3mKey, prevYearKey, ytdBaseKey };
}

/**
 * Calcula crecimiento anualizado sobre una ventana de N meses (ej. 3M anualizado).
 */
export function calcAnnualizedGrowthPct(
  current: number,
  base: number | null | undefined,
  months: number
): number | null {
  if (base === null || base === undefined || base <= 0 || current <= 0 || months <= 0) return null;
  const ratio = current / base;
  return (Math.pow(ratio, 12 / months) - 1) * 100;
}

/**
 * Calcula índice Herfindahl-Hirschman (HHI, escala 0–10,000) y concentración CR3 / CR5.
 */
export function calcConcentrationMetrics(values: number[]): {
  hhi: number;
  cr3: number;
  cr5: number;
} {
  const positives = values.filter((v) => v > 0).sort((a, b) => b - a);
  const total = positives.reduce((s, v) => s + v, 0);
  if (total <= 0) return { hhi: 0, cr3: 0, cr5: 0 };

  let hhi = 0;
  for (const v of positives) {
    const sharePct = (v / total) * 100;
    hhi += sharePct * sharePct;
  }

  const top3 = positives.slice(0, 3).reduce((s, v) => s + v, 0);
  const top5 = positives.slice(0, 5).reduce((s, v) => s + v, 0);

  return {
    hhi,
    cr3: (top3 / total) * 100,
    cr5: (top5 / total) * 100,
  };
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

export interface CompositionEvent {
  tipo_institucion: string;
  entered: string[];
  exited: string[];
}

export interface SegmentBreakdownItem {
  tipo_institucion: string;
  creditos: number;
  depositos: number;
  shareCreditos: number;
  shareDepositos: number;
  creditosYoy: number | null;
  creditosYtd: number | null;
  creditosYtdOrganic: number | null;
  creditosYoyOrganic: number | null;
  creditosMom: number | null;
  depositosYoy: number | null;
  depositosYtd: number | null;
  depositosMom: number | null;
  oficinas: number;
  creditosPorOficina: number | null;
  dolarizacionCreditos: number;
  dolarizacionDepositos: number;
  dolarizacionGapPp: number;
  vistaPct: number;
  ahorroPct: number;
  plazoPct: number;
  casaPct: number;
  ldr: number | null;
  ldrMn: number | null;
  ldrMe: number | null;
  hhiCreditos: number;
  cr3Creditos: number;
  numEntidades: number;
  exitedEntitiesYtd: string[];
  enteredEntitiesYtd: string[];
  entities: EntityComputedRow[];
}

export interface ComputedDashboardData {
  activePeriodoKey: number;
  prevMonthKey: number;
  prev3mKey: number;
  prevYearKey: number;
  ytdBaseKey: number;
  ytdBaseLabel: string;
  hasYoY: boolean;
  hasMoM: boolean;
  hasYTD: boolean;
  focusSegment: string | null;
  peerList: string[];
  compositionEvents: CompositionEvent[];

  // Scope (filtered by Tipo_Institucion & Departamento & Moneda)
  scopeKpis: {
    creditos: number;
    creditosYoy: number | null;
    creditosMom: number | null;
    creditosYtd: number | null;
    creditosYtdOrganic: number | null;
    creditosYoyOrganic: number | null;
    creditos3mAnnPct: number | null;
    creditosMomentumPp: number | null;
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
    dolarizacionGapPp: number;
    casaPct: number;
    casaDeltaYtdPp: number | null;
    ldr: number | null;
    ldrMn: number | null;
    ldrMe: number | null;
    ldrDeltaPp: number | null;
    ldrYtdDeltaPp: number | null;
    brechaFondeo: number;
    hhiCreditos: number;
    cr3Creditos: number;
    cr5Creditos: number;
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
    creditos3mAnnPct: number | null;
    creditosMomentumPp: number | null;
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
    dolarizacionGapPp: number;
    casaPct: number;
    casaDeltaYtdPp: number | null;
    ldr: number | null;
    ldrMn: number | null;
    ldrMe: number | null;
    brechaFondeo: number;
    vistaPct: number;
    ahorroPct: number;
    plazoPct: number;
    contribucionSegmentoYtdPp: number | null;
    contribucionSistemaYtdPp: number | null;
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
    dolarizacionGapPp: number;
    casaPct: number;
    ldr: number | null;
    ldrMn: number | null;
    ldrMe: number | null;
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
  const { prevMonthKey, prev3mKey, prevYearKey, ytdBaseKey } = getComparisonPeriodKeys(periodoKey);
  const ytdBaseLabel = formatPeriodoShort(ytdBaseKey);

  // All distinct sorted period keys in dataset
  const allPeriodKeys = Array.from(new Set(allRows.map((r) => r.periodo_key))).sort((a, b) => a - b);
  const periodSet = new Set(allPeriodKeys);
  const hasYoY = periodSet.has(prevYearKey);
  const hasMoM = periodSet.has(prevMonthKey);
  const has3M = periodSet.has(prev3mKey);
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
  const prev3mAll = byPeriodAll.get(prev3mKey) ?? [];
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
    let credMN = 0;
    let credME = 0;
    let credTot = 0;
    let depMN = 0;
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
      credMN += r.creditos_directos_mn;
      credME += r.creditos_directos_me;
      credTot += r.total_creditos_directos;
      depMN += r.total_depositos_mn;
      depME += r.total_depositos_me;
      depTot += r.total_depositos;
    }

    const mixTot = vista + ahorro + plazo;
    const dolarizacionCreditos = credTot > 0 ? (credME / credTot) * 100 : 0;
    const dolarizacionDepositos = depTot > 0 ? (depME / depTot) * 100 : 0;

    return {
      creditos,
      depositos,
      vista,
      ahorro,
      plazo,
      oficinas,
      dolarizacionCreditos,
      dolarizacionDepositos,
      dolarizacionGapPp: dolarizacionCreditos - dolarizacionDepositos,
      casaPct: mixTot > 0 ? ((vista + ahorro) / mixTot) * 100 : 0,
      ldr: depositos > 0 ? (creditos / depositos) * 100 : null,
      ldrMn: depMN > 0 ? (credMN / depMN) * 100 : null,
      ldrMe: depME > 0 ? (credME / depME) * 100 : null,
      brechaFondeo: depositos - creditos,
      creditosPorOficina: oficinas > 0 ? creditos / oficinas : null,
      depositosPorOficina: oficinas > 0 ? depositos / oficinas : null,
    };
  };

  // Same-entity organic growth helper (filters only entities active in both periods)
  const calcOrganicGrowth = (curList: SbsEntidadPeriodoRow[], baseList: SbsEntidadPeriodoRow[]) => {
    if (!curList.length || !baseList.length) return null;
    const baseByEmp = new Map<string, number>();
    for (const r of baseList) {
      baseByEmp.set(r.empresa, (baseByEmp.get(r.empresa) ?? 0) + getCreditosByMoneda(r, moneda));
    }
    let curCommon = 0;
    let baseCommon = 0;
    for (const r of curList) {
      const b = baseByEmp.get(r.empresa);
      if (b !== undefined && b > 0) {
        curCommon += getCreditosByMoneda(r, moneda);
        baseCommon += b;
      }
    }
    return calcGrowthPct(curCommon, baseCommon);
  };

  // Scope rows (apply Tipo_Institucion filter)
  const filterByScope = (rows: SbsEntidadPeriodoRow[]) =>
    tipoInstitucion === 'ALL' ? rows : rows.filter((r) => r.tipo_institucion === tipoInstitucion);

  const curScopeRows = filterByScope(currentAll);
  const pmScopeRows = filterByScope(prevMonthAll);
  const p3mScopeRows = filterByScope(prev3mAll);
  const pyScopeRows = filterByScope(prevYearAll);
  const ytdScopeRows = filterByScope(ytdBaseAll);

  const curScope = aggRows(curScopeRows);
  const pmScope = hasMoM ? aggRows(pmScopeRows) : null;
  const p3mScope = has3M ? aggRows(p3mScopeRows) : null;
  const pyScope = hasYoY ? aggRows(pyScopeRows) : null;
  const ytdScope = hasYTD ? aggRows(ytdScopeRows) : null;

  const scopeConc = calcConcentrationMetrics(curScopeRows.map((r) => getCreditosByMoneda(r, moneda)));
  const scopeCreditosYoy = pyScope ? calcGrowthPct(curScope.creditos, pyScope.creditos) : null;
  const scopeCreditos3mAnn = p3mScope ? calcAnnualizedGrowthPct(curScope.creditos, p3mScope.creditos, 3) : null;

  const scopeKpis = {
    creditos: curScope.creditos,
    creditosYoy: scopeCreditosYoy,
    creditosMom: pmScope ? calcGrowthPct(curScope.creditos, pmScope.creditos) : null,
    creditosYtd: ytdScope ? calcGrowthPct(curScope.creditos, ytdScope.creditos) : null,
    creditosYtdOrganic: hasYTD ? calcOrganicGrowth(curScopeRows, ytdScopeRows) : null,
    creditosYoyOrganic: hasYoY ? calcOrganicGrowth(curScopeRows, pyScopeRows) : null,
    creditos3mAnnPct: scopeCreditos3mAnn,
    creditosMomentumPp:
      scopeCreditos3mAnn !== null && scopeCreditosYoy !== null
        ? scopeCreditos3mAnn - scopeCreditosYoy
        : null,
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
    dolarizacionGapPp: curScope.dolarizacionGapPp,
    casaPct: curScope.casaPct,
    casaDeltaYtdPp: ytdScope ? curScope.casaPct - ytdScope.casaPct : null,
    ldr: curScope.ldr,
    ldrMn: curScope.ldrMn,
    ldrMe: curScope.ldrMe,
    ldrDeltaPp: pyScope && curScope.ldr !== null && pyScope.ldr !== null ? curScope.ldr - pyScope.ldr : null,
    ldrYtdDeltaPp:
      ytdScope && curScope.ldr !== null && ytdScope.ldr !== null ? curScope.ldr - ytdScope.ldr : null,
    brechaFondeo: curScope.brechaFondeo,
    hhiCreditos: scopeConc.hhi,
    cr3Creditos: scopeConc.cr3,
    cr5Creditos: scopeConc.cr5,
    numEntidades: curScopeRows.length,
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
  const p3mMap = mapByEmp(prev3mAll);
  const pyMap = mapByEmp(prevYearAll);
  const ytdMap = mapByEmp(ytdBaseAll);

  // Build full entity rows (all entities in currentAll)
  const buildEntityRow = (r: SbsEntidadPeriodoRow): EntityComputedRow => {
    const cred = getCreditosByMoneda(r, moneda);
    const dep = getDepositosByMoneda(r, moneda);
    const parts = getDepositPartsByMoneda(r, moneda);
    const pm = pmMap.get(r.empresa);
    const p3m = p3mMap.get(r.empresa);
    const py = pyMap.get(r.empresa);
    const ytd = ytdMap.get(r.empresa);

    const pyCred = py ? getCreditosByMoneda(py, moneda) : null;
    const pmCred = pm ? getCreditosByMoneda(pm, moneda) : null;
    const p3mCred = p3m ? getCreditosByMoneda(p3m, moneda) : null;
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

    const mixTot = parts.vista + parts.ahorro + parts.plazo;
    const casaPct = mixTot > 0 ? ((parts.vista + parts.ahorro) / mixTot) * 100 : 0;
    const ytdParts = ytd ? getDepositPartsByMoneda(ytd, moneda) : null;
    const ytdMixTot = ytdParts ? ytdParts.vista + ytdParts.ahorro + ytdParts.plazo : 0;
    const casaYtdPct = ytdParts && ytdMixTot > 0 ? ((ytdParts.vista + ytdParts.ahorro) / ytdMixTot) * 100 : null;

    const dolCred =
      r.total_creditos_directos > 0 ? (r.creditos_directos_me / r.total_creditos_directos) * 100 : 0;
    const dolDep = r.total_depositos > 0 ? (r.total_depositos_me / r.total_depositos) * 100 : 0;

    const creditosYoyPct = calcGrowthPct(cred, pyCred);
    const creditos3mAnnPct = calcAnnualizedGrowthPct(cred, p3mCred, 3);
    const creditosMomentumPp =
      creditos3mAnnPct !== null && creditosYoyPct !== null ? creditos3mAnnPct - creditosYoyPct : null;

    const deltaYtd = ytdCred !== null ? cred - ytdCred : null;
    const deltaYoy = pyCred !== null ? cred - pyCred : null;

    return {
      empresa: r.empresa,
      tipo_institucion: r.tipo_institucion,
      creditos: cred,
      depositos: dep,
      vista: parts.vista,
      ahorro: parts.ahorro,
      plazo: parts.plazo,
      oficinas: r.num_oficinas,
      creditosYoyPct,
      creditosMomPct: calcGrowthPct(cred, pmCred),
      creditosYtdPct: calcGrowthPct(cred, ytdCred),
      creditos3mAnnPct,
      creditosMomentumPp,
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
      dolarizacionCreditos: dolCred,
      dolarizacionDepositos: dolDep,
      dolarizacionGapPp: dolCred - dolDep,
      casaPct,
      casaDeltaYtdPp: casaYtdPct !== null ? casaPct - casaYtdPct : null,
      ldr: dep > 0 ? (cred / dep) * 100 : null,
      ldrMn: r.total_depositos_mn > 0 ? (r.creditos_directos_mn / r.total_depositos_mn) * 100 : null,
      ldrMe: r.total_depositos_me > 0 ? (r.creditos_directos_me / r.total_depositos_me) * 100 : null,
      brechaFondeo: dep - cred,
      creditosPorOficina: r.num_oficinas > 0 ? cred / r.num_oficinas : null,
      depositosPorOficina: r.num_oficinas > 0 ? dep / r.num_oficinas : null,
      contribucionSegmentoYtdPp:
        deltaYtd !== null && segYtd && segYtd.creditos > 0 ? (deltaYtd / segYtd.creditos) * 100 : null,
      contribucionSegmentoYoyPp:
        deltaYoy !== null && segPy && segPy.creditos > 0 ? (deltaYoy / segPy.creditos) * 100 : null,
      contribucionSistemaYtdPp:
        deltaYtd !== null && sysYtdTot && sysYtdTot.creditos > 0 ? (deltaYtd / sysYtdTot.creditos) * 100 : null,
      contribucionSistemaYoyPp:
        deltaYoy !== null && sysPyTot && sysPyTot.creditos > 0 ? (deltaYoy / sysPyTot.creditos) * 100 : null,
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
        creditos3mAnnPct: focusComputed.creditos3mAnnPct,
        creditosMomentumPp: focusComputed.creditosMomentumPp,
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
        dolarizacionGapPp: focusComputed.dolarizacionGapPp,
        casaPct: focusComputed.casaPct,
        casaDeltaYtdPp: focusComputed.casaDeltaYtdPp,
        ldr: focusComputed.ldr,
        ldrMn: focusComputed.ldrMn,
        ldrMe: focusComputed.ldrMe,
        brechaFondeo: focusComputed.brechaFondeo,
        vistaPct: depMixTotal > 0 ? (focusComputed.vista / depMixTotal) * 100 : 0,
        ahorroPct: depMixTotal > 0 ? (focusComputed.ahorro / depMixTotal) * 100 : 0,
        plazoPct: depMixTotal > 0 ? (focusComputed.plazo / depMixTotal) * 100 : 0,
        contribucionSegmentoYtdPp: focusComputed.contribucionSegmentoYtdPp,
        contribucionSistemaYtdPp: focusComputed.contribucionSistemaYtdPp,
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
        creditos3mAnnPct: null,
        creditosMomentumPp: null,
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
        dolarizacionGapPp: 0,
        casaPct: 0,
        casaDeltaYtdPp: null,
        ldr: null,
        ldrMn: null,
        ldrMe: null,
        brechaFondeo: 0,
        vistaPct: 0,
        ahorroPct: 0,
        plazoPct: 0,
        contribucionSegmentoYtdPp: null,
        contribucionSistemaYtdPp: null,
      };

  // Segment breakdown (including constituent entities, HHI, CR3, Same-Entity organic growth & composition events)
  const compositionEvents: CompositionEvent[] = [];

  const segmentBreakdown: SegmentBreakdownItem[] = allSegments
    .map((seg) => {
      const curList = currentAll.filter((r) => r.tipo_institucion === seg);
      const ytdList = ytdBaseAll.filter((r) => r.tipo_institucion === seg);
      const pyList = prevYearAll.filter((r) => r.tipo_institucion === seg);

      const cur = segCurTotals.get(seg)!;
      const pm = segPmTotals.get(seg) ?? null;
      const py = segPyTotals.get(seg) ?? null;
      const ytd = segYtdTotals.get(seg) ?? null;
      const mixTot = cur.vista + cur.ahorro + cur.plazo;
      const entities = allEntityRows.filter((e) => e.tipo_institucion === seg);
      const conc = calcConcentrationMetrics(entities.map((e) => e.creditos));

      const curEmpSet = new Set(curList.map((r) => r.empresa));
      const ytdEmpSet = new Set(ytdList.map((r) => r.empresa));
      const exitedEntitiesYtd = hasYTD
        ? Array.from(ytdEmpSet)
            .filter((emp) => !curEmpSet.has(emp))
            .sort()
        : [];
      const enteredEntitiesYtd = hasYTD
        ? Array.from(curEmpSet)
            .filter((emp) => !ytdEmpSet.has(emp))
            .sort()
        : [];

      if (exitedEntitiesYtd.length > 0 || enteredEntitiesYtd.length > 0) {
        compositionEvents.push({
          tipo_institucion: seg,
          entered: enteredEntitiesYtd,
          exited: exitedEntitiesYtd,
        });
      }

      return {
        tipo_institucion: seg,
        creditos: cur.creditos,
        depositos: cur.depositos,
        shareCreditos: sysCurTot.creditos > 0 ? (cur.creditos / sysCurTot.creditos) * 100 : 0,
        shareDepositos: sysCurTot.depositos > 0 ? (cur.depositos / sysCurTot.depositos) * 100 : 0,
        creditosYoy: py ? calcGrowthPct(cur.creditos, py.creditos) : null,
        creditosYtd: ytd ? calcGrowthPct(cur.creditos, ytd.creditos) : null,
        creditosYtdOrganic: hasYTD ? calcOrganicGrowth(curList, ytdList) : null,
        creditosYoyOrganic: hasYoY ? calcOrganicGrowth(curList, pyList) : null,
        creditosMom: pm ? calcGrowthPct(cur.creditos, pm.creditos) : null,
        depositosYoy: py ? calcGrowthPct(cur.depositos, py.depositos) : null,
        depositosYtd: ytd ? calcGrowthPct(cur.depositos, ytd.depositos) : null,
        depositosMom: pm ? calcGrowthPct(cur.depositos, pm.depositos) : null,
        oficinas: cur.oficinas,
        creditosPorOficina: cur.creditosPorOficina,
        dolarizacionCreditos: cur.dolarizacionCreditos,
        dolarizacionDepositos: cur.dolarizacionDepositos,
        dolarizacionGapPp: cur.dolarizacionGapPp,
        vistaPct: mixTot > 0 ? (cur.vista / mixTot) * 100 : 0,
        ahorroPct: mixTot > 0 ? (cur.ahorro / mixTot) * 100 : 0,
        plazoPct: mixTot > 0 ? (cur.plazo / mixTot) * 100 : 0,
        casaPct: cur.casaPct,
        ldr: cur.ldr,
        ldrMn: cur.ldrMn,
        ldrMe: cur.ldrMe,
        hhiCreditos: conc.hhi,
        cr3Creditos: conc.cr3,
        numEntidades: entities.length,
        exitedEntitiesYtd,
        enteredEntitiesYtd,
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
      dolarizacionGapPp: agg.dolarizacionGapPp,
      casaPct: agg.casaPct,
      ldr: agg.ldr,
      ldrMn: agg.ldrMn,
      ldrMe: agg.ldrMe,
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
    prev3mKey,
    prevYearKey,
    ytdBaseKey,
    ytdBaseLabel,
    hasYoY,
    hasMoM,
    hasYTD,
    focusSegment,
    peerList: Array.from(peerSet).sort(),
    compositionEvents,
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

function pickAmount(
  a: Pick<MultiCurrencyAmount, 'credTotal' | 'credMn' | 'credMe' | 'depTotal' | 'depMn' | 'depMe'>,
  metric: AnalysisMetric,
  moneda: MonedaFilter
): number {
  if (metric === 'creditos') {
    if (moneda === 'MN') return a.credMn;
    if (moneda === 'ME') return a.credMe;
    return a.credTotal;
  }
  if (moneda === 'MN') return a.depMn;
  if (moneda === 'ME') return a.depMe;
  return a.depTotal;
}

export interface SameOfficeComputedSummary {
  sameOfficesCount: number;
  newOfficesCount: number;
  closedOfficesCount: number;
  baseTotal: number;
  curTotal: number;
  totalDelta: number;
  totalGrowthPct: number | null;
  sameBase: number;
  sameCur: number;
  sameDelta: number;
  sameGrowthPct: number | null;
  newImpact: number;
  closedImpact: number; // negative impact of closed offices
}

export function computeSameOfficeSummary(
  decomp: SameOfficeDecomposition | null | undefined,
  metric: AnalysisMetric,
  moneda: MonedaFilter
): SameOfficeComputedSummary | null {
  if (!decomp) return null;
  const pick = (o: SameOfficeCurrencyAmounts) => pickAmount(o, metric, moneda);
  const sameBase = pick(decomp.sameBase);
  const sameCur = pick(decomp.sameCur);
  const newImpact = pick(decomp.newCur);
  const closedBase = pick(decomp.closedBase);
  const baseTotal = sameBase + closedBase;
  const curTotal = sameCur + newImpact;

  return {
    sameOfficesCount: decomp.sameOfficesCount,
    newOfficesCount: decomp.newOfficesCount,
    closedOfficesCount: decomp.closedOfficesCount,
    baseTotal,
    curTotal,
    totalDelta: curTotal - baseTotal,
    totalGrowthPct: calcGrowthPct(curTotal, baseTotal),
    sameBase,
    sameCur,
    sameDelta: sameCur - sameBase,
    sameGrowthPct: calcGrowthPct(sameCur, sameBase),
    newImpact,
    closedImpact: -closedBase,
  };
}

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
  hhiCreditos: number;
  cr3Creditos: number;
  segmentPeerCreditos: number;
  segmentPeerOficinas: number;
  isWhiteSpace: boolean;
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
  whiteSpaceDepartments: DepartmentAggRow[];
} {
  const { periodoKey, prevYearKey, tipoInstitucion, entidadFoco, moneda } = params;
  const ytdBaseKey = params.ytdBaseKey ?? getComparisonPeriodKeys(periodoKey).ytdBaseKey;
  const scoped =
    tipoInstitucion === 'ALL' ? rows : rows.filter((r) => r.tipo_institucion === tipoInstitucion);

  const curRows = scoped.filter((r) => r.periodo_key === periodoKey);
  const pyRows = scoped.filter((r) => r.periodo_key === prevYearKey);
  const ytdRows = scoped.filter((r) => r.periodo_key === ytdBaseKey);

  // Determine focus entity's segment to identify segment peers in White-Space regions
  const focusSegment =
    rows.find((r) => r.periodo_key === periodoKey && r.empresa === entidadFoco)?.tipo_institucion ??
    rows.find((r) => r.empresa === entidadFoco)?.tipo_institucion ??
    null;

  const curAllRows = rows.filter((r) => r.periodo_key === periodoKey);
  const curFocusRows = curAllRows.filter((r) => r.empresa === entidadFoco);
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

    // HHI & CR3 within department (by entity)
    const empCredsInDep = new Map<string, number>();
    for (const r of cList) {
      empCredsInDep.set(r.empresa, (empCredsInDep.get(r.empresa) ?? 0) + getCreditosByMoneda(r, moneda));
    }
    const conc = calcConcentrationMetrics(Array.from(empCredsInDep.values()));

    // Peer activity in same segment within this department
    const segPeersInDep = focusSegment
      ? curAllRows.filter(
          (r) => r.departamento === dep && r.tipo_institucion === focusSegment && r.empresa !== entidadFoco
        )
      : [];
    const segmentPeerCreditos = segPeersInDep.reduce((s, r) => s + getCreditosByMoneda(r, moneda), 0);
    const segmentPeerOficinas = segPeersInDep.reduce((s, r) => s + r.num_oficinas, 0);

    const isWhiteSpace = dep.toLowerCase() !== 'extranjero' && focusOficinas === 0 && creditos > 0;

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
      hhiCreditos: conc.hhi,
      cr3Creditos: conc.cr3,
      segmentPeerCreditos,
      segmentPeerOficinas,
      isWhiteSpace,
      numEntidades: new Set(cList.map((r) => r.empresa)).size,
    });
  }

  const extranjero = results.find((d) => d.departamento.toLowerCase() === 'extranjero') ?? null;
  const peruDepartments = results
    .filter((d) => d.departamento.toLowerCase() !== 'extranjero')
    .sort((a, b) => b.creditos - a.creditos);

  const whiteSpaceDepartments = peruDepartments
    .filter((d) => d.isWhiteSpace)
    .sort((a, b) => b.creditos - a.creditos);

  return {
    peruDepartments,
    extranjero,
    totalCreditos,
    totalDepositos,
    totalOficinas,
    whiteSpaceDepartments,
  };
}

export function departmentRowToGeoUnit(d: DepartmentAggRow): GeoUnitAggRow {
  return {
    key: d.departamento,
    nivel: 'departamento',
    label: d.departamento,
    departamento: d.departamento,
    creditos: d.creditos,
    depositos: d.depositos,
    oficinas: d.oficinas,
    creditosYoy: d.creditosYoy,
    creditosYtd: d.creditosYtd,
    depositosYoy: d.depositosYoy,
    depositosYtd: d.depositosYtd,
    shareNacionalCreditos: d.shareNacionalCreditos,
    shareNacionalDepositos: d.shareNacionalDepositos,
    creditosPorOficina: d.creditosPorOficina,
    focusCreditos: d.focusCreditos,
    focusDepositos: d.focusDepositos,
    focusOficinas: d.focusOficinas,
    focusShare: d.focusShareDepto,
    focusCreditosYoy: d.focusCreditosYoy,
    focusCreditosYtd: d.focusCreditosYtd,
    hhiCreditos: d.hhiCreditos,
    cr3Creditos: d.cr3Creditos,
    segmentPeerCreditos: d.segmentPeerCreditos,
    segmentPeerOficinas: d.segmentPeerOficinas,
    isWhiteSpace: d.isWhiteSpace,
    numEntidades: d.numEntidades,
  };
}

/**
 * Agrega en una sola pasada O(N) las métricas geográficas completas a nivel Provincial
 * o Distrital desde mv_sbs_geo_detalle (créditos, depósitos, YTD/YoY, HHI, CR3,
 * presencia de entidad foco y oportunidades White-Space).
 */
export function computeGeoLevelSummary(
  rows: SbsGeoDetalleRow[],
  params: {
    nivel: 'provincia' | 'distrito';
    periodoKey: number;
    prevYearKey: number;
    ytdBaseKey?: number;
    tipoInstitucion: string;
    entidadFoco: string;
    moneda: MonedaFilter;
  }
): GeoLevelSummaryResult {
  const { nivel, periodoKey, prevYearKey, tipoInstitucion, entidadFoco, moneda } = params;
  const ytdBaseKey = params.ytdBaseKey ?? getComparisonPeriodKeys(periodoKey).ytdBaseKey;

  const focusSegment =
    rows.find((r) => r.periodo_key === periodoKey && r.empresa === entidadFoco)?.tipo_institucion ??
    rows.find((r) => r.empresa === entidadFoco)?.tipo_institucion ??
    null;

  interface Bucket {
    key: string;
    label: string;
    sublabel?: string;
    departamento: string;
    provincia?: string;
    distrito?: string;
    isExtranjero: boolean;
    creditos: number;
    depositos: number;
    oficinas: number;
    pyCreditos: number;
    pyDepositos: number;
    ytdCreditos: number;
    ytdDepositos: number;
    focusCreditos: number;
    focusDepositos: number;
    focusOficinas: number;
    pyFocusCreditos: number;
    ytdFocusCreditos: number;
    segmentPeerCreditos: number;
    segmentPeerOficinas: number;
    empCreds: Map<string, number>;
    entidades: Set<string>;
  }

  const buckets = new Map<string, Bucket>();

  const getOrCreateBucket = (r: SbsGeoDetalleRow): Bucket => {
    const isExt = r.departamento.toLowerCase() === 'extranjero';
    const key = isExt
      ? 'EXTRANJERO'
      : nivel === 'provincia'
        ? `${r.departamento}|||${r.provincia}`
        : `${r.departamento}|||${r.provincia}|||${r.distrito}`;

    let b = buckets.get(key);
    if (!b) {
      b = {
        key,
        label: isExt ? r.departamento : nivel === 'provincia' ? r.provincia : r.distrito,
        sublabel: isExt
          ? undefined
          : nivel === 'provincia'
            ? r.departamento
            : `${r.provincia} · ${r.departamento}`,
        departamento: r.departamento,
        provincia: isExt ? undefined : r.provincia,
        distrito: isExt || nivel === 'provincia' ? undefined : r.distrito,
        isExtranjero: isExt,
        creditos: 0,
        depositos: 0,
        oficinas: 0,
        pyCreditos: 0,
        pyDepositos: 0,
        ytdCreditos: 0,
        ytdDepositos: 0,
        focusCreditos: 0,
        focusDepositos: 0,
        focusOficinas: 0,
        pyFocusCreditos: 0,
        ytdFocusCreditos: 0,
        segmentPeerCreditos: 0,
        segmentPeerOficinas: 0,
        empCreds: new Map<string, number>(),
        entidades: new Set<string>(),
      };
      buckets.set(key, b);
    }
    return b;
  };

  let totalCreditos = 0;
  let totalDepositos = 0;
  let totalOficinas = 0;

  for (const r of rows) {
    const isCur = r.periodo_key === periodoKey;
    const isPy = r.periodo_key === prevYearKey;
    const isYtd = r.periodo_key === ytdBaseKey;
    if (!isCur && !isPy && !isYtd) continue;

    const inScope = tipoInstitucion === 'ALL' || r.tipo_institucion === tipoInstitucion;
    const isFocus = r.empresa === entidadFoco;
    const isPeer = Boolean(focusSegment && r.tipo_institucion === focusSegment && !isFocus);

    if (!inScope && !isFocus && !isPeer) continue;

    const cred = getCreditosByMoneda(r, moneda);
    const dep = getDepositosByMoneda(r, moneda);

    // Only create buckets for units present in current period (in scope or focus entity)
    if (isCur && (inScope || isFocus)) {
      const b = getOrCreateBucket(r);
      if (inScope) {
        b.creditos += cred;
        b.depositos += dep;
        b.oficinas += r.num_oficinas;
        b.entidades.add(r.empresa);
        b.empCreds.set(r.empresa, (b.empCreds.get(r.empresa) ?? 0) + cred);
        totalCreditos += cred;
        totalDepositos += dep;
        totalOficinas += r.num_oficinas;
      }
      if (isFocus) {
        b.focusCreditos += cred;
        b.focusDepositos += dep;
        b.focusOficinas += r.num_oficinas;
      }
      if (isPeer) {
        b.segmentPeerCreditos += cred;
        b.segmentPeerOficinas += r.num_oficinas;
      }
    }
  }

  // Second pass: accumulate PY, YTD, and peers for already-created active buckets
  for (const r of rows) {
    const isCur = r.periodo_key === periodoKey;
    const isPy = r.periodo_key === prevYearKey;
    const isYtd = r.periodo_key === ytdBaseKey;
    if (!isCur && !isPy && !isYtd) continue;

    const isExt = r.departamento.toLowerCase() === 'extranjero';
    const key = isExt
      ? 'EXTRANJERO'
      : nivel === 'provincia'
        ? `${r.departamento}|||${r.provincia}`
        : `${r.departamento}|||${r.provincia}|||${r.distrito}`;
    const b = buckets.get(key);
    if (!b) continue;

    const inScope = tipoInstitucion === 'ALL' || r.tipo_institucion === tipoInstitucion;
    const isFocus = r.empresa === entidadFoco;
    const isPeer = Boolean(focusSegment && r.tipo_institucion === focusSegment && !isFocus);
    const cred = getCreditosByMoneda(r, moneda);
    const dep = getDepositosByMoneda(r, moneda);

    if (isCur) {
      // Peer rows that were not inScope (when filtering by a different tipoInstitucion) were skipped in pass 1
      if (isPeer && !inScope) {
        b.segmentPeerCreditos += cred;
        b.segmentPeerOficinas += r.num_oficinas;
      }
    } else if (isPy) {
      if (inScope) {
        b.pyCreditos += cred;
        b.pyDepositos += dep;
      }
      if (isFocus) {
        b.pyFocusCreditos += cred;
      }
    } else if (isYtd) {
      if (inScope) {
        b.ytdCreditos += cred;
        b.ytdDepositos += dep;
      }
      if (isFocus) {
        b.ytdFocusCreditos += cred;
      }
    }
  }

  const results: GeoUnitAggRow[] = [];
  let extranjero: GeoUnitAggRow | null = null;

  for (const b of buckets.values()) {
    const conc = calcConcentrationMetrics(Array.from(b.empCreds.values()));
    const isWhiteSpace = !b.isExtranjero && b.focusOficinas === 0 && b.creditos > 0;
    const row: GeoUnitAggRow = {
      key: b.key,
      nivel,
      label: b.label,
      sublabel: b.sublabel,
      departamento: b.departamento,
      provincia: b.provincia,
      distrito: b.distrito,
      creditos: b.creditos,
      depositos: b.depositos,
      oficinas: b.oficinas,
      creditosYoy: calcGrowthPct(b.creditos, b.pyCreditos),
      creditosYtd: calcGrowthPct(b.creditos, b.ytdCreditos),
      depositosYoy: calcGrowthPct(b.depositos, b.pyDepositos),
      depositosYtd: calcGrowthPct(b.depositos, b.ytdDepositos),
      shareNacionalCreditos: totalCreditos > 0 ? (b.creditos / totalCreditos) * 100 : 0,
      shareNacionalDepositos: totalDepositos > 0 ? (b.depositos / totalDepositos) * 100 : 0,
      creditosPorOficina: b.oficinas > 0 ? b.creditos / b.oficinas : null,
      focusCreditos: b.focusCreditos,
      focusDepositos: b.focusDepositos,
      focusOficinas: b.focusOficinas,
      focusShare: b.creditos > 0 ? (b.focusCreditos / b.creditos) * 100 : 0,
      focusCreditosYoy: calcGrowthPct(b.focusCreditos, b.pyFocusCreditos),
      focusCreditosYtd: calcGrowthPct(b.focusCreditos, b.ytdFocusCreditos),
      hhiCreditos: conc.hhi,
      cr3Creditos: conc.cr3,
      segmentPeerCreditos: b.segmentPeerCreditos,
      segmentPeerOficinas: b.segmentPeerOficinas,
      isWhiteSpace,
      numEntidades: b.entidades.size,
    };

    if (b.isExtranjero) {
      extranjero = row;
    } else {
      results.push(row);
    }
  }

  results.sort((a, b) => b.creditos - a.creditos);
  const whiteSpace = results.filter((r) => r.isWhiteSpace);

  return {
    items: results,
    extranjero,
    totalCreditos,
    totalDepositos,
    totalOficinas,
    whiteSpace,
  };
}

