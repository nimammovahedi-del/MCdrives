// ---- things drawn over the world: they follow the road heights and ignore depth so they stay readable from high up
function ribbon(pts, width, lift) { const pos = [], idx = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    pos.push(p[0] - dz * width / 2, p[1] + lift, p[2] + dx * width / 2, p[0] + dz * width / 2, p[1] + lift, p[2] - dx * width / 2); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; }
function segs(edges, width, lift) { const pos = [], idx = []; for (const i of edges) { const e = A.edges[i], a = P3(e[0], e[5]), b = P3(e[1], e[5]); let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; dx = dx / l * width / 2; dz = dz / l * width / 2; const k = pos.length / 3;
    pos.push(a[0] - dz, a[1] + lift, a[2] + dx, a[0] + dz, a[1] + lift, a[2] - dx, b[0] - dz, b[1] + lift, b[2] + dx, b[0] + dz, b[1] + lift, b[2] - dx); idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; }
const P3 = (n, deck) => { const p = A.nodes[n]; return [p[0], groundY(p[0], p[1], deck), p[1]]; };
const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, side: THREE.DoubleSide });
function beacon(color, h, w) { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), flat(color, 0.85)); m.position.y = h / 2; g.add(m); const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 2.4, w * 2.4, w * 2.4), flat(color, 1)); cap.position.y = h; g.add(cap); g.userData.beacon = true; return g; }
function ring(color, r0, r1) { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 28), flat(color, 0.95)); m.rotation.x = -Math.PI / 2; m.renderOrder = 9; m.userData.ring = true; return m; }
// a block-built patrol car, 4.6 m long, nose toward +z; drawn large from far away so it reads as a piece on the board
const carMats = {}; const cm = c => carMats[c] || (carMats[c] = new THREE.MeshBasicMaterial({ color: c, transparent: true }));  // drawn after the road overlays so a route line never hides the car
function policeCar() { const g = new THREE.Group(), B = (c, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cm(c)); m.position.set(x, y + h / 2, z); m.renderOrder = 20; g.add(m); return m; };
  B(0x16181c, 2.1, 0.55, 4.6, 0, 0.3, 0); B(0xf4f4f0, 2.1, 0.56, 1.7, 0, 0.3, 0); B(0x16181c, 2, 0.7, 1.3, 0, 0.85, -1.45); B(0x16181c, 2, 0.7, 1.3, 0, 0.85, 1.55); B(0xf4f4f0, 2, 0.7, 1.7, 0, 0.85, 0); B(0x2d3a48, 1.8, 0.65, 2.2, 0, 1.5, -0.1); B(0xf4f4f0, 1.7, 0.1, 1.9, 0, 2.15, -0.1);
  const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.4), cm(0xe5484d)), l2 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.4), cm(0x3d8bff)); l1.renderOrder = l2.renderOrder = 20; l1.position.set(-0.45, 2.4, -0.1); l2.position.set(0.45, 2.4, -0.1); g.add(l1, l2); g.userData.lights = [l1, l2];
  for (const [x, z] of [[-1, 1.5], [1, 1.5], [-1, -1.5], [1, -1.5]]) B(0x0c0c0c, 0.4, 0.7, 0.8, x, 0, z); g.userData.car = true; return g; }
