export type MonedaFilter = 'TOTAL' | 'MN' | 'ME';
export type RangoHistorico = '6M' | '12M' | '18M' | 'ALL';
export type TabId = 'panorama' | 'empresa' | 'benchmarking' | 'fondeo' | 'geografia';
export type MarketLevel = 'departamento' | 'provincia' | 'distrito';
export type MarketReference = 'sistema' | 'segmento';
export type AnalysisMetric = 'creditos' | 'depositos';
export type GrowthBase = 'ytd' | 'yoy';

export interface PeriodoOption {
  periodo_key: number;
  periodo_anio: number;
  periodo_mes: number;
  periodo_mes_nombre: string;
}

export interface EmpresaCatalogItem {
  empresa: string;
  tipo_institucion: string;
  first_periodo_key?: number;
  last_periodo_key?: number;
  is_active_latest?: boolean;
}

export interface SbsCatalog {
  periodos: PeriodoOption[];
  tipos_institucion: string[];
  empresas: EmpresaCatalogItem[];
  departamentos: string[];
}

export interface SbsEntidadPeriodoRow {
  periodo_anio: number;
  periodo_mes: number;
  periodo_key: number;
  periodo_mes_nombre: string;
  tipo_institucion: string;
  empresa: string;
  num_oficinas: number;
  num_registros: number;
  depositos_vista_mn: number;
  depositos_vista_me: number;
  depositos_vista_total: number;
  depositos_ahorro_mn: number;
  depositos_ahorro_me: number;
  depositos_ahorro_total: number;
  depositos_plazo_mn: number;
  depositos_plazo_me: number;
  depositos_plazo_total: number;
  total_depositos_mn: number;
  total_depositos_me: number;
  total_depositos: number;
  creditos_directos_mn: number;
  creditos_directos_me: number;
  total_creditos_directos: number;
}

export interface SbsEntidadDeptoRow extends SbsEntidadPeriodoRow {
  departamento: string;
}

export interface SbsGeoDetalleRow {
  periodo_anio: number;
  periodo_mes: number;
  periodo_key: number;
  tipo_institucion: string;
  empresa: string;
  departamento: string;
  provincia: string;
  distrito: string;
  num_oficinas: number;
  total_depositos_mn: number;
  total_depositos_me: number;
  total_depositos: number;
  creditos_directos_mn: number;
  creditos_directos_me: number;
  total_creditos_directos: number;
}

export interface DashboardFilters {
  periodoKey: number;
  rango: RangoHistorico;
  tipoInstitucion: string; // 'ALL' | 'Bancos' | 'CMACs' | 'CRACs' | ...
  entidadFoco: string;     // default: 'CRAC LOS ANDES'
  pares: string[];         // custom peers; empty => default segment peers
  departamento: string;    // 'ALL' | department name
  moneda: MonedaFilter;
}

export interface GrowthMetric {
  current: number;
  prevMonth: number | null;
  prevYear: number | null;
  ytdBase: number | null;
  momPct: number | null;
  yoyPct: number | null;
  ytdPct: number | null;
}

export interface EntityComputedRow {
  empresa: string;
  tipo_institucion: string;
  creditos: number;
  depositos: number;
  vista: number;
  ahorro: number;
  plazo: number;
  oficinas: number;
  creditosYoyPct: number | null;
  creditosMomPct: number | null;
  creditosYtdPct: number | null;
  creditos3mAnnPct: number | null;
  creditosMomentumPp: number | null;
  depositosYoyPct: number | null;
  depositosMomPct: number | null;
  depositosYtdPct: number | null;
  shareCreditosSistema: number;
  shareCreditosSistemaDeltaPp: number | null;
  shareCreditosSistemaYtdDeltaPp: number | null;
  shareCreditosSegmento: number;
  shareCreditosSegmentoDeltaPp: number | null;
  shareCreditosSegmentoYtdDeltaPp: number | null;
  shareDepositosSistema: number;
  shareDepositosSegmento: number;
  dolarizacionCreditos: number;
  dolarizacionDepositos: number;
  dolarizacionGapPp: number;
  casaPct: number;
  casaDeltaYtdPp: number | null;
  ldr: number | null; // Creditos / Depositos (%)
  ldrMn: number | null;
  ldrMe: number | null;
  brechaFondeo: number; // Depositos - Creditos (miles S/)
  creditosPorOficina: number | null;
  depositosPorOficina: number | null;
  contribucionSegmentoYtdPp: number | null;
  contribucionSegmentoYoyPp: number | null;
  contribucionSistemaYtdPp: number | null;
  contribucionSistemaYoyPp: number | null;
  isFocus: boolean;
  isPeer: boolean;
}

export interface MultiCurrencyAmount {
  credTotal: number;
  credMn: number;
  credMe: number;
  depTotal: number;
  depMn: number;
  depMe: number;
  oficinas: number;
}

export interface SameOfficeCurrencyAmounts {
  credTotal: number;
  credMn: number;
  credMe: number;
  depTotal: number;
  depMn: number;
  depMe: number;
}

export interface SameOfficeDecomposition {
  sameOfficesCount: number;
  newOfficesCount: number;
  closedOfficesCount: number;
  sameCur: SameOfficeCurrencyAmounts;
  sameBase: SameOfficeCurrencyAmounts;
  newCur: SameOfficeCurrencyAmounts;
  closedBase: SameOfficeCurrencyAmounts;
}

export interface PeriodTripleAmounts {
  cur: MultiCurrencyAmount;
  ytd: MultiCurrencyAmount;
  py: MultiCurrencyAmount;
}

export interface EmpresaMarketRawRow {
  key: string;
  label: string;
  departamento: string;
  provincia?: string;
  distrito?: string;
  empresa: PeriodTripleAmounts;
  sistema: PeriodTripleAmounts;
  segmento: PeriodTripleAmounts;
}

export interface EmpresaMercadosPayload {
  empresa: string;
  tipoInstitucion: string;
  periodoKey: number;
  ytdBaseKey: number;
  prevYearKey: number;
  nivel: MarketLevel;
  departamentoFilter: string;
  mercados: EmpresaMarketRawRow[];
  sameOffice?: {
    ytd: SameOfficeDecomposition | null;
    yoy: SameOfficeDecomposition | null;
  };
}

export interface GeoUnitAggRow {
  key: string;
  nivel: MarketLevel;
  label: string;
  sublabel?: string;
  departamento: string;
  provincia?: string;
  distrito?: string;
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
  focusShare: number;
  focusCreditosYoy: number | null;
  focusCreditosYtd: number | null;
  hhiCreditos: number;
  cr3Creditos: number;
  segmentPeerCreditos: number;
  segmentPeerOficinas: number;
  isWhiteSpace: boolean;
  numEntidades: number;
}

export interface GeoLevelSummaryResult {
  items: GeoUnitAggRow[];
  extranjero: GeoUnitAggRow | null;
  totalCreditos: number;
  totalDepositos: number;
  totalOficinas: number;
  whiteSpace: GeoUnitAggRow[];
}

export interface GeoNivelApiPayload {
  periodoKey: number;
  prevYearKey: number;
  ytdBaseKey: number;
  tipoInstitucion: string;
  entidadFoco: string;
  moneda: MonedaFilter;
  provincias: GeoLevelSummaryResult;
  distritos: GeoLevelSummaryResult;
}

