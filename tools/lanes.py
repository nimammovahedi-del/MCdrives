"""Lane arrows, freeway numbers and ramp signs for the driving card, from OpenStreetMap, as a sidecar to roads.json.

    lanes.py SITE_DIR [--osm FILE.json | --geojson FILE] [--save-osm FILE.json]

Reads SITE_DIR/roads.json and SITE_DIR/data/meta.json (for the map frame), fetches the tags it needs for the map's
box from Overpass (or reads them from --osm, an Overpass JSON answer saved earlier with --save-osm, or from
--geojson, an `osmium export` of a filtered OSM extract: the Lane data workflow's way, much faster than Overpass), and writes
SITE_DIR/lanes.json:

    {"v": 1, "edges": <edge count of the roads.json it was made for>, "s": [strings...],
     "e": [[edge, fwd, bwd, ref, dest], ...],   # string indexes, -1 for none
     "x": [[node, exit], ...]}                   # freeway exits (motorway_junction ref) by graph node

fwd / bwd are turn:lanes for travel a->b / b->a along the edge ("left|through|through;right"), ref is the road's
route number ("I 405"), dest is a ramp's sign: "destination:ref|destination" ("I 405 North|Santa Monica").
The viewer ignores the file when its edge count does not match roads.json (a rebuild without a fresh sidecar).
"""
import sys, json, math, urllib.request, urllib.parse, collections

site = sys.argv[1].rstrip("/")
arg = lambda k: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else None
G = json.load(open(f"{site}/roads.json"))
meta = json.load(open(f"{site}/data/meta.json"))
S, W, N, E = meta["bbox"]
R = 6371000.0

def frame():
    """lat/lon -> roads.json block coordinates (the viewer's geoFrame plus minx/minz)."""
    if meta.get("lat0") is not None:
        d = math.pi / 180; r = R * math.cos(meta["lat0"] * d); y = lambda la: math.asinh(math.tan(la * d)); yn = y(N)
        return lambda la, lo: (r * (lo - W) * d, r * (yn - y(la)))
    def hav(dlat, dlon, lat):
        a = math.sin(math.radians(dlat) / 2) ** 2 + math.cos(math.radians(lat)) ** 2 * math.sin(math.radians(dlon) / 2) ** 2
        return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    k = meta.get("scale") or 1
    sx = math.floor(hav(0, E - W, (S + N) / 2)) * k; sz = math.floor(hav(N - S, 0, 0)) * k
    return lambda la, lo: ((lo - W) / (E - W) * sx, (1 - (la - S) / (N - S)) * sz)
xz = frame()

ROADS = "motorway|trunk|primary|secondary|tertiary|unclassified|residential"
def fetch():
    """The tags for the map's box, asked tile by tile (one query for a county times out), each tile retried."""
    import time
    def ask(bb):
        q = (f'[out:json][timeout:180];('
             f'way[highway~"^({ROADS})(_link)?$"]["turn:lanes"]({bb});'
             f'way[highway~"^({ROADS})(_link)?$"]["turn:lanes:forward"]({bb});'
             f'way[highway~"^({ROADS})(_link)?$"]["turn:lanes:backward"]({bb});'
             f'way[highway~"^(motorway|trunk)$"][ref]({bb});'
             f'way[highway~"_link$"]["destination"]({bb});'
             f'way[highway~"_link$"]["destination:ref"]({bb});'
             f'node[highway=motorway_junction][ref]({bb});'
             f');out tags geom;')
        for attempt in range(8):
            host = ("overpass-api.de", "overpass.private.coffee", "overpass.kumi.systems")[attempt % 3]
            try:
                req = urllib.request.Request(f"https://{host}/api/interpreter", data=("data=" + urllib.parse.quote(q)).encode(),
                                             headers={"User-Agent": "mcdrives-build"})
                d = json.loads(urllib.request.urlopen(req, timeout=300).read())
                if "elements" in d and not d.get("remark", "").startswith("runtime error"): return d["elements"]
                print(f"lanes: {host} {bb}: {d.get('remark')}", file=sys.stderr)
            except Exception as ex: print(f"lanes: {host} {bb} failed: {ex}", file=sys.stderr)
            time.sleep(15 * (attempt + 1))
        print(f"lanes: no Overpass server answered for {bb}; this tile gets no lane data", file=sys.stderr)
        missed.append(bb); return []
    STEP = 0.05; els = {}; lat = S; missed = []
    while lat < N:
        lon = W
        while lon < E:
            for el in ask(f"{lat},{lon},{min(N, lat + STEP)},{min(E, lon + STEP)}"): els[(el["type"], el["id"])] = el
            lon += STEP
        lat += STEP
    if len(missed) * 4 > len(els) and not els: sys.exit("lanes: Overpass gave nothing")
    return {"elements": list(els.values()), "missed": missed}