function barrier() { const g = new THREE.Group(); for (let i = -3; i <= 3; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 0.35), cm(i % 2 ? 0xf4f4f0 : 0xe5484d)); m.position.set(i * 1.4, 0.7, 0); m.renderOrder = 20; g.add(m); } return g; }
const dispose = g => { while (g.children.length) { const o = g.children.pop(); o.traverse(m => m.geometry && m.geometry.dispose()); } };
let zoneMesh, zoneAttr, leadAttr, zoneVer = -1, dyn, exitG, hovG, hovFor = null, hoverMark, carMark, pingMark, planG;
function rebuildStatic() {
  dispose(overlay);
  // the stain: every road as a strip that knows when the car could first reach each end and whether it still leads out
  const pos = [], tt = [], ll = [], idx = [];
  A.edges.forEach((e, i) => { const a = P3(e[0], e[5]), b = P3(e[1], e[5]), w = e[2] <= 1 ? 18 : e[2] <= 4 ? 12 : e[2] <= 6 ? 8 : 5; let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; dx = dx / l * w / 2; dz = dz / l * w / 2; const k = pos.length / 3;
    pos.push(a[0] - dz, a[1] + 1.5, a[2] + dx, a[0] + dz, a[1] + 1.5, a[2] - dx, b[0] - dz, b[1] + 1.5, b[2] + dx, b[0] + dz, b[1] + 1.5, b[2] - dx); tt.push(0, 0, 0, 0); ll.push(1, 1, 1, 1); idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); zoneAttr = new THREE.Float32BufferAttribute(tt, 1); leadAttr = new THREE.Float32BufferAttribute(ll, 1); g.setAttribute('aT', zoneAttr); g.setAttribute('aL', leadAttr); g.setIndex(idx);
  zoneMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthTest: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float aT; attribute float aL; varying float vT; varying float vL; void main(){ vT = aT; vL = aL; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uT; varying float vT; varying float vL; void main(){ if (vT > uT) discard; float edge = 1.0 - smoothstep(0.0, 6.0, uT - vT); gl_FragColor = vL > 0.5 ? vec4(0.92, 0.2, 0.22, 0.5 + 0.3 * edge) : vec4(0.62, 0.55, 0.56, 0.5); }' }));
  zoneMesh.renderOrder = 5; overlay.add(zoneMesh); zoneVer = -1;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(A.R, A.R, 150, 96, 1, true), flat(0x1b1b1b, 0.28)); wall.position.set(C, 60, C); wall.renderOrder = 4; overlay.add(wall);
  const st = beacon(0xe5484d, 110, 7); st.position.set(...P3(A.start)); overlay.add(st);
  for (const n of A.cams) { const b = beacon(0xffffff, 26, 3); b.position.set(...P3(n)); overlay.add(b); }
  exitG = new THREE.Group(); dyn = new THREE.Group(); hovG = new THREE.Group(); planG = new THREE.Group(); overlay.add(exitG, dyn, hovG, planG); hovFor = null;
  hoverMark = ring(0xf4c430, 16, 24); hoverMark.visible = false; overlay.add(hoverMark);
  carMark = beacon(0x7a1f22, 70, 6); carMark.visible = false; overlay.add(carMark);
  pingMark = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), flat(0xe5484d, 1)); pingMark.rotation.x = -Math.PI / 2; pingMark.visible = false; pingMark.renderOrder = 9; overlay.add(pingMark);
  S.dirty = true;
}
const iconScale = () => Math.max(2.4, Math.min(18, camera.position.distanceTo(controls.target) / 260));
function syncOverlay(now) {
  const z = S.zone;
  if (z.ver !== zoneVer) { zoneVer = z.ver; const a = zoneAttr.array, l = leadAttr.array; A.edges.forEach((e, i) => { const d0 = z.seen[e[0]], d1 = z.seen[e[1]], t = S.closed.get(i), ok = isFinite(d0) && isFinite(d1) && !(t !== undefined && Math.min(d0, d1) >= t); const u = ok ? d0 : 1e9, v = ok ? d1 : 1e9, ld = z.leads[e[0]] || z.leads[e[1]] ? 1 : 0; a[i * 4] = u; a[i * 4 + 1] = u; a[i * 4 + 2] = v; a[i * 4 + 3] = v; l[i * 4] = l[i * 4 + 1] = l[i * 4 + 2] = l[i * 4 + 3] = ld; }); zoneAttr.needsUpdate = true; leadAttr.needsUpdate = true;
    dispose(exitG); for (const [, v] of z.exits) { const b = beacon(0xe5484d, 34, 3); b.position.set(...P3(v)); exitG.add(b); } }
  zoneMesh.material.uniforms.uT.value = S.t;
  if (S.dirty) { S.dirty = false; dispose(dyn);
    for (const b of S.blocks) { const m = new THREE.Mesh(segs(b.edges, 14, 2.2), flat(0xf4c430, 0.9)); m.renderOrder = 6; dyn.add(m);
      const e = A.edges[A.uadj[b.n][1]], p = A.nodes[e[0]], q = A.nodes[e[1]], rot = Math.atan2(q[0] - p[0], q[1] - p[1]) + Math.PI / 2; const pc = policeCar(); pc.position.set(...P3(b.n)); pc.position.y += 1; pc.rotation.y = rot; dyn.add(pc); const br = barrier(); br.position.copy(pc.position); br.rotation.y = rot; br.translateZ(4); br.userData.car = true; dyn.add(br); const rg = ring(0xf4c430, 10, 14); rg.position.set(...P3(b.n)); rg.position.y += 3; dyn.add(rg); }
    const parked = new Map(); for (const u of S.units) { u.mark = null;
      if (u.state === 'moving') { const m = new THREE.Mesh(ribbon(u.path.map(n => P3(n)), 6, 3), flat(0x3d8bff, 0.85)); m.renderOrder = 7; dyn.add(m); const tg = ring(0x3d8bff, 12, 17); tg.position.set(...P3(u.target)); tg.position.y += 3; dyn.add(tg); u.mark = policeCar(); dyn.add(u.mark); }
      else if (u.state === 'idle') { const k = parked.get(u.home) || 0; parked.set(u.home, k + 1); const pc = policeCar(); pc.position.set(...P3(u.home)); pc.position.y += 1; pc.userData.slot = k; pc.userData.base = P3(u.home); if (S.pick === u.id) { const rg = ring(0xffffff, 12, 16); rg.position.set(...P3(u.home)); rg.position.y += 3; dyn.add(rg); } dyn.add(pc); } }
    if (ended && S.car.trail.length > 1) { const pts = S.car.trail.map(n => P3(n)), cp = carPos(); pts.push([cp[0], groundY(cp[0], cp[1]), cp[1]]); const w = new THREE.Mesh(ribbon(pts, 11, 3.3), flat(0xffffff, 0.9)); w.renderOrder = 7; dyn.add(w); const m = new THREE.Mesh(ribbon(pts, 6, 3.5), flat(0x4a1012, 0.95)); m.renderOrder = 8; dyn.add(m); }
    dispose(planG); if (ended && SC.plan && S.how !== 'sealed') for (const n of SC.plan) { const rg = ring(0xffffff, 14, 20); rg.position.set(...P3(n)); rg.position.y += 4; planG.add(rg); } }
  // what the block under the pointer would do: who goes, by which way, and which roads close
  const hi = hover >= 0 && !ended ? hoverInfo : null; if (hi !== hovFor) { hovFor = hi; dispose(hovG); if (hi && hi.unit) { const good = S.t + hi.eta + 0.5 < hi.car; const r = new THREE.Mesh(ribbon(hi.path.map(n => P3(n)), 6, 3.2), flat(good ? 0x46c06a : 0xff9a2e, 0.9)); r.renderOrder = 8; hovG.add(r); const c = new THREE.Mesh(segs(hi.roads, 14, 2.6), flat(0xf4c430, 0.6)); c.renderOrder = 8; hovG.add(c); } }
  const k = iconScale(), blink = Math.floor(now / 220) % 2;
  dyn.traverse(o => { if (o.userData.car) { o.scale.setScalar(k); if (o.userData.base) { const b = o.userData.base; o.position.set(b[0] + o.userData.slot * 3 * k, b[1] + 1, b[2]); } if (o.userData.lights) { o.userData.lights[0].visible = !!blink; o.userData.lights[1].visible = !blink; } } });
  for (const u of S.units) if (u.state === 'moving' && u.mark) { const p = along(u.path, u.times, S.t); u.mark.position.set(p[0], groundY(p[0], p[1]) + 1, p[1]); u.mark.rotation.y = p[2]; }
  const showCar = ended || $('show').checked, cp = carPos(); carMark.visible = showCar; carMark.position.set(cp[0], groundY(cp[0], cp[1]), cp[1]);
  hoverMark.visible = hover >= 0 && !ended; if (hover >= 0) { const p = P3(hover); hoverMark.position.set(p[0], p[1] + 3, p[2]); }
  pingMark.visible = !!(S.ping && S.t - S.ping.t < 14); if (pingMark.visible) { const p = P3(S.ping.n), r = 20 + (S.t - S.ping.t) * 14; pingMark.position.set(p[0], p[1] + 4, p[2]); pingMark.scale.set(r, r, 1); pingMark.material.opacity = 1 - (S.t - S.ping.t) / 14; }
  const kb = Math.max(1, camera.position.distanceTo(controls.target) / 1400); overlay.traverse(o => { if (o.userData.beacon) o.scale.set(kb, Math.min(kb, 2.2), kb); else if (o.userData.ring) o.scale.set(kb, kb, 1); });
  // tags on the most urgent ways out
  const L = $('labels'), r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3(); let html = '';
  if (!ended) for (const [t, n] of z.exits.slice(0, 6)) { const p = P3(n); v.set(p[0], p[1] + 34 * Math.min(kb, 2.2), p[2]).project(camera); if (v.z > 1) continue; html += '<div class="xl" style="left:' + Math.max(70, Math.min(r.width - 90, (v.x + 1) / 2 * r.width)).toFixed(0) + 'px;top:' + Math.max(96, Math.min(r.height - 8, (1 - v.y) / 2 * r.height)).toFixed(0) + 'px">' + fmt(t - S.t) + '<small>' + (A.nm[n] || '') + '</small></div>'; }
  if (L.dataset.h !== html) { L.dataset.h = html; L.innerHTML = html; }
}
function pick3(e) { const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1, 0.5).unproject(camera), o = camera.position, d = v.sub(o).normalize();
  if (d.y >= -0.01) return null; let t = Math.max(0, (o.y - 260) / -d.y);
  for (; t < 20000; t += 3) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < -5) break; if (x >= 0 && z >= 0 && x < SIZE && z < SIZE && y <= lodAt(W.lodLow, x | 0, z | 0) + 2) return [x, z]; } return null; }
