let renderer, scene, camera, controls, worldGroup, overlay, tipHit = null;
const W = { name: '', lodH: null, H8: null, lodLow: null, drv: null, drvhi: null, tiles: new Map(), blocks: new Map(), detail: new Map(), loading: 0, tex: null };
let blockMat;
async function pixels(url) { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return { w: im.width, h: im.height, d: x.getImageData(0, 0, im.width, im.height).data }; }
const chan = p => { const o = new Uint8Array(p.w * p.h); for (let i = 0; i < o.length; i++) o[i] = p.d[i * 4]; return o; };
const lodAt = (a, x, z) => { const i = Math.max(0, Math.min(1279, x >> 2)), j = Math.max(0, Math.min(1279, z >> 2)); return a[j * 1280 + i]; };
const groundY = (x, z, deck) => { const d = lodAt(deck ? W.drvhi : W.drv, x, z) || lodAt(W.drv, x, z); return d ? d - 1 : lodAt(W.lodLow, x, z); };
const outside = (x, z) => Math.hypot(x - C, z - C) > A.R;
// drivable roads painted into a canvas, so the world itself shows which pavement is a road and which is only a path
function roadMask(size, ox, oz, scale) { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.setTransform(scale, 0, 0, scale, -ox * scale, -oz * scale); x.lineCap = 'round';
  const inView = (p, q) => !(Math.max(p[0], q[0]) < ox - 20 || Math.min(p[0], q[0]) > ox + size / scale + 20 || Math.max(p[1], q[1]) < oz - 20 || Math.min(p[1], q[1]) > oz + size / scale + 20);
  for (const [lo, hi, w] of [[7, 7, 6.5], [5, 6, 8.5], [2, 4, 11], [0, 1, 14]]) { x.beginPath(); for (const e of A.edges) { if (e[2] < lo || e[2] > hi) continue; const p = A.nodes[e[0]], q = A.nodes[e[1]]; if (!inView(p, q)) continue; x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); } x.strokeStyle = '#ff0000'; x.lineWidth = w; x.stroke(); }
  // close up, side streets get a dashed white centre line so they read as streets and not as footpaths
  if (scale === 1) { x.globalCompositeOperation = 'lighter'; x.lineCap = 'butt'; x.setLineDash([3, 5]); x.beginPath(); for (const e of A.edges) { if (e[2] < 5) continue; const p = A.nodes[e[0]], q = A.nodes[e[1]]; if (!inView(p, q) || Math.hypot(p[0] - q[0], p[1] - q[1]) < 6) continue; x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); } x.strokeStyle = '#00ff00'; x.lineWidth = 1.3; x.stroke(); }
  return x.getImageData(0, 0, size, size).data; }
