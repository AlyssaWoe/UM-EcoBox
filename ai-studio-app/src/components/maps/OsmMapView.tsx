import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { UM_CENTER } from '../../lib/geo';
import { animateRoute, kkCodeElement, injectPinCss, pinElement, ROUTE, setCollegeState, setPinState } from './pins';
import type { MapViewProps } from './types';

/**
 * OpenStreetMap view (Leaflet). Used automatically when no Google Maps key is
 * configured or Google fails. Tiles are tinted to the EcoBox paper-and-ink
 * palette; pins and routes are the same as on the Google view.
 */
const OSM_CSS = `
.eb-osm{background:#ebe6da;font-family:Geist,system-ui,sans-serif}
.eb-osm .eb-osm-tiles{filter:grayscale(.55) sepia(.32) hue-rotate(28deg) saturate(.95) brightness(1.06) contrast(.9)}
.eb-osm .leaflet-marker-icon.eb-divicon{background:none;border:0;overflow:visible}
.eb-osm .leaflet-control-zoom{border:1px solid rgb(19 37 27/.12)!important;border-radius:14px!important;overflow:hidden;box-shadow:0 8px 24px -14px rgb(19 37 27/.5)!important}
.eb-osm .leaflet-control-zoom a{width:36px!important;height:36px!important;line-height:34px!important;color:#13251b!important;background:#fbfaf6!important;border-color:rgb(19 37 27/.1)!important;font:500 18px Geist,system-ui,sans-serif!important}
.eb-osm .leaflet-control-zoom a:hover{background:#ebe6da!important}
.eb-osm .leaflet-control-attribution{background:rgb(251 250 246/.85)!important;color:#66756b!important;font-size:10.5px!important;padding:2px 8px!important;border-top-left-radius:10px}
.eb-osm .leaflet-control-attribution a{color:#1d6a43!important}
.eb-osm .leaflet-container:focus,.eb-osm:focus{outline:none}
`;

let cssInjected = false;
function injectCss() {
  injectPinCss();
  if (cssInjected) return;
  cssInjected = true;
  const style = document.createElement('style');
  style.textContent = OSM_CSS;
  document.head.appendChild(style);
}