// the junction nearest the pointer on screen, so tall buildings and tilt never push the choice sideways
function pickNode(e) { const hit = pick3(e); if (!hit) return -1; const r = renderer.domElement.getBoundingClientRect(), mx2 = e.clientX - r.left, my = e.clientY - r.top, d = camera.position.distanceTo(controls.target), v = new THREE.Vector3(); let best = -1, bd = touchMode ? 46 : 30;
  for (const n of around(hit[0] | 0, hit[1] | 0, Math.max(40, Math.min(220, d * 0.05)))) { if (A.exit[n]) continue; const p = P3(n); v.set(p[0], p[1], p[2]).project(camera); const px = Math.hypot((v.x + 1) / 2 * r.width - mx2, (1 - v.y) / 2 * r.height - my) - (A.uadj[n].length > 4 ? 6 : 0); if (px < bd) { bd = px; best = n; } } return best; }
let fly = null, lastPtr = null, repick = 0, tipTick = 0, touchMode = false, fingers = 0, multi = false;
const clearPick = () => { hover = -1; hoverInfo = null; $('pick').style.display = 'none'; $('pick').dataset.h = ''; };
addEventListener('pointerdown', e => { const t = e.pointerType === 'touch' || e.pointerType === 'pen'; if (t !== touchMode) { touchMode = t; document.body.classList.toggle('touch', t); if (!t) clearPick(); } }, true);
function homeView() { fly = null; controls.target.set(C, lodAt(W.lodLow, C, C), C); camera.position.set(C, 3900, C + 3300); controls.update(); }
function flyTo(x, z, dist) { const t = controls.target.clone(), p = camera.position.clone(), nt = new THREE.Vector3(x, groundY(x | 0, z | 0), z), dir = p.clone().sub(t).normalize().multiplyScalar(dist ?? p.distanceTo(t)); fly = { t0: performance.now(), t, p, nt, np: nt.clone().add(dir) }; }
function init3d() {
  renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fc3d8); worldGroup = new THREE.Group(); overlay = new THREE.Group(); scene.add(worldGroup, overlay);
  detailMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  blockMat = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, uR: { value: 2300 } }, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 nrm; varying vec2 vUv; varying vec2 vXZ; varying float vS; void main(){ vXZ = position.xz; vUv = (position.xz - nrm.xz) / 5120.0; vS = nrm.y > 0.5 ? 1.0 : nrm.z > 0.5 ? 0.8 : nrm.z < -0.5 ? 0.62 : nrm.x > 0.5 ? 0.72 : 0.68; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform float uR; varying vec2 vUv; varying vec2 vXZ; varying float vS; void main(){ vec3 c = texture2D(map, vUv).rgb * vS; if (distance(vXZ, vec2(2560.0)) > uR) c *= 0.5; gl_FragColor = vec4(c, 1.0); }' });
  camera = new THREE.PerspectiveCamera(40, 1, 5, 30000); controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }; controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  controls.screenSpacePanning = false; controls.maxPolarAngle = 1.3; controls.minDistance = 120; controls.maxDistance = 9000; controls.enableDamping = true; controls.zoomSpeed = 2.6;
  const fit = () => { const r = $('world').getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); sizeMap(); }; addEventListener('resize', fit); fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe($('world'));
  const el = renderer.domElement; let down = null;
  el.addEventListener('pointerdown', e => { fingers++; if (fingers > 1) multi = true; else { multi = false; down = [e.clientX, e.clientY]; } fly = null; });
  el.addEventListener('pointercancel', () => { fingers = 0; down = null; });
  el.addEventListener('pointermove', e => { if (touchMode) return; lastPtr = e; if (e.buttons || !S || !W.name) { $('tip').style.display = 'none'; return; } setHover(pickNode(e), e); });
  // zooming in heads for the spot under the pointer, and the choice under the pointer is found again whenever the view moves
  el.addEventListener('wheel', e => { fly = null; if (e.deltaY < 0 && W.name) { const h = pick3(e); if (h) { const dx = (h[0] - controls.target.x) * 0.22, dz = (h[1] - controls.target.z) * 0.22; controls.target.x += dx; controls.target.z += dz; camera.position.x += dx; camera.position.z += dz; } } repick = 2; }, { capture: true, passive: true });
  controls.addEventListener('change', () => { if (!repick) repick = 1; });
  el.addEventListener('dblclick', e => { const h = pick3(e); if (h) flyTo(h[0], h[1], Math.max(300, camera.position.distanceTo(controls.target) * 0.45)); });
  el.addEventListener('pointerup', e => { fingers = Math.max(0, fingers - 1);
    // a finger tap picks the junction and shows what a block there would do; the card's button places it
    if (touchMode) { if (!fingers) { if (down && !multi && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 12 && S && W.name && !ended) setHover(pickNode(e), e); down = null; } return; }
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5 && e.button === 0 && hover >= 0) send(hover, hoverInfo); down = null; });
  el.addEventListener('pointerleave', () => { if (touchMode) return; $('tip').style.display = 'none'; hover = -1; lastPtr = null; });
  el.addEventListener('contextmenu', e => e.preventDefault());
}
function setHover(n, e) { const tip = $('tip'); if (n !== hover) { hover = n; hoverInfo = null; } if (n < 0 || ended) { tip.style.display = 'none'; if (touchMode) clearPick(); return; }
  if (!hoverInfo) hoverInfo = preview(n);
  const h = hoverInfo, r = $('world').getBoundingClientRect(), shut = S.blocks.some(b => b.n === n), going = S.units.some(u => u.target === n && u.state === 'moving'); let body;
  if (shut) body = 'Already closed'; else if (going) body = 'A unit is on its way here'; else if (!h.unit) body = '<span class="bad">No free unit</span>'; else { const m = h.car - (S.t + h.eta), now = S.zone.open;
    body = 'Unit ' + h.unit.id + ' gets here in ' + secs(h.eta) + '<br>' + (!isFinite(h.car) ? '<span class="good">The car cannot reach this</span>' : h.seen <= S.t ? '<span class="warn">The car may already be past here</span>' : m > 0.5 ? '<span class="good">Beats the car by ' + secs(m) + '</span>' : '<span class="bad">Too slow: the car could pass ' + secs(m) + ' earlier</span>') +
      '<br>' + (h.after < now ? 'Ways out: ' + now + ' → <span class="good">' + h.after + '</span>' : isFinite(h.afterEsc) && h.afterEsc - S.zone.esc > 3 ? '<span class="good">Holds the car up by ' + secs(h.afterEsc - S.zone.esc) + '</span>' : 'Closes no way out on its own'); }
  if (touchMode) { const can = !shut && !going && h.unit, html = '<b>' + (A.nm[n] || 'Junction') + '</b><br>' + body + '<div class="ctl">' + (can ? '<button class="on" id="pk1">Send unit ' + h.unit.id + ' here</button>' : '<button disabled>Nothing to send</button>') + '<button id="pk2">Cancel</button></div>', pk = $('pick');
    if (pk.dataset.h !== html) { pk.dataset.h = html; pk.innerHTML = html; if (can) $('pk1').onclick = () => { const m = hover, i = hoverInfo; clearPick(); send(m, i); }; $('pk2').onclick = clearPick; } pk.style.display = 'block'; $('toast').style.display = 'none'; tip.style.display = 'none'; return; }
  tip.innerHTML = '<b>' + (A.nm[n] || 'Junction') + '</b><br>' + body; tip.style.display = 'block'; tip.style.left = Math.max(4, Math.min(r.width - 270, e.clientX - r.left + 16)) + 'px'; tip.style.top = Math.max(4, Math.min(r.height - 90, e.clientY - r.top + 16)) + 'px'; }

