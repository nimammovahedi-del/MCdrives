"""Cut small pieces of a built site's map data for game mock-ups.

    mock_data.py SITE_DIR CONFIG.json OUT_DIR

SITE_DIR is a checkout of built/<area> (meta.json and its tile tables; packs and pictures are read from meta.base).
CONFIG: {"boards": [{"name", "x", "z", "size"}], "arenas": [{"name", "x", "z", "size"}]} with x, z the centre in the
area frame (the frame of roads.json and places.json), size in blocks.
For each board (a square of world for a 3D diorama) it writes, at 1 block per pixel:
  <name>_top.png     RGBA, the colour of the top face of every column (alpha 0 where there is none)
  <name>_height.png  8 bit, the height of that face above the board's lowest column, clipped to 255
  <name>_class.png   8 bit, 0 none 1 land 2 grass 3 tree 4 water 5 pavement 6 building 7 bare ground
  <name>_drive.png   8 bit, 255 on the drivable layer of the height tile
For each arena (a larger square for a 2D game) it writes <name>_map.png, the illustrated map at 4 blocks per pixel.
info.json records what was written and where.
"""
import sys, json, gzip, io, os, urllib.request
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import metafmt

site, cfg, out = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]
os.makedirs(out, exist_ok=True)
meta = metafmt.read(os.path.join(site, "data"))
PK, T, BASE = meta["pack"], meta["tile"], meta.get("base", "")
MX, MZ = meta.get("minx", 0), meta.get("minz", 0)
mats = meta["materials"]
RGB = np.array([[int(m["rgb"][i:i + 2], 16) for i in (1, 3, 5)] for m in mats], np.float32)
KIND = [m["kind"] for m in mats]
QD = np.dtype([("x", "u1"), ("z", "u1"), ("y", "<u2"), ("w", "u1"), ("h", "u1"), ("d", "u1"), ("m", "u1")])
BD = np.dtype([("x", "u1"), ("z", "u1"), ("y", "<u2"), ("m", "u1"), ("x0", "u1"), ("y0", "u1"), ("z0", "u1"),
               ("x1", "u1"), ("y1", "u1"), ("z1", "u1"), ("pad", "u1")])
NONE = -1 << 40


def get(name):
    src = BASE + "data/" + name
    if src.startswith("http"):
        req = urllib.request.Request(src, headers={"User-Agent": "mock-data"})
        return urllib.request.urlopen(req, timeout=120).read()
    return open(os.path.join(site, "data", name), "rb").read()


def pack_top(p):
    buf = get(p["id"] + ".bin")
    top = np.full(PK * PK, NONE, np.int64)
    for tx, tz, _n, off, ln in p["tiles"]:
        b = gzip.decompress(buf[off:off + ln])
        nq = int.from_bytes(b[:4], "little")
        q = np.frombuffer(b, QD, nq, 4); q = q[q["d"] == 0]
        bx = np.frombuffer(b, BD, (len(b) - 4 - nq * 8) // 12, 4 + nq * 8)
        ox, oz = tx * T + p["dx"] - p["x"], tz * T + p["dz"] - p["z"]
        if len(q):
            w, h = q["w"].astype(np.int64), q["h"].astype(np.int64); a = w * h
            i = np.repeat(np.arange(len(q)), a); k = np.arange(a.sum()) - np.repeat(np.cumsum(a) - a, a)
            xs = ox + q["x"][i].astype(np.int64) + k % w[i]; zs = oz + q["z"][i].astype(np.int64) + k // w[i]
            key = ((q["y"][i].astype(np.int64) * 16 + 16) << 8) | q["m"][i]
            ok = (xs >= 0) & (xs < PK) & (zs >= 0) & (zs < PK)
            np.maximum.at(top, (zs * PK + xs)[ok], key[ok])
        if len(bx):
            xs = ox + bx["x"].astype(np.int64); zs = oz + bx["z"].astype(np.int64)
            key = ((bx["y"].astype(np.int64) * 16 + bx["y1"]) << 8) | bx["m"]
            ok = (xs >= 0) & (xs < PK) & (zs >= 0) & (zs < PK)
            np.maximum.at(top, (zs * PK + xs)[ok], key[ok])
    return top.reshape(PK, PK)


def classes(top, g):
    has = top != NONE
    m = np.where(has, top & 255, 0); y = np.where(has, (top >> 8) / 16.0, np.nan)
    kind = np.array(KIND)[m]
    yf = np.where(has, y, np.nanmedian(y) if has.any() else 0)
    go = ndi.grey_opening(yf, size=61) - 1
    ok = has & (g >= 0)
    if not ok.any() or abs(np.median((y - g)[ok]) - 1) > 1: g = go
    else: g = np.where(g < 0, go, g)
    up = y - g
    c = np.zeros(top.shape, np.uint8)
    rgb = RGB[m]; r, gg, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1); lum = rgb.mean(-1)
    ground = has & (up < 3)
    c[ground] = 1
    c[ground & (gg > r + 8) & (gg > b + 4)] = 2
    c[ground & (mx - mn < 28)] = 5
    c[ground & (r > b + 30) & (gg > b + 15) & (r >= gg) & (lum > 120)] = 7
    c[has & (kind == 'leaves')] = 3
    c[has & (kind == 'water')] = 4
    c[has & (up >= 3) & ((kind == 'solid') | (kind == 'glass'))] = 6
    return c