const ROAD = [50, 53, 60], DASH = [226, 226, 218];
function paintRoad(d, k, m, g) { const r = d[k], gg = d[k + 1], b = d[k + 2]; if (m < 110 || Math.abs(r - gg) > 18 || Math.abs(gg - b) > 22 || r < 40 || r > 225) return; const c = g > 110 ? DASH : ROAD; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; }
async function loadWorld(a) {
  if (W.name === a.name) { rebuildStatic(); return; }
  $('overbox').innerHTML = '<h2>Loading ' + a.label + '</h2><p>Building the real world from the map data.</p>'; $('over').style.display = 'grid'; await new Promise(r => setTimeout(r, 30));
  for (const [, b] of W.blocks) for (const m of [b.m8, b.m4]) if (m) { worldGroup.remove(m); m.geometry.dispose(); } for (const [, m] of W.detail) if (m !== 1) { worldGroup.remove(m); m.geometry.dispose(); } W.blocks.clear(); W.detail.clear(); W.tiles.clear(); W.name = '';
  const base = a.name + '/'; let info, top, h, low, drv, drvhi;
  try { [info, top, h, low, drv, drvhi] = await Promise.all([fetch(base + 'info.json').then(r => r.json()), ...['lod_top', 'lod_h', 'lod_low', 'lod_drv', 'lod_drvhi'].map(k => pixels(base + k + '.png'))]); }
  catch (e) { $('overbox').innerHTML = '<h2>The world did not load</h2><p>Reload the page to try again.</p>'; throw e; }
  W.lodH = chan(h); W.lodLow = chan(low); W.drv = chan(drv); W.drvhi = chan(drvhi); for (const [i, j] of info.arena3d.tiles) W.tiles.set(i + '_' + j, 1);
  // 8 m blocks for the far distance: the second tallest of each four 4 m blocks, so single trees do not become towers
  W.H8 = new Uint8Array(640 * 640); for (let j = 0; j < 640; j++) for (let i = 0; i < 640; i++) { const k = j * 2 * 1280 + i * 2, v = [W.lodH[k], W.lodH[k + 1], W.lodH[k + 1280], W.lodH[k + 1281]].sort((x, y) => y - x); W.H8[j * 640 + i] = v[1]; }
  const mask = roadMask(1280, 0, 0, 0.25), H = W.lodH;
  for (let k = 0; k < 1280 * 1280; k++) { const dv = W.drv[k]; if (mask[k * 4] && dv && Math.abs(H[k] - dv + 1) <= 3) paintRoad(top.d, k * 4, mask[k * 4], 0); }
  const cv = document.createElement('canvas'); cv.width = cv.height = 1280; cv.getContext('2d').putImageData(new ImageData(top.d, 1280, 1280), 0, 0);
  if (W.tex) W.tex.dispose(); const tex = W.tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8; tex.flipY = false; blockMat.uniforms.map.value = tex; blockMat.uniforms.uR.value = a.R;
  for (let tj = 0; tj < 10; tj++) for (let ti = 0; ti < 10; ti++) { const m8 = buildBlocks(ti, tj, 8); worldGroup.add(m8); W.blocks.set(ti + '_' + tj, { ti, tj, m8, m4: null, used: 0 }); }
  W.name = a.name; controls.target.set(C, lodAt(W.lodLow, C, C), C); camera.position.set(C, 3900, C + 3300); controls.update(); rebuildStatic();
}
// the world as square columns, 4 m or 8 m wide, for one 512 m tile; colours come from the map texture
function buildBlocks(ti, tj, step) { const n = 512 / step, G = step === 4 ? W.lodH : W.H8, gw = SIZE / step, i0 = ti * n, j0 = tj * n, i1 = i0 + n, j1 = j0 + n, pos = [], nr = [], idx = [];
  const quad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz) => { const k = pos.length / 3; pos.push(ax * step, ay, az * step, bx * step, by, bz * step, cx * step, cy, cz * step, dx * step, dy, dz * step); nr.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const nb = (i, j, h) => i < i0 || j < j0 || i >= i1 || j >= j1 ? Math.min(i < 0 || j < 0 || i >= gw || j >= gw ? 0 : G[j * gw + i], Math.max(0, h - 8)) : G[j * gw + i];
  for (let j = j0; j < j1; j++) { let i = i0; while (i < i1) { const h = G[j * gw + i]; let e = i + 1; while (e < i1 && G[j * gw + e] === h) e++; quad(i, h, j, i, h, j + 1, e, h, j + 1, e, h, j, 0, 1, 0); i = e; } }
  for (const dz of [1, -1]) for (let j = j0; j < j1; j++) { let i = i0; while (i < i1) { const h = G[j * gw + i], hn = nb(i, j + dz, h); if (h <= hn) { i++; continue; } let e = i + 1; while (e < i1 && G[j * gw + e] === h && nb(e, j + dz, h) === hn) e++; const z = dz > 0 ? j + 1 : j; quad(i, h, z, i, hn, z, e, hn, z, e, h, z, 0, 0, dz); i = e; } }
  for (const dx of [1, -1]) for (let i = i0; i < i1; i++) { let j = j0; while (j < j1) { const h = G[j * gw + i], hn = nb(i + dx, j, h); if (h <= hn) { j++; continue; } let e = j + 1; while (e < j1 && G[e * gw + i] === h && nb(i + dx, e, h) === hn) e++; const x = dx > 0 ? i + 1 : i; quad(x, h, j, x, hn, j, x, hn, e, x, h, e, dx, 0, 0); j = e; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(pos), 3)); g.setAttribute('nrm', new THREE.BufferAttribute(new Int8Array(nr), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(ti * 512 + 256, 100, tj * 512 + 256), 480); const m = new THREE.Mesh(g, blockMat); m.userData.quads = idx.length / 6; return m; }
// one detail tile: every 1 m column of the real world, as blocks
function buildDetail(p, ti, tj) { const n = 512, d = p.d, pos = [], col = [], idx = [], Hh = new Uint8Array(n * n); for (let k = 0; k < n * n; k++) Hh[k] = d[(n * n + k) * 4];
  { const mask = roadMask(n, ti * n, tj * n, 1); for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const k = z * n + x, m = mask[k * 4]; if (!m) continue; const lo = lodAt(W.drv, ti * n + x, tj * n + z), hi = lodAt(W.drvhi, ti * n + x, tj * n + z); if ((lo && Math.abs(Hh[k] - lo + 1) <= 2) || (hi && Math.abs(Hh[k] - hi + 1) <= 2)) paintRoad(d, k * 4, m, mask[k * 4 + 1]); } }
  const quad = (a, b, c, e, r, g, bl, f) => { const k = pos.length / 3; pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], e[0], e[1], e[2]); for (let i = 0; i < 4; i++) col.push(r * f, g * f, bl * f); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const ox = ti * n, oz = tj * n, dark = new Float32Array(n * n); for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) dark[z * n + x] = outside(ox + x, oz + z) ? 0.5 : 1;
  for (let z = 0; z < n; z++) { let x = 0; while (x < n) { const k = z * n + x, h = Hh[k], i = k * 4; let e = x + 1; while (e < n && Hh[z * n + e] === h && d[(z * n + e) * 4] === d[i] && d[(z * n + e) * 4 + 1] === d[i + 1] && d[(z * n + e) * 4 + 2] === d[i + 2] && dark[z * n + e] === dark[k]) e++;
      quad([x, h, z], [x, h, z + 1], [e, h, z + 1], [e, h, z], d[i], d[i + 1], d[i + 2], dark[k]); x = e; } }
  const side = (dx, dz, f) => { for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const k = z * n + x, h = Hh[k], nx = x + dx, nz = z + dz, edge = nx < 0 || nz < 0 || nx >= n || nz >= n, hn = edge ? Math.max(0, h - 3) : Hh[nz * n + nx];
      if (h <= hn) continue; const i = k * 4, r = d[i], g = d[i + 1], b = d[i + 2], ff = f * dark[k];
      if (dz) { let e = x + 1; while (e < n && Hh[z * n + e] === h && (edge ? Math.max(0, h - 3) : Hh[nz * n + e]) === hn && d[(z * n + e) * 4] === r && d[(z * n + e) * 4 + 1] === g && dark[z * n + e] === dark[k]) e++; const zz = dz > 0 ? z + 1 : z;
        dz > 0 ? quad([x, h, zz], [x, hn, zz], [e, hn, zz], [e, h, zz], r, g, b, ff) : quad([e, h, zz], [e, hn, zz], [x, hn, zz], [x, h, zz], r, g, b, ff); x = e - 1; }
      else { const xx = dx > 0 ? x + 1 : x; dx > 0 ? quad([xx, h, z + 1], [xx, hn, z + 1], [xx, hn, z], [xx, h, z], r, g, b, ff) : quad([xx, h, z], [xx, hn, z], [xx, hn, z + 1], [xx, h, z + 1], r, g, b, ff); } } };
  side(0, 1, 0.8); side(0, -1, 0.62); side(1, 0, 0.72); side(-1, 0, 0.68);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col), 3, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  const m = new THREE.Mesh(g, detailMat); m.position.set(ox, 0, oz); return m; }