// =============================================================== the paper map, small in the corner or opened large
const mc = $('map'), mx = mc.getContext('2d'), M = { img: {}, paths: null, name: '', zver: -1, zk: 0, zpath: null, dpath: null, order: null };
function sizeMap() { const r = mc.getBoundingClientRect(), d = devicePixelRatio || 1; mc.width = r.width * d; mc.height = r.height * d; }
function drawMap() {
  if (!A || !S) return; const d = devicePixelRatio || 1, wpx = mc.width / d, s = wpx / (A.R * 2 + 240), off = wpx / 2 - C * s, big = $('mapbox').classList.contains('open');
  if (M.name !== A.name) { M.name = A.name; M.paths = [0, 1, 2].map(() => new Path2D()); A.edges.forEach(([p, q, c]) => { const g = c <= 1 ? 0 : c <= 4 ? 1 : 2; M.paths[g].moveTo(...A.nodes[p]); M.paths[g].lineTo(...A.nodes[q]); }); M.zver = -1;
    if (!M.img[A.name]) { const im = new Image(); im.src = A.name + '_map.png'; M.img[A.name] = im; } }
  mx.setTransform(d, 0, 0, d, 0, 0); mx.fillStyle = '#e4dcc6'; mx.fillRect(0, 0, wpx, wpx); mx.setTransform(d * s, 0, 0, d * s, d * off, d * off); mx.lineCap = 'round';
  const im = M.img[A.name]; if (im.complete && im.naturalWidth) { mx.imageSmoothingEnabled = true; mx.drawImage(im, 0, 0, SIZE, SIZE); }
  const px = 1 / s; if (big) { mx.strokeStyle = '#fbf9f2'; mx.lineWidth = 1.2 * px; mx.stroke(M.paths[2]); } mx.strokeStyle = '#fbf9f2'; mx.lineWidth = (big ? 2.6 : 1.4) * px; mx.stroke(M.paths[1]); mx.strokeStyle = '#e9a23f'; mx.lineWidth = (big ? 3.6 : 2.2) * px; mx.stroke(M.paths[0]);
  const z = S.zone; if (M.zver !== z.ver) { M.zver = z.ver; M.order = []; A.edges.forEach(([p, q], i) => { const m = Math.min(z.seen[p], z.seen[q]), t = S.closed.get(i); if (isFinite(m) && isFinite(Math.max(z.seen[p], z.seen[q])) && !(t !== undefined && m >= t)) M.order.push([m, i]); }); M.order.sort((a, b) => a[0] - b[0]); M.zk = 0; M.zpath = new Path2D(); M.dpath = new Path2D(); }
  while (M.zk < M.order.length && M.order[M.zk][0] <= S.t) { const [p, q] = A.edges[M.order[M.zk][1]], pa = z.leads[p] || z.leads[q] ? M.zpath : M.dpath; pa.moveTo(...A.nodes[p]); pa.lineTo(...A.nodes[q]); M.zk++; }
  mx.strokeStyle = 'rgba(150,135,138,.7)'; mx.lineWidth = (big ? 6 : 4) * px; mx.stroke(M.dpath); mx.strokeStyle = 'rgba(229,72,77,.65)'; mx.lineWidth = (big ? 7 : 5) * px; mx.stroke(M.zpath);
  mx.beginPath(); mx.rect(-4000, -4000, 13120, 13120); mx.moveTo(C + A.R, C); mx.arc(C, C, A.R, 0, 6.3, true); mx.fillStyle = 'rgba(35,38,43,.55)'; mx.fill('evenodd');
  const sq = (p, r, f) => { mx.fillStyle = f; mx.fillRect(p[0] - r * px, p[1] - r * px, 2 * r * px, 2 * r * px); mx.strokeStyle = '#1b1b1b'; mx.lineWidth = px; mx.strokeRect(p[0] - r * px, p[1] - r * px, 2 * r * px, 2 * r * px); };
  const dot = (p, r, f) => { mx.beginPath(); mx.arc(p[0], p[1], r * px, 0, 6.3); mx.fillStyle = f; mx.fill(); mx.strokeStyle = '#fff'; mx.lineWidth = 1.5 * px; mx.stroke(); };
  if (!ended) for (const [, v] of z.exits) dot(A.nodes[v], big ? 4 : 2.5, '#e5484d');
  for (const n of A.cams) sq(A.nodes[n], 2.5, '#fff'); for (const u of S.units) if (u.state === 'idle') sq(A.nodes[u.home], 4, '#3d8bff');
  mx.strokeStyle = '#f4c430'; mx.lineWidth = 5 * px; mx.beginPath(); for (const b of S.blocks) for (const i of b.edges) { const e = A.edges[i]; mx.moveTo(...A.nodes[e[0]]); mx.lineTo(...A.nodes[e[1]]); } mx.stroke();
  for (const b of S.blocks) sq(A.nodes[b.n], 5, '#f4c430');
  for (const u of S.units) if (u.state === 'moving') { mx.beginPath(); u.path.forEach((n, i) => i ? mx.lineTo(...A.nodes[n]) : mx.moveTo(...A.nodes[n])); mx.strokeStyle = 'rgba(61,139,255,.85)'; mx.lineWidth = 2 * px; mx.stroke(); dot(along(u.path, u.times, S.t), 4, '#3d8bff'); }
  dot(A.nodes[A.start], 4.5, '#e5484d');
  if (ended || $('show').checked) { const c = S.car; mx.beginPath(); c.trail.forEach((n, i) => i ? mx.lineTo(...A.nodes[n]) : mx.moveTo(...A.nodes[n])); mx.lineTo(...carPos()); mx.strokeStyle = '#4a1012'; mx.lineWidth = 2.5 * px; mx.stroke(); dot(carPos(), 4.5, '#7a1f22'); }
  if (hover >= 0 && !ended) { const h = hoverInfo; if (h && h.unit) { mx.beginPath(); h.path.forEach((n, i) => i ? mx.lineTo(...A.nodes[n]) : mx.moveTo(...A.nodes[n])); mx.strokeStyle = S.t + h.eta + 0.5 < h.car ? '#2e9d52' : '#e5484d'; mx.lineWidth = 2.5 * px; mx.stroke(); } mx.beginPath(); mx.arc(...A.nodes[hover], 7 * px, 0, 6.3); mx.strokeStyle = '#f4c430'; mx.lineWidth = 2.5 * px; mx.stroke(); }
  if (controls) { const t = controls.target, cp = camera.position; mx.beginPath(); mx.moveTo(cp.x, cp.z); mx.lineTo(t.x, t.z); mx.strokeStyle = '#1b1b1b'; mx.lineWidth = 1.5 * px; mx.stroke(); mx.beginPath(); mx.arc(t.x, t.z, 6 * px, 0, 6.3); mx.strokeStyle = '#1b1b1b'; mx.lineWidth = 2 * px; mx.stroke(); }
  M.s = s; M.off = off;
}
const mapWorld = e => { const r = mc.getBoundingClientRect(); return [(e.clientX - r.left - M.off) / M.s, (e.clientY - r.top - M.off) / M.s]; };
mc.addEventListener('pointermove', e => { if (touchMode || !S || !$('mapbox').classList.contains('open')) return; const [x, z] = mapWorld(e); let n = nearest(x | 0, z | 0, Math.min(120, 14 / M.s)); if (n >= 0 && A.exit[n]) n = -1; setHover(n, e); });
mc.addEventListener('pointerleave', () => { if (touchMode) return; $('tip').style.display = 'none'; hover = -1; });
mc.addEventListener('click', e => { if (!S) return; const [x, z] = mapWorld(e); if ($('mapbox').classList.contains('open')) { if (touchMode) { let n = nearest(x | 0, z | 0, Math.min(160, 22 / M.s)); if (n >= 0 && A.exit[n]) n = -1; if (!ended) setHover(n, e); } else if (hover >= 0) send(hover, hoverInfo); } else flyTo(Math.max(0, Math.min(SIZE - 1, x)), Math.max(0, Math.min(SIZE - 1, z)), Math.min(1300, camera.position.distanceTo(controls.target))); });
function toggleMap() { const o = $('mapbox').classList.toggle('open'); $('mapbtn').textContent = o ? 'Close map' : 'Open map'; $('maplabel').textContent = o ? (TOUCH ? 'Map: tap a junction' : 'Map: click a junction to send a unit') : 'Map: click to look there'; sizeMap(); }
if (TOUCH) { $('hint').textContent = 'Drag with one finger to slide the view, pinch to zoom, turn with two fingers. Tap a junction, then Send, to place a roadblock.'; $('unithint').textContent = 'Tap a unit to choose who goes next. Tap one that is driving to call it back.'; }
$('mapbtn').onclick = toggleMap; $('fmap').onclick = toggleMap; $('fhome').onclick = () => homeView();
$('more').onclick = () => { const o = document.body.classList.toggle('more'); $('more').textContent = o ? 'Less' : 'More'; $('more').classList.toggle('on', o); };

