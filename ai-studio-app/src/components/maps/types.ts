import type { College, Stall } from '../../lib/api';
import type { LatLng } from './pins';

export interface MapRoute {
  /** Route line from the origin to the stall. */
  points: LatLng[];
  /** Dashed for estimates, so they never look like a surveyed path. */
  dashed: boolean;
  origin: LatLng;
}

/** Props every map provider view accepts, so they are interchangeable. */
export interface MapViewProps {
  stalls: Stall[];
  selectedId?: string | null;
  onSelect?: (stall: Stall) => void;
  /** Colleges with recorded activity, drawn as labelled campus markers. */
  colleges?: College[];
  selectedCollege?: string | null;
  onSelectCollege?: (kkCode: College) => void;
  you?: LatLng | null;
  route?: MapRoute | null;
  /** Show every stall name (true) or only the selected one (false). */
  labels?: boolean;
  /** Pan / zoom gestures and controls. */
  interactive?: boolean;
  onError: (message: string) => void;
}

export type MapProvider = 'google' | 'osm' | 'sketch';
