export interface ParsedMapCoordinates {
  lat: number;
  lng: number;
  label?: string;
}

export const RIONEGRO_DEFAULT_CENTER = {
  lat: 6.1536,
  lng: -75.3742,
};

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Extrae latitud y longitud de:
 * - Coordenadas directas: "6.1536, -75.3742" o "6.1536 -75.3742"
 * - Enlaces de Google Maps:
 *   - https://www.google.com/maps/place/Estadio+Alberto+Grisales/@6.1536,-75.3742,17z/...
 *   - ...!3d6.1536!4d-75.3742...
 *   - https://maps.google.com/?q=6.1536,-75.3742
 *   - https://www.google.com/maps/search/?api=1&query=6.1536,-75.3742
 *   - https://www.google.com/maps/dir/?api=1&destination=6.1536,-75.3742
 * - Enlaces geo:6.1536,-75.3742
 */
export function parseMapInput(rawInput: string): ParsedMapCoordinates | null {
  const text = rawInput.trim();
  if (!text) return null;

  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    decoded = text;
  }

  // Extraer posible nombre desde /maps/place/<Nombre>/@...
  let label: string | undefined;
  const placeMatch = decoded.match(/\/maps\/place\/([^/@?]+)/i);
  if (placeMatch?.[1]) {
    const cleaned = placeMatch[1].replace(/\+/g, ' ').trim();
    if (cleaned && !/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(cleaned)) {
      label = cleaned;
    }
  }

  // 1. Priorizar !3dLAT!4dLNG (pin exacto en URLs largas de Google Maps, más preciso que el centro @lat,lng)
  const bangMatch = decoded.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (bangMatch) {
    const lat = parseFloat(bangMatch[1]);
    const lng = parseFloat(bangMatch[2]);
    if (isValidLatLng(lat, lng)) {
      return { lat, lng, label };
    }
  }

  // 2. Patrón /@lat,lng
  const atMatch = decoded.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (isValidLatLng(lat, lng)) {
      return { lat, lng, label };
    }
  }

  // 3. Query params: q=, query=, ll=, destination=, center=
  const queryMatch = decoded.match(
    /[?&](?:q|query|ll|destination|center)=(?:loc:)?(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)/i
  );
  if (queryMatch) {
    const lat = parseFloat(queryMatch[1]);
    const lng = parseFloat(queryMatch[2]);
    if (isValidLatLng(lat, lng)) {
      return { lat, lng, label };
    }
  }

  // 4. Esquema geo:lat,lng
  const geoMatch = decoded.match(/^geo:(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i);
  if (geoMatch) {
    const lat = parseFloat(geoMatch[1]);
    const lng = parseFloat(geoMatch[2]);
    if (isValidLatLng(lat, lng)) {
      return { lat, lng, label };
    }
  }

  // 5. Coordenadas directas: "6.1536, -75.3742"
  const directMatch = decoded.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (directMatch) {
    const lat = parseFloat(directMatch[1]);
    const lng = parseFloat(directMatch[2]);
    if (isValidLatLng(lat, lng)) {
      return { lat, lng };
    }
  }

  return null;
}

export function formatCoord(value: number): string {
  return value.toFixed(6);
}

export function buildGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${formatCoord(lat)},${formatCoord(lng)}`;
}

export const VENUE_COORD_DUPLICATE_TOLERANCE = 0.00005;

export function normalizeVenueText(value: string): string {
  return value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function areSameCoordinates(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): boolean {
  return (
    Math.abs(lat1 - lat2) < VENUE_COORD_DUPLICATE_TOLERANCE &&
    Math.abs(lng1 - lng2) < VENUE_COORD_DUPLICATE_TOLERANCE
  );
}

const GENERIC_MUNICIPAL_ADDRESSES = new Set([
  'rionegro',
  'rionegro antioquia',
  'rionegro antioquia colombia',
  'antioquia',
  'antioquia colombia',
  'colombia',
]);

export function isGenericMunicipalAddress(value: string): boolean {
  const normalized = normalizeVenueText(value)
    .replace(/[,.;-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return !normalized || GENERIC_MUNICIPAL_ADDRESSES.has(normalized);
}