def from_geojson(path):
    """osmium export (GeoJSON text sequence or a FeatureCollection) to the Overpass shape used below."""
    txt = open(path).read().strip()
    feats = json.loads(txt)["features"] if txt.startswith("{") and '"FeatureCollection"' in txt[:200] else [json.loads(l.lstrip("\x1e")) for l in txt.splitlines() if l.strip()]
    els = []
    for f in feats:
        g, t = f.get("geometry") or {}, f.get("properties") or {}
        if g.get("type") == "LineString": els.append({"type": "way", "tags": t, "geometry": [{"lon": x, "lat": y} for x, y in g["coordinates"]]})
        elif g.get("type") == "Point": els.append({"type": "node", "tags": t, "lon": g["coordinates"][0], "lat": g["coordinates"][1]})
    return {"elements": els}
osm = from_geojson(arg("--geojson")) if arg("--geojson") else json.load(open(arg("--osm"))) if arg("--osm") else fetch()
if arg("--save-osm"): json.dump(osm, open(arg("--save-osm"), "w"))

# graph nodes on a 4 m grid, edges by their end nodes
CELL = 4.0
grid = collections.defaultdict(list)
for i, (x, z) in enumerate(G["nodes"]): grid[(int(x // CELL), int(z // CELL))].append(i)
def node_at(x, z, r=2.5):
    best, bd = None, r
    for cx in range(int((x - r) // CELL), int((x + r) // CELL) + 1):
        for cz in range(int((z - r) // CELL), int((z + r) // CELL) + 1):
            for i in grid.get((cx, cz), ()):
                nx, nz = G["nodes"][i]; dd = math.hypot(nx - x, nz - z)
                if dd < bd: best, bd = i, dd
    return best
edge_of = {}
for i, e in enumerate(G["edges"]): edge_of[(e[0], e[1])] = (i, 1); edge_of.setdefault((e[1], e[0]), (i, 0))

strs, sidx = [], {}
def s(v):
    if not v: return -1
    if v not in sidx: sidx[v] = len(strs); strs.append(v)
    return sidx[v]
rows = {}
hit = miss = 0
for el in osm["elements"]:
    if el["type"] != "way" or not el.get("geometry"): continue
    t = el.get("tags", {})
    oneway = t.get("oneway") in ("yes", "1", "true") or t.get("highway") in ("motorway", "motorway_link") or t.get("junction") == "roundabout"
    fwd = t.get("turn:lanes:forward") or (t.get("turn:lanes") if oneway else None)
    bwd = t.get("turn:lanes:backward")
    if t.get("oneway") == "-1": fwd, bwd = bwd, t.get("turn:lanes")
    ref = t.get("ref") if t.get("highway") in ("motorway", "trunk") else None
    dest = None
    if t.get("highway", "").endswith("_link") and (t.get("destination") or t.get("destination:ref")):
        dest = (t.get("destination:ref") or "").replace(";", " / ") + "|" + (t.get("destination") or "").replace(";", " / ")
    if not (fwd or bwd or ref or dest): continue
    ids = [node_at(*xz(g["lat"], g["lon"])) if g else None for g in el["geometry"]]
    for a, b in zip(ids, ids[1:]):
        if a is None or b is None or a == b: miss += 1; continue
        m = edge_of.get((a, b))
        if not m: miss += 1; continue
        hit += 1; i, same = m
        f, bk = (fwd, bwd) if same else (bwd, fwd)
        rows[i] = [i, s(f), s(bk), s(ref), s(dest)]
exits = []
for el in osm["elements"]:
    if el["type"] == "node" and el.get("tags", {}).get("ref"):
        n = node_at(*xz(el["lat"], el["lon"]), r=3)
        if n is not None: exits.append([n, s(el["tags"]["ref"])])
if osm.get("missed"): print(f"lanes: {len(osm['missed'])} tiles without data: {osm['missed']}", file=sys.stderr)
out = {"v": 1, "edges": len(G["edges"]), "s": strs, "e": sorted(rows.values()), "x": exits}
json.dump(out, open(f"{site}/lanes.json", "w"), separators=(",", ":"))
kinds = collections.Counter(("lanes" if r[1] >= 0 or r[2] >= 0 else "") + ("ref" if r[3] >= 0 else "") + ("dest" if r[4] >= 0 else "") for r in rows.values())
print(f"lanes: {len(rows)} edges tagged ({dict(kinds)}), {len(exits)} exits, {len(strs)} strings; "
      f"segments matched {hit}, unmatched {miss}")