let detailMat;
let frameNo = 0;
function streamDetail() {
  if (!W.name) return; frameNo++; const dist = camera.position.distanceTo(controls.target), tx = controls.target.x, tz = controls.target.z, want = [];
  const near = (i, j) => Math.hypot(Math.max(i * 512 - tx, 0, tx - (i + 1) * 512), Math.max(j * 512 - tz, 0, tz - (j + 1) * 512));
  if (dist < 2000) { const r = Math.min(1100, 300 + dist * 0.5); for (const key of W.tiles.keys()) { const [i, j] = key.split('_').map(Number), dd = near(i, j); if (dd < r) want.push([dd, key, i, j]); } want.sort((a, b) => a[0] - b[0]); want.length = Math.min(want.length, 12); }
  const keep = new Set(want.map(w => w[1]));
  for (const [key, m] of W.detail) if (!keep.has(key) && W.detail.size > 16 && m !== 1) { worldGroup.remove(m); m.geometry.dispose(); W.detail.delete(key); }
  // 4 m blocks for the 40 tiles nearest the view, built two per frame; 8 m blocks beyond
  const order = [...W.blocks.values()].map(b => [near(b.ti, b.tj), b]).sort((a, b) => a[0] - b[0]); let built = 0, live = 0;
  order.forEach(([, b], rank) => { const want4 = rank < 40; if (want4) { b.used = frameNo; if (!b.m4 && built < 2) { b.m4 = buildBlocks(b.ti, b.tj, 4); worldGroup.add(b.m4); built++; } }
    const dm = W.detail.get(b.ti + '_' + b.tj), showD = dm && dm !== 1 && keep.has(b.ti + '_' + b.tj); if (dm && dm !== 1) dm.visible = showD;
    const show4 = !showD && want4 && !!b.m4; if (b.m4) { b.m4.visible = show4; live++; } b.m8.visible = !showD && !show4; });
  if (live > 56) { const old = order.filter(([, b]) => b.m4 && b.used < frameNo).sort((a, b) => a[1].used - b[1].used).slice(0, live - 56); for (const [, b] of old) { worldGroup.remove(b.m4); b.m4.geometry.dispose(); b.m4 = null; } }
  const next = want.find(w => !W.detail.has(w[1])); $('busy').style.display = next || W.loading ? 'block' : 'none'; $('busy').textContent = 'Sharpening to 1 m blocks';
  if (next && W.loading < 2) { const [, key, i, j] = next, name = W.name; W.loading++; W.detail.set(key, 1);
    pixels(name + '/d_' + i + '_' + j + '.png').then(p => { if (W.name !== name) return; const m = buildDetail(p, i, j); worldGroup.add(m); W.detail.set(key, m); }).catch(() => W.detail.delete(key)).finally(() => { W.loading--; }); }
}
