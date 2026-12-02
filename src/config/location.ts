import * as Location from 'expo-location';
import { Platform } from 'react-native';

export type PawsyLocation = {
  latitude: number;
  longitude: number;
  ciudad: string | null;
  colonia: string | null;
  calle: string | null;
  label: string;
};

export type SharedChatLocation = Pick<PawsyLocation, 'latitude' | 'longitude' | 'label'>;

const SHARED_LOCATION_PREFIX = '[[PAWSY_LOCATION|';

async function ensureForegroundPermission() {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') {
    throw new Error('Permite el acceso a la ubicación mientras usas Pawsy para calcular distancias.');
  }
}

function mapAddress(
  latitude: number,
  longitude: number,
  address?: Location.LocationGeocodedAddress,
): PawsyLocation {
  const ciudad = address?.city || address?.region || null;
  const colonia = address?.district || address?.subregion || null;
  const calle = address?.street || null;
  const label = [calle, colonia, ciudad]
    .filter((part, index, parts) => !!part && parts.indexOf(part) === index)
    .join(', ') || 'Ubicación actual';

  return {
    latitude,
    longitude,
    ciudad: ciudad ? ciudad.slice(0, 100) : null,
    colonia: colonia ? colonia.slice(0, 100) : null,
    calle: calle ? calle.slice(0, 100) : null,
    label,
  };
}

async function reverseGeocode(latitude: number, longitude: number) {
  if (Platform.OS === 'web') {
    return mapAddress(latitude, longitude);
  }

  const addresses = await Location.reverseGeocodeAsync({ latitude, longitude });
  return mapAddress(latitude, longitude, addresses[0]);
}

export async function reverseGeocodeCoordinates(latitude: number, longitude: number) {
  await ensureForegroundPermission();
  return reverseGeocode(latitude, longitude);
}

export async function getCurrentDeviceLocation() {
  await ensureForegroundPermission();
  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  return reverseGeocode(position.coords.latitude, position.coords.longitude);
}

export function formatPublicationAddress(
  parts: Array<string | null | undefined>,
  fallback = 'Ubicación no disponible',
): string {
  const values = parts
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .map((part) => part.trim());

  if (values.some((value) => /^(?:ubicaci[oó]n\s*)?-?\d{1,2}(?:\.\d+)?\s*,\s*-?\d{1,3}(?:\.\d+)?$/i.test(value))) {
    return fallback;
  }

  return [...new Set(values)].join(', ') || fallback;
}

export function createSharedLocationMessage(location: SharedChatLocation): string {
  return `${SHARED_LOCATION_PREFIX}${location.latitude}|${location.longitude}|${encodeURIComponent(location.label)}]]`;
}

export function parseSharedLocationMessage(content: string): SharedChatLocation | null {
  const match = content.match(/^\[\[PAWSY_LOCATION\|(-?\d+(?:\.\d+)?)\|(-?\d+(?:\.\d+)?)\|([^\]]*)\]\]$/);
  if (!match) return null;

  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    return null;
  }

  try {
    return {
      latitude,
      longitude,
      label: decodeURIComponent(match[3]) || 'Ubicación actual',
    };
  } catch {
    return null;
  }
}

export function getSharedLocationMapUrl(location: SharedChatLocation): string {
  return `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`;
}
