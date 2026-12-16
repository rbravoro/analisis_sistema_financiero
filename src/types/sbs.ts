export type MonedaFilter = 'TOTAL' | 'MN' | 'ME';
export type RangoHistorico = '6M' | '12M' | '18M' | 'ALL';
export type TabId = 'panorama' | 'benchmarking' | 'fondeo' | 'geografia';

export interface PeriodoOption {
  periodo_key: number;
  periodo_anio: number;
  periodo_mes: number;
  periodo_mes_nombre: string;
}

export interface EmpresaCatalogItem {
  empresa: string;
  tipo_institucion: string;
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
  depositosYoyPct: number | null;
  depositosMomPct: number | null;
  depositosYtdPct: number | null;
  shareCreditosSistema: number;
  shareCreditosSistemaDeltaPp: number | null;
  shareCreditosSegmento: number;
  shareCreditosSegmentoDeltaPp: number | null;
  shareDepositosSistema: number;
  shareDepositosSegmento: number;
  dolarizacionCreditos: number;
  dolarizacionDepositos: number;
  ldr: number | null; // Creditos / Depositos (%)
  creditosPorOficina: number | null;
  depositosPorOficina: number | null;
  isFocus: boolean;
  isPeer: boolean;
}
