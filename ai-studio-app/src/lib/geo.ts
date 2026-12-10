import { useCallback, useEffect, useRef, useState } from 'react';

export interface GeoPoint {
  lat: number;
  lng: number;
  accuracy: number;
  source?: 'gps' | 'manual';
  label?: string;
}

export type GeoState = 'idle' | 'asking' | 'granted' | 'denied' | 'unsupported' | 'timeout' | 'unavailable';

// A selected campus starting point survives page navigation, in memory only.
let manualStart: GeoPoint | null = null;

/**
 * Browser location, kept in memory only and never stored. It is sent to the
 * Java backend just so Java can rank stalls by walking distance.
 * Location is only requested after the user taps, unless permission was
 * already granted earlier.
 */
export function useGeo() {
  const [point, setPoint] = useState<GeoPoint | null>(() => manualStart);
  const request = useRef(0);
  const [state, setState] = useState<GeoState>(() =>
    manualStart ? 'granted' : typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'idle' : 'unsupported'
  );
  useEffect(() => () => { request.current++; }, []);

  const setStartingPoint = useCallback((start: { lat: number; lng: number; label: string } | null) => {
    request.current++;
    manualStart = start ? { ...start, accuracy: 0, source: 'manual' } : null;
    setPoint(manualStart);
    setState(start ? 'granted' : 'idle');
  }, []);

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setState('unsupported');
      return;
    }
    const current = ++request.current;
    setState('asking');
    const attempt = (precise: boolean) => navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (request.current !== current) return;
          manualStart = null;
          setPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy, source: 'gps' });
          setState('granted');
        },
        (error) => {
          if (request.current !== current) return;
          if (error.code !== 1 && precise) { attempt(false); return; }
          setState(error.code === 1 ? 'denied' : error.code === 3 ? 'timeout' : 'unavailable');
        },
        { enableHighAccuracy: precise, timeout: precise ? 8000 : 12000, maximumAge: precise ? 60000 : 300000 }
      );
    attempt(true);
  }, []);

  useEffect(() => {
    if (manualStart) return;
    let cancelled = false;
    const permissions = (navigator as Navigator & { permissions?: Permissions }).permissions;
    permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((status) => {
        if (!cancelled && status.state === 'granted') locate();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [locate]);

  return { point, state, locate, setStartingPoint };
}

/** /api/locations distances are labelled estimates, never a measured walking route. */
export function walkingSummary(hub: { walkMeters?: number; walkMinutes?: number }): string {
  if (hub.walkMeters === undefined || hub.walkMinutes === undefined) return '';
  const distance = hub.walkMeters >= 1000 ? `${(hub.walkMeters / 1000).toFixed(1)} km` : `${hub.walkMeters} m`;
  return `${distance} · ${hub.walkMinutes} min walk (est.)`;
}

/** UM main campus centre. */
export const UM_CENTER = { lat: 3.1215, lng: 101.6555 };

export function isNearCampus(p: { lat: number; lng: number } | null): boolean {
  if (!p) return false;
  const dLat = (p.lat - UM_CENTER.lat) * 111_000;
  const dLng = (p.lng - UM_CENTER.lng) * 111_000 * Math.cos((UM_CENTER.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLng) < 5000;
}

/** Google Maps walking directions; opens the Maps app on phones. No key needed. */
export function directionsUrl(lat: number, lng: number, origin?: { lat: number; lng: number } | null): string {
  const params = new URLSearchParams({ api: '1', destination: `${lat},${lng}`, travelmode: 'walking' });
  if (origin && Number.isFinite(origin.lat) && Number.isFinite(origin.lng)) params.set('origin', `${origin.lat},${origin.lng}`);
  return `https://www.google.com/maps/dir/?${params}`;
}