def window(x0, z0, n):
    """top keys (with each pack's dy added) and drivable heights over world columns [x0, x0+n) x [z0, z0+n)"""
    top = np.full((n, n), NONE, np.int64); drv = np.full((n, n), -1, np.float32); dhi = np.full((n, n), -1, np.float32); used = []
    for p in meta["packs"]:
        ax, az, bx, bz = max(p["x"], x0), max(p["z"], z0), min(p["x"] + PK, x0 + n), min(p["z"] + PK, z0 + n)
        if ax >= bx or az >= bz: continue
        try:
            t = pack_top(p)
            h = np.frombuffer(gzip.decompress(get(p["h"] + ".bin")), "<i2").reshape(2, PK, PK).astype(np.float32)
        except Exception as e:
            print("skip", p["id"], e); continue
        used.append(p["id"])
        t = np.where(t != NONE, t + ((p["dy"] * 16) << 8), NONE)
        h = np.where(h >= 0, h + p["dy"], -1)
        sl = (slice(az - p["z"], bz - p["z"]), slice(ax - p["x"], bx - p["x"])); dl = (slice(az - z0, bz - z0), slice(ax - x0, bx - x0))
        tt = t[sl]; keep = tt != NONE
        top[dl] = np.where(keep, tt, top[dl]); drv[dl] = np.where(keep & (h[0][sl] >= 0), h[0][sl], drv[dl]); dhi[dl] = np.where(keep & (h[1][sl] >= 0), h[1][sl], dhi[dl])
    return top, drv, dhi, used


info = {"area": meta.get("name"), "minx": MX, "minz": MZ, "boards": [], "arenas": []}
ONLY = os.environ.get("ARENA3D")
for b in ([] if ONLY else cfg.get("boards", [])):
    n = int(b["size"]); x0, z0 = int(b["x"] - MX - n / 2), int(b["z"] - MZ - n / 2)
    top, drv, _dhi, used = window(x0, z0, n)
    has = top != NONE
    if not has.any(): print("board", b["name"], "is empty"); continue
    m = np.where(has, top & 255, 0); y = np.where(has, (top >> 8) / 16.0, 0)
    ymin = float(y[has].min())
    Image.fromarray(np.dstack([RGB[m].astype(np.uint8), np.where(has, 255, 0).astype(np.uint8)])).save(f"{out}/{b['name']}_top.png", optimize=True)
    Image.fromarray(np.clip(np.round(y - ymin), 0, 255).astype(np.uint8) * has).save(f"{out}/{b['name']}_height.png", optimize=True)
    Image.fromarray(classes(top, drv)).save(f"{out}/{b['name']}_class.png", optimize=True)
    Image.fromarray(np.where(drv >= 0, 255, 0).astype(np.uint8)).save(f"{out}/{b['name']}_drive.png", optimize=True)
    kinds = {k: int((np.array(KIND)[m][has] == k).sum()) for k in set(KIND)}
    info["boards"].append({**b, "x0": x0 + MX, "z0": z0 + MZ, "ymin": ymin, "ymax": float(y[has].max()), "cover": float(has.mean()), "packs": used, "kinds": kinds})
    print("board", b["name"], "cover %.2f" % has.mean(), "height", ymin, y[has].max(), len(used), "packs")

