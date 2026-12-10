"""Builds ai-studio-app/src/lib/campus-geo.ts from OpenStreetMap data (geo.json).

Everything is projected once into the 1000x1000 map box used by CampusMap, simplified
(Ramer-Douglas-Peucker) and merged into one SVG path string per layer.
Data (c) OpenStreetMap contributors, ODbL.
"""
import json
import math
import sys
import urllib.request

HERE = r'C:\Users\Hanz\AppData\Local\Temp\claude\787b3dc64b0fba60\dc2f7c33-895a-4838-af16-31b79dee0b7a\scratchpad\osm'
OUT = r'C:\Users\Hanz\Downloads\UM-EcoBox\UM-EcoBox\ai-studio-app\src\lib\campus-geo.ts'

B = dict(minLat=3.1075, maxLat=3.1355, minLng=101.6415, maxLng=101.6695)

def proj(lat, lng):
    x = (lng - B['minLng']) / (B['maxLng'] - B['minLng']) * 1000
    y = (B['maxLat'] - lat) / (B['maxLat'] - B['minLat']) * 1000
    return (x, y)

def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    dx, dy = x2 - x1, y2 - y1
    norm = math.hypot(dx, dy) or 1e-9
    best, idx = 0, 0
    for i in range(1, len(pts) - 1):
        x0, y0 = pts[i]
        d = abs(dy * x0 - dx * y0 + x2 * y1 - y2 * x1) / norm if norm > 1e-9 else math.hypot(x0 - x1, y0 - y1)
        if d > best:
            best, idx = d, i
    if best > eps:
        return rdp(pts[:idx + 1], eps)[:-1] + rdp(pts[idx:], eps)
    return [pts[0], pts[-1]]

def length(pts):
    return sum(math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1))

def area(pts):
    a = 0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2

def inside_view(pts, margin=60):
    return any(-margin <= x <= 1000 + margin and -margin <= y <= 1000 + margin for x, y in pts)

def fmt(v):
    return str(int(round(v)))

def path_d(polys, closed):
    """Absolute move, then relative line deltas (short numbers compress well)."""
    out = []
    for pts in polys:
        r = [(int(round(x)), int(round(y))) for x, y in pts]
        seg = 'M%d %d' % r[0]
        prev = r[0]
        n = 0
        for p in r[1:]:
            dx, dy = p[0] - prev[0], p[1] - prev[1]
            if dx == 0 and dy == 0:
                continue
            seg += 'l%d %d' % (dx, dy)
            prev = p
            n += 1
        if closed:
            seg += 'z'
        if n >= (2 if closed else 1):
            out.append(seg)
    return ''.join(out)

def geom(e):
    return [proj(p['lat'], p['lon']) for p in e.get('geometry', []) if p]

def rings_from_relation(e):
    """Join outer member ways into closed rings."""
    parts = [[proj(p['lat'], p['lon']) for p in m.get('geometry', [])] for m in e.get('members', []) if m.get('role') in ('outer', '') and m.get('geometry')]
    rings = []
    while parts:
        ring = parts.pop(0)
        changed = True
        while changed and ring[0] != ring[-1]:
            changed = False
            for i, p in enumerate(parts):
                if math.dist(p[0], ring[-1]) < 0.01:
                    ring += p[1:]; parts.pop(i); changed = True; break
                if math.dist(p[-1], ring[-1]) < 0.01:
                    ring += p[::-1][1:]; parts.pop(i); changed = True; break
        rings.append(ring)
    return rings

d = json.load(open(HERE + r'\geo.json', encoding='utf-8'))
layers = {k: [] for k in ['primary', 'secondary', 'minor', 'service', 'path', 'green', 'pitch', 'water', 'building', 'campus']}
building_candidates = []