// =============================================================== run
function frame(now) { requestAnimationFrame(frame); if (!S || !W.name || W.name !== A.name) return;
  if (running) { const dt = Math.min(0.1, (now - last) / 1000); last = now; const auto = S.zone.open === 0 ? 4 : 1; for (let g = dt * 3 * speed * auto; g > 1e-6 && running; g -= 0.1) step(Math.min(0.1, g)); if (hover >= 0 && Math.floor(now / 400) !== Math.floor((now - 17) / 400)) { hoverInfo = null; if (touchMode) setHover(hover, null); else if (lastPtr && !lastPtr.buttons) setHover(hover, lastPtr); else hoverInfo = preview(hover); } ui(); }
  if (fly) { const k = Math.min(1, (now - fly.t0) / 700), s = k * k * (3 - 2 * k); controls.target.lerpVectors(fly.t, fly.nt, s); camera.position.lerpVectors(fly.p, fly.np, s); if (k >= 1) fly = null; }
  controls.update(); if (repick) { repick = 0; if (!touchMode && lastPtr && !lastPtr.buttons && !ended) setHover(pickNode(lastPtr), lastPtr); } streamDetail(); syncOverlay(now); renderer.render(scene, camera); drawMap(); }
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.code === 'Space') { e.preventDefault(); toggle(); } if (e.code === 'Home' || e.key === 'h' || e.key === 'H') homeView(); if (e.key === 'm' || e.key === 'M') toggleMap(); });
$('go').onclick = () => { if (ended) $('over').style.display = 'grid'; else toggle(); }; $('again').onclick = () => newGame(SCEN.indexOf(SC)); $('heli').onclick = heli; $('maplabel').textContent = 'Map: click to look there';
$('fast').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 0.5 : 1; $('fast').textContent = 'Speed: ' + ({ 1: 'normal', 2: 'fast', 0.5: 'slow' })[speed]; };
try { init3d(); requestAnimationFrame(frame); } catch (e) { $('overbox').innerHTML = '<h2>This browser cannot show 3D</h2><p>OC Lockdown needs WebGL. Try a current version of Chrome, Edge, Firefox or Safari on a computer, with hardware acceleration turned on.</p>'; $('over').style.display = 'grid'; throw e; }
Promise.all([fetch('arenas.json').then(r => r.json()), fetch('scenarios.json').then(r => r.ok ? r.json() : null).catch(() => null)]).then(([list, sc]) => { ARENAS = list;
  SCEN = sc || list.map((a, i) => ({ id: a.name, a: i, start: a.start, head: 0, units: a.units, par: a.par, label: a.label, short: a.label.split(',')[0], tier: ['Easier', 'Medium', 'Hard'][i] }));
  let go = SCEN.findIndex(x => unlocked(x) && stars(x) < 3); if (go < 0) go = 0;
  // the website can open one level directly: play/?level=7
  const q = new URLSearchParams(location.search), want = +q.get('level') - 1, direct = want >= 0 && want < SCEN.length && unlocked(SCEN[want]); if (q.get('home')) { $('home').href = q.get('home') === '1' ? '../' : '#'; }
  return newGame(direct ? want : go, !direct); }).catch(e => { console.error(e); $('overbox').innerHTML = '<h2>The game did not load</h2><p>Reload the page to try again.</p><p class="sub">Reason: ' + String(e && e.message || e).replace(/</g, '&lt;').slice(0, 160) + '</p>'; $('over').style.display = 'grid'; });
