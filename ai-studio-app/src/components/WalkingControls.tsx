import { LocateFixed } from 'lucide-react';
import { useId } from 'react';
import { STARTING_POINTS } from '../lib/startingPoints';
import { isNearCampus, useGeo } from '../lib/geo';
import { Spinner } from './ui';

/** Device location and an explicit campus starting point both produce distances. */
export function WalkingControls({ geo, embedded = false }: { geo: ReturnType<typeof useGeo>; embedded?: boolean }) {
  const id = useId();
  const chosen = geo.point?.source === 'manual' ? STARTING_POINTS.find(c => c.name === geo.point?.label)?.code ?? '' : '';
  const outside = geo.point && !isNearCampus(geo.point);
  const failed = ['denied', 'unsupported', 'timeout', 'unavailable'].includes(geo.state);
  return <div className={embedded ? '' : 'w-full max-w-[540px] rounded-2xl border border-line bg-card/70 p-4'}>
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-[190px] flex-1">
        <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold">Walking distance from</label>
        <select id={id} className="field !min-h-[42px] text-[14px]" value={chosen} onChange={event => {
          const place = STARTING_POINTS.find(c => c.code === event.target.value);
          geo.setStartingPoint(place ? { lat: place.lat, lng: place.lng, label: place.name } : null);
        }}>
          <option value="">{geo.point?.source === 'gps' && !outside ? 'My current location' : 'Choose a starting point'}</option>
          {STARTING_POINTS.map(place => <option key={place.code} value={place.code}>{place.name}</option>)}
        </select>
      </div>
      <button type="button" className="btn btn-ghost !min-h-[42px] !px-3 text-[13px]" onClick={geo.locate} disabled={geo.state === 'asking'}>
        {geo.state === 'asking' ? <Spinner /> : <LocateFixed size={16} aria-hidden="true" />}{geo.state === 'asking' ? 'Locating…' : 'Use my location'}
      </button>
    </div>
    <p className="mt-2 text-[12px] leading-relaxed text-ink-3" role="status">
      {outside ? 'Your location is outside UM. Choose a starting point to see campus walking estimates.'
        : failed ? 'Device location is unavailable. Choose a starting point to see walking estimates.'
        : geo.point ? `Showing estimated walks from ${geo.point.source === 'manual' ? geo.point.label : 'your current location'}.`
        : 'Choose a starting point or use your location to see estimated walking distances.'}
    </p>
  </div>;
}
