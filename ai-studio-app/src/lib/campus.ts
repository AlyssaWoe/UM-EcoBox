/** Existing campus coordinates; confirm exact KK counter positions before launch. */
export const COLLEGES = [
  {
    "code": "KK1",
    "short": "KK1",
    "name": "Kolej Kediaman Pertama (KK1)",
    "lat": 3.1174119,
    "lng": 101.6593829,
    "hub": true
  },
  {
    "code": "KK2",
    "short": "KK2",
    "name": "Kolej Kediaman Tuanku Bahiyah (KK2)",
    "lat": 3.1176356,
    "lng": 101.6572283,
    "hub": true
  },
  {
    "code": "KK3",
    "short": "KK3",
    "name": "Kolej Kediaman Tuanku Kurshiah (KK3)",
    "lat": 3.1240943,
    "lng": 101.6504647,
    "hub": true
  },
  {
    "code": "KK4",
    "short": "KK4",
    "name": "Kolej Kediaman Bestari (KK4)",
    "lat": 3.1250431,
    "lng": 101.6493967,
    "hub": true
  },
  {
    "code": "KK5",
    "short": "KK5",
    "name": "Kolej Kediaman Dayasari (KK5)",
    "lat": 3.1275159,
    "lng": 101.6585124,
    "hub": true
  },
  {
    "code": "KK6",
    "short": "KK6",
    "name": "Kolej Kediaman Ibnu Sina (KK6)",
    "lat": 3.1150023,
    "lng": 101.6550284,
    "hub": true
  },
  {
    "code": "KK7",
    "short": "KK7",
    "name": "Kolej Kediaman Za'ba (KK7)",
    "lat": 3.1262029,
    "lng": 101.6506193,
    "hub": true
  },
  {
    "code": "KK8",
    "short": "KK8",
    "name": "Kolej Kediaman Kinabalu (KK8)",
    "lat": 3.1298951,
    "lng": 101.649322,
    "hub": true
  },
  {
    "code": "KK9",
    "short": "KK9",
    "name": "Kolej Kediaman Tun Syed Zahiruddin (KK9)",
    "lat": 3.1211905,
    "lng": 101.6454484,
    "hub": false
  },
  {
    "code": "KK10",
    "short": "KK10",
    "name": "Kolej Kediaman Tun Ahmad Zaidi (KK10)",
    "lat": 3.1311017,
    "lng": 101.6503828,
    "hub": true
  },
  {
    "code": "KK11",
    "short": "KK11",
    "name": "Kolej Kediaman Raja Ungku Aziz (KK11)",
    "lat": 3.1295165,
    "lng": 101.6608715,
    "hub": true
  },
  {
    "code": "KK12",
    "short": "KK12",
    "name": "Kolej Kediaman Raja Dr. Nazrin Shah (KK12)",
    "lat": 3.1254031,
    "lng": 101.6606876,
    "hub": true
  },
  {
    "code": "KK13",
    "short": "KK13",
    "name": "Kolej Kediaman Ke-13 (KK13)",
    "lat": 3.1203465,
    "lng": 101.6402973,
    "hub": false
  }
] as const;
export const COLLEGE_SUGGESTIONS = COLLEGES.map(c => c.code);

/** Drawing window around campus (degrees). */
// Equal spans in degrees ≈ equal metres this close to the equator, so the map stays to scale.
export const BOUNDS = { minLat: 3.1075, maxLat: 3.1355, minLng: 101.6415, maxLng: 101.6695 };
export const VIEW = { w: 1000, h: 1000 };

/** Equirectangular projection into the 1000x1000 SVG view box (fine at this scale). */
export function project(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * VIEW.w;
  const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * VIEW.h * (VIEW.w / VIEW.h);
  return { x, y };
}

/** Metres represented by one SVG unit (for the scale bar). */
export const METRES_PER_UNIT = ((BOUNDS.maxLng - BOUNDS.minLng) * 111_320 * Math.cos((3.1215 * Math.PI) / 180)) / VIEW.w;

/** Smooth path through points (Catmull-Rom converted to cubic Béziers). */
export function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length < 2) return '';
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

