import { useEffect, useRef, useState } from 'react';
import type { Stall } from '../../lib/api';
import { UM_CENTER } from '../../lib/geo';
import { animateRoute, kkCodeElement, injectPinCss, pinElement, ROUTE, setCollegeState, setPinState } from './pins';
import type { MapViewProps } from './types';

declare global {
  interface Window {
    __ecoboxMapsReady?: () => void;
    gm_authFailure?: () => void;
  }
}

let loading: Promise<void> | null = null;
let authFailed = false;

/** Loads the Maps JavaScript API once. */
function loadGoogleMaps(key: string): Promise<void> {
  if (authFailed) return Promise.reject(new Error('Google Maps rejected the API key.'));
  if (window.google?.maps?.Map) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    window.__ecoboxMapsReady = () => resolve();
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&callback=__ecoboxMapsReady`;
    script.async = true;
    script.onerror = () => {
      loading = null;
      reject(new Error('Google Maps could not load.'));
    };
    document.head.appendChild(script);
    window.setTimeout(() => reject(new Error('Google Maps timed out.')), 12000);
  });
  return loading;
}

/** Muted paper-and-ink basemap that matches the EcoBox palette. */
const MAP_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#f1ede4' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#5d6b62' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#f4f1ea' }] },
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#dfe8cf' }] },
  { featureType: 'poi.school', elementType: 'geometry', stylers: [{ color: '#e7e2d4' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#fbfaf6' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#e2dccd' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#e9e2cf' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c9dccf' }] },
];

/** An HTML element pinned to a coordinate (pins, "you", route origin). */
function htmlOverlay(position: google.maps.LatLngLiteral, el: HTMLElement): google.maps.OverlayView & { setPosition: (p: google.maps.LatLngLiteral) => void } {
  class Overlay extends google.maps.OverlayView {
    private pos = position;
    onAdd() {
      this.getPanes()?.overlayMouseTarget.appendChild(el);
    }
    draw() {
      const point = this.getProjection()?.fromLatLngToDivPixel(this.pos);
      if (point) {
        el.style.left = `${point.x}px`;
        el.style.top = `${point.y}px`;
      }
    }
    onRemove() {
      el.remove();
    }
    setPosition(p: google.maps.LatLngLiteral) {
      this.pos = p;
      this.draw();
    }
  }
  return new Overlay();
}

/** Google Maps view, used when a browser key is configured. Same pins and routes as the OSM view. */
export default function GoogleMapView({ apiKey, stalls, selectedId, onSelect, colleges = [], selectedCollege, onSelectCollege, you, route, labels = true, interactive = true, onError }: MapViewProps & { apiKey: string }) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const pins = useRef(new Map<string, { overlay: google.maps.OverlayView; el: HTMLButtonElement }>());
  const kkCodePins = useRef(new Map<string, { overlay: google.maps.OverlayView; el: HTMLButtonElement }>());
  const youOverlay = useRef<ReturnType<typeof htmlOverlay> | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onSelectCollegeRef = useRef(onSelectCollege);
  onSelectCollegeRef.current = onSelectCollege;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    injectPinCss();
    let cancelled = false;
    window.gm_authFailure = () => {
      authFailed = true;
      onErrorRef.current('Google Maps rejected the API key.');
    };
    loadGoogleMaps(apiKey)
      .then(() => {
        if (cancelled || !host.current || mapRef.current) return;
        mapRef.current = new google.maps.Map(host.current, {
          center: UM_CENTER,
          zoom: 16,
          minZoom: 13,
          styles: MAP_STYLE,
          disableDefaultUI: true,
          zoomControl: interactive,
          gestureHandling: interactive ? 'cooperative' : 'none',
          keyboardShortcuts: interactive,
          clickableIcons: false,
        });
        setReady(true);
      })
      .catch((err: Error) => {
        if (!cancelled) onErrorRef.current(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [apiKey, interactive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const seen = new Set<string>();
    for (const stall of stalls) {
      seen.add(stall.locId);
      let entry = pins.current.get(stall.locId);
      if (!entry) {
        const el = pinElement(stall);
        const s: Stall = stall;
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectRef.current?.(s);
        });
        const overlay = htmlOverlay({ lat: stall.lat, lng: stall.lng }, el);
        overlay.setMap(map);
        entry = { overlay, el };
        pins.current.set(stall.locId, entry);
      } else {
        pinElement(stall, entry.el);
      }
      setPinState(entry.el, stall.locId === selectedId, labels);
    }
    for (const [id, entry] of pins.current) {
      if (!seen.has(id)) {
        entry.overlay.setMap(null);
        pins.current.delete(id);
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
      let entry = kkCodePins.current.get(kkCode.code);
      if (!entry) {
        const el = kkCodeElement(kkCode);
        const f = kkCode;
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectCollegeRef.current?.(f);
        });
        const overlay = htmlOverlay({ lat: kkCode.lat, lng: kkCode.lng }, el);
        overlay.setMap(map);
        entry = { overlay, el };
        kkCodePins.current.set(kkCode.code, entry);
      } else {
        kkCodeElement(kkCode, entry.el);
      }
      setCollegeState(entry.el, kkCode.code === selectedCollege, labels);
    }
    for (const [code, entry] of kkCodePins.current) {
      if (!seen.has(code)) {
        entry.overlay.setMap(null);
        kkCodePins.current.delete(code);
      }
    }
  }, [ready, colleges, selectedCollege, labels]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const bounds = new google.maps.LatLngBounds();
    if (route && route.points.length > 1) {
      route.points.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, { top: 72, bottom: 28, left: 90, right: 90 });
      return;
    }
    const selectedCollegePin = selectedCollege ? colleges.find((f) => f.code === selectedCollege) : undefined;
    if (selectedCollegePin) {
      map.panTo({ lat: selectedCollegePin.lat, lng: selectedCollegePin.lng });
      return;
    }
    const selected = selectedId ? stalls.find((s) => s.locId === selectedId) : undefined;
    if (selected) {
      map.panTo({ lat: selected.lat, lng: selected.lng });
      return;
    }
    const points = [
      ...stalls.map((s) => ({ lat: s.lat, lng: s.lng })),
      ...colleges.filter(c => !c.hub).map((f) => ({ lat: f.lat, lng: f.lng })),
    ];
    if (points.length > 1) {
      points.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, { top: 120, bottom: 48, left: 56, right: 56 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, route, selectedId, selectedCollege, stalls.length, colleges.length]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !route || route.points.length < 2) return;
    const casing = new google.maps.Polyline({ map, strokeColor: ROUTE.casing, strokeWeight: 10, strokeOpacity: 0.95, clickable: false, zIndex: 1 });
    const line = new google.maps.Polyline({
      map,
      strokeColor: ROUTE.ink,
      strokeWeight: 5,
      strokeOpacity: route.dashed ? 0 : 1,
      clickable: false,
      zIndex: 2,
      icons: route.dashed ? [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: ROUTE.ink, scale: 3 }, offset: '0', repeat: '12px' }] : undefined,
    });
    const originEl = document.createElement('span');
    originEl.className = 'eb-origin';
    const origin = htmlOverlay(route.origin, originEl);
    origin.setMap(map);
    const stop = animateRoute(route.points, (pts) => {
      casing.setPath(pts);
      line.setPath(pts);
    });
    return () => {
      stop();
      casing.setMap(null);
      line.setMap(null);
      origin.setMap(null);
    };
  }, [ready, route]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (!you) {
      youOverlay.current?.setMap(null);
      youOverlay.current = null;
      return;
    }
    if (!youOverlay.current) {
      const el = document.createElement('span');
      el.className = 'eb-you';
      youOverlay.current = htmlOverlay(you, el);
      youOverlay.current.setMap(map);
    } else {
      youOverlay.current.setPosition(you);
    }
  }, [ready, you]);

  return <div ref={host} className="h-full w-full bg-[#f1ede4]" role="region" aria-label="Google map of the UM colleges and the KK hub" />;
}