for e in d['elements']:
    t = e.get('tags', {})
    if e['type'] == 'relation':
        rings = rings_from_relation(e)
        kind = None
        if t.get('natural') == 'water':
            kind = 'water'
        elif t.get('natural') == 'wood' or t.get('landuse') in ('forest', 'nature_reserve') or t.get('leisure') == 'nature_reserve':
            kind = 'green'
        elif t.get('amenity') == 'university' or t.get('landuse') == 'university':
            kind = 'campus'
        if kind:
            for r in rings:
                if len(r) > 3 and inside_view(r):
                    layers[kind].append(rdp(r, 3.0))
        continue
    pts = geom(e)
    if len(pts) < 2 or not inside_view(pts):
        continue
    hw = t.get('highway')
    if hw:
        cls = {'trunk': 'primary', 'primary': 'primary', 'secondary': 'secondary', 'tertiary': 'secondary',
               'unclassified': 'minor', 'residential': 'minor', 'pedestrian': 'minor', 'service': 'service',
               'footway': 'path', 'path': 'path'}[hw]
        simp = rdp(pts, 1.8 if hw in ('service','footway','path','residential','unclassified') else 1.4)
        L = length(simp)
        if cls == 'service' and (L < 50 or t.get('service') in ('parking_aisle', 'drive-through')):
            continue
        if cls == 'path' and L < 70:
            continue
        layers[cls].append(simp)
        continue
    if 'building' in t:
        if len(pts) > 3:
            building_candidates.append((area(pts), rdp(pts, 1.6)))
        continue
    if t.get('natural') == 'water' or t.get('landuse') == 'water':
        layers['water'].append(rdp(pts, 1.5)); continue
    if t.get('leisure') == 'pitch':
        if area(pts) > 60:
            layers['pitch'].append(rdp(pts, 2.0))
        continue
    if t.get('amenity') == 'university' or t.get('landuse') == 'university':
        layers['campus'].append(rdp(pts, 2.5)); continue
    if t.get('landuse') in ('forest', 'grass', 'recreation_ground') or t.get('natural') in ('wood', 'scrub') or t.get('leisure') in ('park', 'garden'):
        if area(pts) > 80:
            layers['green'].append(rdp(pts, 2.8))

building_candidates.sort(key=lambda x: -x[0])
for a, pts in building_candidates[:320]:
    if a > 30 and len(pts) >= 4:
        layers['building'].append(pts)

# --- Story walk: real OSM foot routes between the stalls.
STALLS = {'fsktm': (3.1279, 101.6506), 'eng': (3.11819, 101.65637), 'kk12': (3.12530, 101.66065)}

def osrm(a, b):
    url = ('https://routing.openstreetmap.de/routed-foot/route/v1/foot/'
           f'{a[1]},{a[0]};{b[1]},{b[0]}?overview=full&geometries=geojson&steps=false')
    req = urllib.request.Request(url, headers={'User-Agent': 'UM-EcoBox/2.0 (Universiti Malaya student project)'})
    r = json.load(urllib.request.urlopen(req, timeout=20))
    coords = r['routes'][0]['geometry']['coordinates']
    return [proj(lat, lng) for lng, lat in coords], r['routes'][0]['distance'], r['routes'][0]['duration']

leg_a, dist_a, dur_a = osrm(STALLS['fsktm'], STALLS['eng'])
leg_b, dist_b, dur_b = osrm(STALLS['eng'], STALLS['kk12'])
leg_a = rdp(leg_a, 1.0)
leg_b = rdp(leg_b, 1.0)

def pts_ts(pts):
    return '[' + ', '.join('{ x: %s, y: %s }' % (round(x, 1), round(y, 1)) for x, y in pts) + ']'

stats = {k: len(v) for k, v in layers.items()}
ts = f'''/**
 * Campus geometry for the built-in map, generated from OpenStreetMap data
 * (\u00a9 OpenStreetMap contributors, ODbL) and pre-projected into the 1000x1000
 * map box of lib/campus.ts BOUNDS. One SVG path per layer keeps it light.
 * Regenerate with scripts outside the app; do not edit by hand.
 * Counts: {json.dumps(stats)}
 */
export const GEO = {{
  campus: '{path_d(layers['campus'], True)}',
  green: '{path_d(layers['green'], True)}',
  pitch: '{path_d(layers['pitch'], True)}',
  water: '{path_d(layers['water'], True)}',
  building: '{path_d(layers['building'], True)}',
  path: '{path_d(layers['path'], False)}',
  service: '{path_d(layers['service'], False)}',
  minor: '{path_d(layers['minor'], False)}',
  secondary: '{path_d(layers['secondary'], False)}',
  primary: '{path_d(layers['primary'], False)}',
}} as const;
'''
open(OUT, 'w', encoding='utf-8').write(ts)

story = f'''/**
 * Real walking route for the landing story, from OpenStreetMap foot routing
 * (© OpenStreetMap contributors), pre-projected into the campus map box.
 * Generated; do not edit by hand.
 */
/** FSKTM Canteen to Engineering ({round(dist_a)} m). */
export const STORY_LEG_A = {pts_ts(leg_a)};
/** Engineering to KK12 Stall ({round(dist_b)} m). */
export const STORY_LEG_B = {pts_ts(leg_b)};
export const STORY_WALK = {{ aMeters: {round(dist_a)}, aMinutes: {max(1, math.ceil(dur_a/60))}, bMeters: {round(dist_b)}, bMinutes: {max(1, math.ceil(dur_b/60))} }};
'''
STORY_OUT = OUT.replace(r'\lib\campus-geo.ts', r'\landing\storyRoute.ts')
open(STORY_OUT, 'w', encoding='utf-8').write(story)
print(stats, 'bytes', len(ts.encode()), 'legA', len(leg_a), round(dist_a), 'legB', len(leg_b), round(dist_b))