export default function OsmMapView({ stalls, selectedId, onSelect, colleges = [], selectedCollege, onSelectCollege, you, route, labels = true, interactive = true, onError }: MapViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markers = useRef(new Map<string, { marker: L.Marker; el: HTMLButtonElement }>());
  const kkCodeMarkers = useRef(new Map<string, { marker: L.Marker; el: HTMLButtonElement }>());
  const youMarker = useRef<L.Marker | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onSelectCollegeRef = useRef(onSelectCollege);
  onSelectCollegeRef.current = onSelectCollege;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    injectCss();
    if (!host.current || mapRef.current) return;
    const map = L.map(host.current, {
      center: [UM_CENTER.lat, UM_CENTER.lng],
      zoom: 16,
      minZoom: 13,
      maxZoom: 19,
      zoomControl: interactive,
      dragging: interactive,
      touchZoom: interactive,
      doubleClickZoom: interactive,
      scrollWheelZoom: false,
      boxZoom: false,
      keyboard: interactive,
      zoomSnap: 0.25,
      attributionControl: true,
    });
    map.attributionControl.setPrefix(false);
    if (interactive) map.zoomControl.setPosition('bottomright');
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      className: 'eb-osm-tiles',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);
    // Switch away if tiles cannot load at all (offline, blocked).
    let loaded = 0;
    let errors = 0;
    tiles.on('tileload', () => loaded++);
    tiles.on('tileerror', () => {
      errors++;
      if (loaded === 0 && errors >= 4) onErrorRef.current('OpenStreetMap tiles could not load.');
    });
    const timeout = window.setTimeout(() => {
      if (loaded === 0) onErrorRef.current('OpenStreetMap did not respond.');
    }, 9000);
    mapRef.current = map;
    setReady(true);
    return () => {
      window.clearTimeout(timeout);
      map.remove();
      mapRef.current = null;
      markers.current.clear();
      kkCodeMarkers.current.clear();
      youMarker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stall pins, kept in sync with Java data.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const seen = new Set<string>();
    for (const stall of stalls) {
      seen.add(stall.locId);
      let entry = markers.current.get(stall.locId);
      if (!entry) {
        const el = pinElement(stall);
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectRef.current?.(stall);
        });
        const marker = L.marker([stall.lat, stall.lng], {
          icon: L.divIcon({ className: 'eb-divicon', html: el, iconSize: [0, 0] }),
          keyboard: false,
          riseOnHover: true,
        }).addTo(map);
        entry = { marker, el };
        markers.current.set(stall.locId, entry);
      } else {
        pinElement(stall, entry.el);
      }
      setPinState(entry.el, stall.locId === selectedId, labels);
      entry.marker.setZIndexOffset(stall.locId === selectedId ? 1000 : 0);
    }
    for (const [id, entry] of markers.current) {
      if (!seen.has(id)) {
        entry.marker.remove();
        markers.current.delete(id);
      }
    }
  }, [ready, stalls, selectedId, labels]);

  // College markers: short name and a crown for the top 3; counts appear when selected.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const seen = new Set<string>();
    for (const kkCode of colleges.filter(c => !c.hub)) {
      seen.add(kkCode.code);
      let entry = kkCodeMarkers.current.get(kkCode.code);
      if (!entry) {
        const el = kkCodeElement(kkCode);
        const f = kkCode;
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectCollegeRef.current?.(f);
        });
        const marker = L.marker([kkCode.lat, kkCode.lng], {
          icon: L.divIcon({ className: 'eb-divicon', html: el, iconSize: [0, 0] }),
          keyboard: false,
          riseOnHover: true,
          zIndexOffset: 100,
        }).addTo(map);
        entry = { marker, el };
        kkCodeMarkers.current.set(kkCode.code, entry);
      } else {
        kkCodeElement(kkCode, entry.el);
      }
      setCollegeState(entry.el, kkCode.code === selectedCollege, labels);
    }
    for (const [code, entry] of kkCodeMarkers.current) {
      if (!seen.has(code)) {
        entry.marker.remove();
        kkCodeMarkers.current.delete(code);
      }
    }
  }, [ready, colleges, selectedCollege, labels]);

  // Frame: the route if there is one, otherwise all pins; pan to a selection.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (route && route.points.length > 1) {
      map.fitBounds(L.latLngBounds(route.points.map((p) => [p.lat, p.lng] as L.LatLngTuple)), { paddingTopLeft: [90, 72], paddingBottomRight: [90, 28], maxZoom: 18 });
      return;
    }
    const selectedCollegePin = selectedCollege ? colleges.find((f) => f.code === selectedCollege) : undefined;
    if (selectedCollegePin) {
      map.flyTo([selectedCollegePin.lat, selectedCollegePin.lng], Math.max(map.getZoom(), 16), { duration: 0.6 });
      return;
    }
    const selected = selectedId ? stalls.find((s) => s.locId === selectedId) : undefined;
    const points: L.LatLngTuple[] = [
      ...stalls.map((s) => [s.lat, s.lng] as L.LatLngTuple),
      ...colleges.filter(c => !c.hub).map((f) => [f.lat, f.lng] as L.LatLngTuple),
    ];
    if (selected) {
      map.flyTo([selected.lat, selected.lng], Math.max(map.getZoom(), 16.5), { duration: 0.6 });
    } else if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), { paddingTopLeft: [56, 120], paddingBottomRight: [56, 48], maxZoom: 16 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, route, selectedId, selectedCollege, stalls.length, colleges.length]);

  // Walking route, drawn progressively.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !route || route.points.length < 2) return;
    const casing = L.polyline([], { color: ROUTE.casing, weight: 10, opacity: 0.95, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(map);
    const line = L.polyline([], {
      color: ROUTE.ink,
      weight: 5,
      lineCap: 'round',
      lineJoin: 'round',
      dashArray: route.dashed ? '1 10' : undefined,
      interactive: false,
    }).addTo(map);
    const origin = L.marker([route.origin.lat, route.origin.lng], {
      icon: L.divIcon({ className: 'eb-divicon', html: '<span class="eb-origin"></span>', iconSize: [0, 0] }),
      interactive: false,
      keyboard: false,
    }).addTo(map);
    const stop = animateRoute(route.points, (pts) => {
      const ll = pts.map((p) => [p.lat, p.lng] as L.LatLngTuple);
      casing.setLatLngs(ll);
      line.setLatLngs(ll);
    });
    return () => {
      stop();
      casing.remove();
      line.remove();
      origin.remove();
    };
  }, [ready, route]);

  // "You are here".
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (!you) {
      youMarker.current?.remove();
      youMarker.current = null;
      return;
    }
    if (!youMarker.current) {
      youMarker.current = L.marker([you.lat, you.lng], {
        icon: L.divIcon({ className: 'eb-divicon', html: '<span class="eb-you"></span>', iconSize: [0, 0] }),
        interactive: false,
        keyboard: false,
        zIndexOffset: 500,
      }).addTo(map);
    } else {
      youMarker.current.setLatLng([you.lat, you.lng]);
    }
  }, [ready, you]);

  return <div ref={host} className="eb-osm h-full w-full" role="region" aria-label="OpenStreetMap map of the UM colleges and the KK hub" />;
}
