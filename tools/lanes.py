"""Lane arrows, freeway numbers and ramp signs for the driving card, from OpenStreetMap, as a sidecar to roads.json.

    lanes.py SITE_DIR [--osm FILE.json] [--save-osm FILE.json]

Reads SITE_DIR/roads.json and SITE_DIR/data/meta.json (for the map frame), fetches the tags it needs for the map's
box from Overpass (or reads them from --osm, an Overpass JSON answer saved earlier with --save-osm), and writes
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
    bb = f"{S},{W},{N},{E}"
    q = (f'[out:json][timeout:600][maxsize:1073741824];('
         f'way[highway~"^({ROADS})(_link)?$"]["turn:lanes"]({bb});'
         f'way[highway~"^({ROADS})(_link)?$"]["turn:lanes:forward"]({bb});'
         f'way[highway~"^({ROADS})(_link)?$"]["turn:lanes:backward"]({bb});'
         f'way[highway~"^(motorway|trunk)$"][ref]({bb});'
         f'way[highway~"_link$"]["destination"]({bb});'
         f'way[highway~"_link$"]["destination:ref"]({bb});'
         f');out tags geom;node[highway=motorway_junction][ref]({bb});out;')
    for host in ("overpass-api.de", "overpass.private.coffee", "overpass.kumi.systems"):
        try:
            req = urllib.request.Request(f"https://{host}/api/interpreter", data=("data=" + urllib.parse.quote(q)).encode(),
                                         headers={"User-Agent": "mcdrives-build"})
            d = json.loads(urllib.request.urlopen(req, timeout=900).read())
            if d.get("elements"): return d
        except Exception as ex: print(f"lanes: {host} failed: {ex}", file=sys.stderr)
    sys.exit("lanes: no Overpass server answered")

osm = json.load(open(arg("--osm"))) if arg("--osm") else fetch()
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
out = {"v": 1, "edges": len(G["edges"]), "s": strs, "e": sorted(rows.values()), "x": exits}
json.dump(out, open(f"{site}/lanes.json", "w"), separators=(",", ":"))
kinds = collections.Counter(("lanes" if r[1] >= 0 or r[2] >= 0 else "") + ("ref" if r[3] >= 0 else "") + ("dest" if r[4] >= 0 else "") for r in rows.values())
print(f"lanes: {len(rows)} edges tagged ({dict(kinds)}), {len(exits)} exits, {len(strs)} strings; "
      f"segments matched {hit}, unmatched {miss}")
