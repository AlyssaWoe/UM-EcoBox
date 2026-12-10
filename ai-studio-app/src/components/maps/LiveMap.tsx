import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { useSession } from '../../lib/session';
import { Skeleton } from '../ui';
import type { MapProvider, MapViewProps } from './types';

const GoogleMapView = lazy(() => import('./GoogleMapView'));
const OsmMapView = lazy(() => import('./OsmMapView'));

// Remembered for this page load, so every map switches the same way.
let googleFailed = false;
let osmFailed = false;

function pick(hasGoogleKey: boolean): MapProvider {
  if (hasGoogleKey && !googleFailed) return 'google';
  if (!osmFailed && (typeof navigator === 'undefined' || navigator.onLine !== false)) return 'osm';
  return 'sketch';
}

interface Props extends Omit<MapViewProps, 'onError'> {
  /** Drawn when no street map can load (offline): the built-in campus sketch. */
  sketch: ReactNode;
  className?: string;
  /** Tells the parent which provider is showing, and why it switched. */
  onProviderChange?: (provider: MapProvider, reason?: string) => void;
}

/**
 * Street map with automatic provider switching:
 * Google Maps when a browser key is configured, otherwise OpenStreetMap; if
 * the chosen one fails (bad key, quota, offline) it moves to the next one,
 * and finally to the built-in campus sketch. All share one pin design.
 */
export function LiveMap({ sketch, className, onProviderChange, ...view }: Props) {
  const { config } = useSession();
  const key = config?.mapsApiKey ?? '';
  const [provider, setProvider] = useState<MapProvider>(() => pick(Boolean(key)));

  useEffect(() => {
    setProvider((p) => (p === 'sketch' ? p : pick(Boolean(key))));
  }, [key]);

  useEffect(() => {
    onProviderChange?.(provider);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider]);

  const fail = useCallback(
    (which: 'google' | 'osm') => (message: string) => {
      if (which === 'google') googleFailed = true;
      else osmFailed = true;
      const next = pick(Boolean(key));
      setProvider(next);
      onProviderChange?.(next, message);
    },
    [key, onProviderChange]
  );

  return (
    <div className={className ?? 'h-full w-full'}>
      {provider === 'sketch' ? (
        sketch
      ) : (
        <Suspense fallback={<Skeleton className="h-full w-full !rounded-none" />}>
          {provider === 'google' ? <GoogleMapView apiKey={key} {...view} onError={fail('google')} /> : <OsmMapView {...view} onError={fail('osm')} />}
        </Suspense>
      )}
    </div>
  );
}

export const PROVIDER_LABEL: Record<MapProvider, string> = { google: 'Google Maps', osm: 'OpenStreetMap', sketch: 'Campus sketch' };
