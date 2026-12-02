const addressCoordinatePattern = /^ubicaci[oó]n\s+(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/i;
const rawCoordinatePattern = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/;
const cache = new Map();
const pendingRequests = new Map();

function isValidCoordinates(latitude, longitude) {
  return Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180;
}

function parseCoordinateAddress(value) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(addressCoordinatePattern) || value.trim().match(rawCoordinatePattern);
  if (!match) return null;

  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  return isValidCoordinates(latitude, longitude) ? { latitude, longitude } : null;
}

function isCoordinateAddress(values) {
  return values.some((value) => parseCoordinateAddress(value) !== null);
}

function isNominatimConfigured() {
  return Boolean(process.env.NOMINATIM_BASE_URL?.trim());
}

function getCoordinates(location) {
  const rawLatitude = location.ubicacion_latitud ?? location.latitud;
  const rawLongitude = location.ubicacion_longitud ?? location.longitud;
  if (rawLatitude !== null && rawLatitude !== undefined && rawLatitude !== '' &&
      rawLongitude !== null && rawLongitude !== undefined && rawLongitude !== '') {
    const latitude = Number(rawLatitude);
    const longitude = Number(rawLongitude);
    if (isValidCoordinates(latitude, longitude)) return { latitude, longitude };
  }

  for (const value of [location.calle, location.colonia, location.ciudad]) {
    const parsed = parseCoordinateAddress(value);
    if (parsed) return parsed;
  }
  return null;
}

function firstAddressValue(...values) {
  return values.find((value) => typeof value === 'string' && value.trim())?.trim() || null;
}

function getNominatimReverseUrl(latitude, longitude) {
  const configuredUrl = process.env.NOMINATIM_BASE_URL?.trim();
  if (!configuredUrl) {
    throw new Error('Configura NOMINATIM_BASE_URL con la URL de tu instancia autoalojada.');
  }

  let baseUrl;
  try {
    baseUrl = new URL(configuredUrl);
  } catch {
    throw new Error('NOMINATIM_BASE_URL no contiene una URL válida.');
  }

  if (!['http:', 'https:'].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password) {
    throw new Error('NOMINATIM_BASE_URL debe usar HTTP o HTTPS y no incluir credenciales.');
  }

  baseUrl.search = '';
  baseUrl.hash = '';
  if (!baseUrl.pathname.endsWith('/')) baseUrl.pathname += '/';

  const url = new URL('reverse', baseUrl);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('lat', String(latitude));
  url.searchParams.set('lon', String(longitude));
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('accept-language', 'es');
  return url;
}

async function requestAddress(latitude, longitude) {
  const url = getNominatimReverseUrl(latitude, longitude);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': process.env.NOMINATIM_USER_AGENT || 'PawsyApp/1.0',
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new Error(`La instancia de geocodificación respondió con HTTP ${response.status}.`);
  }

  const result = await response.json();
  const address = result?.address;
  const resolvedAddress = {
    calle: firstAddressValue(address?.road, address?.pedestrian, address?.residential, address?.footway, address?.path),
    colonia: firstAddressValue(
      address?.neighbourhood,
      address?.suburb,
      address?.quarter,
      address?.city_district,
    ),
    ciudad: firstAddressValue(
      address?.city,
      address?.town,
      address?.village,
      address?.municipality,
      address?.county,
      address?.state,
    ),
  };

  if (!resolvedAddress.calle || !resolvedAddress.ciudad) {
    throw new Error('La instancia de geocodificación no encontró calle y ciudad para esta ubicación.');
  }

  return {
    calle: resolvedAddress.calle.slice(0, 100),
    colonia: resolvedAddress.colonia?.slice(0, 100) || null,
    ciudad: resolvedAddress.ciudad.slice(0, 100),
  };
}

async function reverseGeocodeCoordinates(latitude, longitude) {
  if (!isValidCoordinates(latitude, longitude)) {
    throw new Error('Las coordenadas para resolver la dirección no son válidas.');
  }

  const cacheKey = `${latitude.toFixed(6)},${longitude.toFixed(6)}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  if (pendingRequests.has(cacheKey)) return pendingRequests.get(cacheKey);

  const request = requestAddress(latitude, longitude)
    .then((address) => {
      if (cache.size >= 500) cache.delete(cache.keys().next().value);
      cache.set(cacheKey, address);
      return address;
    })
    .finally(() => pendingRequests.delete(cacheKey));

  pendingRequests.set(cacheKey, request);
  return request;
}

module.exports = {
  getCoordinates,
  isNominatimConfigured,
  isCoordinateAddress,
  parseCoordinateAddress,
  reverseGeocodeCoordinates,
};
