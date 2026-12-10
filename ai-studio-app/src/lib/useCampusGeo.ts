import { useEffect, useState } from 'react';

type GeoModule = typeof import('./campus-geo');

let cache: GeoModule | null = null;
let pending: Promise<GeoModule> | null = null;

/** Loads the OpenStreetMap-derived campus geometry once, as its own chunk. */
export function loadCampusGeo(): Promise<GeoModule> {
  if (cache) return Promise.resolve(cache);
  pending ??= import('./campus-geo').then((m) => (cache = m));
  return pending;
}

/** The campus geometry, or null for the first moment while it loads. */
export function useCampusGeo(): GeoModule | null {
  const [geo, setGeo] = useState<GeoModule | null>(cache);
  useEffect(() => {
    if (geo) return;
    let alive = true;
    loadCampusGeo().then((m) => alive && setGeo(m));
    return () => {
      alive = false;
    };
  }, [geo]);
  return geo;
}