mid = meta.get("map", {}).get("illus", {})
for a in ([] if ONLY else cfg.get("arenas", [])):
    n = int(a["size"]); s = mid.get("mscale", 4); x0, z0 = int(a["x"] - MX - n / 2), int(a["z"] - MZ - n / 2)
    img = Image.new("RGBA", (n // s, n // s), (0, 0, 0, 0)); cnt = 0
    for f, px, pz in mid.get("mid", []):
        if px + PK <= x0 or pz + PK <= z0 or px >= x0 + n or pz >= z0 + n: continue
        try: t = Image.open(io.BytesIO(get(f))).convert("RGBA")
        except Exception as e: print("skip", f, e); continue
        img.alpha_composite(t, ((px - x0) // s, (pz - z0) // s)) if 0 <= (px - x0) // s and 0 <= (pz - z0) // s and (px - x0) // s + t.width <= img.width and (pz - z0) // s + t.height <= img.height else img.paste(t, ((px - x0) // s, (pz - z0) // s), t)
        cnt += 1
    img.save(f"{out}/{a['name']}_map.png", optimize=True)
    info["arenas"].append({**a, "x0": x0 + MX, "z0": z0 + MZ, "scale": s, "tiles": cnt})
    print("arena", a["name"], cnt, "tiles")

# ---- a whole arena as a 3D world: detail tiles at 1 block per column and one coarse layer at 4
for a in [a for a in cfg.get("arenas", []) if a["name"] == ONLY]:
    n = int(a["size"]); x0, z0 = int(a["x"] - MX - n / 2), int(a["z"] - MZ - n / 2); R = a.get("radius", n / 2)
    top, drv, dhi, used = window(x0, z0, n)
    has = top != NONE
    m = np.where(has, top & 255, 0); y = np.where(has, (top >> 8) / 16.0, 0).astype(np.float32); del top
    ymin = float(np.percentile(y[has], 0.5)) if has.any() else 0.0
    H = (np.clip(np.round(y - ymin), 0, 255) * has).astype(np.uint8)
    rgb = (RGB[m] * has[..., None]).astype(np.uint8); del m, y
    TS = 512; tiles = []
    for j in range(n // TS):
        for i in range(n // TS):
            cx, cz = (i + 0.5) * TS - n / 2, (j + 0.5) * TS - n / 2
            if np.hypot(cx, cz) > R + TS * 0.75: continue
            sl = (slice(j * TS, (j + 1) * TS), slice(i * TS, (i + 1) * TS))
            if not has[sl].any(): continue
            Image.fromarray(np.vstack([rgb[sl], np.repeat(H[sl][..., None], 3, 2)])).save(f"{out}/d_{i}_{j}.png", optimize=True)
            tiles.append([i, j])
    S4 = 4; k = n // S4
    hs = H.reshape(k, S4, k, S4).transpose(0, 2, 1, 3).reshape(k, k, 16).astype(np.float32)
    cs = rgb.reshape(k, S4, k, S4, 3).transpose(0, 2, 1, 3, 4).reshape(k, k, 16, 3).astype(np.float32)
    o = np.argsort(hs, 2); hsort = np.take_along_axis(hs, o, 2); csort = np.take_along_axis(cs, o[..., None], 2)
    Image.fromarray(np.round(hsort[..., 8:].mean(2)).astype(np.uint8)).save(f"{out}/lod_h.png", optimize=True)
    Image.fromarray(np.round(hsort[..., :8].mean(2)).astype(np.uint8)).save(f"{out}/lod_low.png", optimize=True)
    Image.fromarray(csort[..., 8:, :].mean(2).astype(np.uint8)).save(f"{out}/lod_top.png", optimize=True)
    for nm, d in (("lod_drv", drv), ("lod_drvhi", dhi)):
        ok = (d >= 0); v = np.where(ok, d + 1 - ymin, 0).reshape(k, S4, k, S4); c = ok.reshape(k, S4, k, S4).sum((1, 3))
        Image.fromarray(np.where(c > 0, np.clip(np.round(v.sum((1, 3)) / np.maximum(c, 1)), 1, 255), 0).astype(np.uint8)).save(f"{out}/{nm}.png", optimize=True)
    info["arena3d"] = {**a, "x0": x0 + MX, "z0": z0 + MZ, "ymin": ymin, "tiles": tiles, "tile": TS, "lod": S4, "cover": float(has.mean()), "packs": len(used)}
    print("arena3d", a["name"], len(tiles), "tiles", len(used), "packs", "cover %.2f" % has.mean())
json.dump(info, open(f"{out}/info.json", "w"), indent=1)
