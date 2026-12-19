/**
 * Utilidades de normalización y emparejamiento entre nombres geográficos SBS
 * (Departamento / Provincia / Distrito) y las geometrías TopoJSON de pe-atlas (INEI).
 */

export function fixGeoMojibake(value: string): string {
  return String(value ?? '')
    .replace(/Ã‘/g, 'Ñ')
    .replace(/Ã±/g, 'ñ');
}

export function normalizeGeoName(value: string): string {
  return fixGeoMojibake(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

const PROV_ALIASES: Record<string, string> = {
  'CALLAO|PROV CONST DEL CALLAO': 'CALLAO|CALLAO',
  'ICA|NAZCA': 'ICA|NASCA',
};

const DIST_ALIASES: Record<string, string> = {
  'AMAZONAS|CHACHAPOYAS|CUMBA': 'AMAZONAS|UTCUBAMBA|CUMBA',
  'AMAZONAS|CHACHAPOYAS|LONYA GRANDE': 'AMAZONAS|UTCUBAMBA|LONYA GRANDE',
  'ICA|NASCA|NAZCA': 'ICA|NASCA|NASCA',
  'LIMA|LIMA|PUEBLO LIBRE MAGDALENA VIEJA': 'LIMA|LIMA|PUEBLO LIBRE',
  'TACNA|TACNA|CORONEL GREGORIO ALBARRACIN L': 'TACNA|TACNA|CORONEL GREGORIO ALBARRACIN LANCHIPA',
  'UCAYALI|ATALAYA|RAYMONDI': 'UCAYALI|ATALAYA|RAIMONDI',
};

export function toAtlasDeptKey(departamento: string): string {
  return normalizeGeoName(departamento);
}

export function toAtlasProvKey(departamento: string, provincia: string): string {
  const dep = normalizeGeoName(departamento);
  const prov = normalizeGeoName(provincia);
  const raw = `${dep}|${prov}`;
  return PROV_ALIASES[raw] ?? raw;
}

export function toAtlasDistKey(departamento: string, provincia: string, distrito: string): string {
  const provKey = toAtlasProvKey(departamento, provincia);
  const dist = normalizeGeoName(distrito);
  const raw = `${provKey}|${dist}`;
  return DIST_ALIASES[raw] ?? raw;
}

/**
 * Convierte nombres en MAYÚSCULAS del TopoJSON a formato título legible para tooltips
 * cuando un distrito/provincia no tiene presencia SBS registrada.
 */
export function formatGeoTitle(raw: string): string {
  const cleaned = fixGeoMojibake(raw).trim();
  if (!cleaned) return '';
  const lowerWords = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y', 'E', 'EN', 'EL']);
  return cleaned
    .split(/\s+/)
    .map((word, idx) => {
      const upper = word.toUpperCase();
      if (idx > 0 && lowerWords.has(upper)) return upper.toLowerCase();
      return upper.charAt(0) + upper.slice(1).toLowerCase();
    })
    .join(' ');
}
