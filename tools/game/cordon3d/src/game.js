const MPH = [65, 55, 45, 40, 35, 30, 25, 15], CARF = 0.8, UNITF = 1.6, SIZE = 5120, C = 2560;
const $ = id => document.getElementById(id);
let ARENAS = [], SCEN = [], SC = null, A = null, S = null, running = false, ended = false, hover = -1, hoverInfo = null, last = 0, speed = 1;
const fmt = t => !isFinite(t) ? 'never' : Math.floor(Math.max(0, t) / 60) + ':' + String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0');
const secs = t => Math.round(Math.abs(t)) + ' s';

// =============================================================== the game (no drawing here)
// Rules in one place:
//  - The car drives the road graph, never starts a closed road, and heads for the nearest way out of the circle.
//  - A unit that arrives closes the whole road there (roadsAt). It also reports whether the car has already been through.
//  - A camera reports the car the moment it passes. So a camera that has stayed silent proves the car is not beyond it.
//  - "Ways out" are counted against every roadblock, including units still driving, using the soonest the car could arrive.
class Heap { constructor() { this.a = []; }
  push(k, v) { const a = this.a; let i = a.length; a.push([k, v]); while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], l = a.pop(); if (a.length) { a[0] = l; let i = 0; for (;;) { let x = 2 * i + 1, y = x + 1, m = i; if (x < a.length && a[x][0] < a[m][0]) m = x; if (y < a.length && a[y][0] < a[m][0]) m = y; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
  get size() { return this.a.length; } }
// shortest times from [[node, t0]] over adj (flat [v, edge, ...]); ok(edge, timeAtItsStart, fromNode) may refuse an edge
function dijkstra(srcs, adj, w, f, ok) {
  const n = A.nodes.length, D = new Float64Array(n).fill(Infinity), P = new Int32Array(n).fill(-1), PE = new Int32Array(n).fill(-1), h = new Heap();
  for (const [s, t0] of srcs) { D[s] = t0; h.push(t0, s); }
  while (h.size) { const [d, u] = h.pop(); if (d > D[u]) continue; const ad = adj[u];
    for (let i = 0; i < ad.length; i += 2) { const v = ad[i], e = ad[i + 1]; if (ok && !ok(e, d, u)) continue; const nd = d + w[e] / f; if (nd < D[v]) { D[v] = nd; P[v] = u; PE[v] = e; h.push(nd, v); } } }
  return { D, P, PE };
}
const pathTo = (P, n) => { const p = []; for (let u = n; u !== -1; u = P[u]) p.push(u); return p.reverse(); };
function prepare(a) {
  if (a.adj) return; const n = a.nodes.length;
  a.adj = Array.from({ length: n }, () => []); a.radj = Array.from({ length: n }, () => []); a.uadj = Array.from({ length: n }, () => []); a.w = new Float64Array(a.edges.length); a.len = new Float64Array(a.edges.length); a.nm = new Array(n).fill(''); a.nmc = new Uint8Array(n).fill(9);
  a.edges.forEach((e, i) => { const [p, q, c, k, ow] = e, d = Math.hypot(a.nodes[p][0] - a.nodes[q][0], a.nodes[p][1] - a.nodes[q][1]);
    a.len[i] = d; a.w[i] = d / (MPH[c] * 0.447); a.adj[p].push(q, i); a.radj[q].push(p, i); if (!ow) { a.adj[q].push(p, i); a.radj[p].push(q, i); } a.uadj[p].push(q, i); a.uadj[q].push(p, i);
    const s = a.names[k]; if (s && s !== 'ramp') for (const v of [p, q]) if (c < a.nmc[v]) { a.nmc[v] = c; a.nm[v] = s; } });
  a.exit = new Uint8Array(n); a.nodes.forEach((p, i) => { if (Math.hypot(p[0] - C, p[1] - C) > a.R) a.exit[i] = 1; });
  a.grid = new Map(); a.nodes.forEach((p, i) => { if (!a.uadj[i].length) return; const k = (p[0] >> 6) + ',' + (p[1] >> 6); (a.grid.get(k) || a.grid.set(k, []).get(k)).push(i); });
  // every area gets at least 9 cameras: fuel stations first, then traffic cameras on main junctions far from the others
  { const cand = []; a.nodes.forEach((p, i) => { if (a.nmc[i] <= 4 && a.uadj[i].length >= 6 && !a.exit[i] && Math.hypot(p[0] - C, p[1] - C) > 500) cand.push(i); }); a.cams = a.cams.filter(n => !a.exit[n]);
    while (a.cams.length < 9 && cand.length) { let best = -1, bd = -Infinity; for (const c of cand) { let d = Infinity; for (const m of a.cams) d = Math.min(d, Math.hypot(a.nodes[c][0] - a.nodes[m][0], a.nodes[c][1] - a.nodes[m][1])); if (!a.cams.length) d = -Math.hypot(a.nodes[c][0] - C, a.nodes[c][1] - C - 900); if (d > bd) { bd = d; best = c; } } a.cams.push(best); } }
  a.cams0 = a.cams.slice(); a.camSet = new Set(a.cams);
  a.comp = new Int32Array(n).fill(-1); let nc = 0; for (let s0 = 0; s0 < n; s0++) { if (a.comp[s0] >= 0) continue; const st = [s0]; a.comp[s0] = nc; while (st.length) { const v = st.pop(), ad = a.uadj[v]; for (let i = 0; i < ad.length; i += 2) if (a.comp[ad[i]] < 0) { a.comp[ad[i]] = nc; st.push(ad[i]); } } nc++; }
}
// cameras for one chase: the area's own, plus traffic cameras part way along the quickest ways out, so sightings do happen
function levelCams(a, start) { const r = dijkstra([[start, 0]], a.adj, a.w, 1), cams = a.cams0.slice(); let added = 0;
  for (const [D, v] of exitsOf(r)) { if (added >= 4) break; const path = pathTo(r.P, v); let best = -1, bd = Infinity; for (const u of path) { const d = Math.abs(r.D[u] - D * 0.55); if (d < bd && !a.exit[u] && u !== start && r.D[u] > 15) { bd = d; best = u; } }
    if (best < 0 || cams.some(m => Math.hypot(a.nodes[m][0] - a.nodes[best][0], a.nodes[m][1] - a.nodes[best][1]) < 250)) continue; cams.push(best); added++; }
  a.cams = cams; a.camSet = new Set(cams); }
// where the patrol cars wait: spread as far apart as possible along the main roads, the same every time
function patrol(a, n) { const key = 'p' + n; if (a[key]) return a[key]; const cand = []; a.nodes.forEach((p, i) => { if (a.nmc[i] <= 4 && a.uadj[i].length >= 6 && Math.hypot(p[0] - C, p[1] - C) < a.R * 0.82) cand.push(i); });
  const out = [], dist = new Float64Array(cand.length).fill(Infinity); let cur = cand.reduce((b, i) => Math.hypot(a.nodes[i][0] - C, a.nodes[i][1] - C) < Math.hypot(a.nodes[b][0] - C, a.nodes[b][1] - C) ? i : b, cand[0]);
  for (let k = 0; k < n; k++) { out.push(cur); let bi = 0; cand.forEach((c, j) => { const d = Math.hypot(a.nodes[c][0] - a.nodes[cur][0], a.nodes[c][1] - a.nodes[cur][1]); if (d < dist[j]) dist[j] = d; if (dist[j] > dist[bi]) bi = j; }); cur = cand[bi]; }
  return a[key] = out; }
function around(wx, wz, r) { const out = [], c0 = (wx - r) >> 6, c1 = (wx + r) >> 6, d0 = (wz - r) >> 6, d1 = (wz + r) >> 6;
  for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) for (const n of A.grid.get(i + ',' + j) || []) if (Math.hypot(A.nodes[n][0] - wx, A.nodes[n][1] - wz) <= r) out.push(n); return out; }
function nearest(wx, wz, maxd) { let best = -1, bd = maxd; for (const n of around(wx, wz, maxd)) { const d = Math.hypot(A.nodes[n][0] - wx, A.nodes[n][1] - wz); if (d < bd) { bd = d; best = n; } } return best; }
const TOUCH = matchMedia('(pointer: coarse)').matches; let toastT = 0;
function say(html) { const d = document.createElement('div'); d.innerHTML = '<b>' + fmt(S.t) + '</b> ' + html; $('log').prepend(d);
  { const t = $('toast'); t.innerHTML = html; t.style.display = ''; t.style.visibility = 'visible'; clearTimeout(toastT); toastT = setTimeout(() => { t.style.visibility = 'hidden'; }, 4500); } while ($('log').children.length > 7) $('log').lastChild.remove(); }
function planCar() { const c = S.car, r = dijkstra([[c.at, 0]], A.adj, S.jit, 1, e => !S.closed.has(e));
  let best = -1, bd = Infinity; for (let n = 0; n < r.D.length; n++) if (A.exit[n] && r.D[n] < bd) { bd = r.D[n]; best = n; }
  if (best < 0) { c.path = []; return false; } c.path = pathTo(r.P, best); c.pe = c.path.map(v => r.PE[v]); c.i = 0; return true; }
// distance from point p to segment ab, and where along it (0..1) the nearest point is
function segDist(p, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, s = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)) : 0; return [Math.hypot(a[0] + dx * s - p[0], a[1] + dz * s - p[1]), s]; }
// What a roadblock at junction n closes: every road meeting there, any other lane of the same named road within 32 m
// (the far side of a divided road), and any road at the same level within 14 m. A bridge passing overhead stays open.
function roadsAt(n) { const p = A.nodes[n], names = new Set(), decks = new Set(), mine = new Set(), out = [];
  const ad = A.uadj[n]; for (let i = 0; i < ad.length; i += 2) { const e = A.edges[ad[i + 1]]; mine.add(ad[i + 1]); decks.add(e[5]); const s = A.names[e[3]]; if (s && s !== 'ramp') names.add(e[3]); }
  for (const m of around(p[0], p[1], 400)) { const am = A.uadj[m]; for (let i = 0; i < am.length; i += 2) { const k = am[i + 1], e = A.edges[k]; if (e[0] !== m || out.includes(k)) continue; let hit = mine.has(k);
    if (!hit && decks.has(e[5])) { const d = segDist(p, A.nodes[e[0]], A.nodes[e[1]])[0]; hit = d < (names.has(e[3]) ? 32 : 14); } if (hit) out.push(k); } }
  for (const k of mine) if (!out.includes(k)) out.push(k); return out; }
function closedAt(e, extra) { let t = S.closed.get(e); const p = S.pending.get(e); if (p !== undefined && (t === undefined || p < t)) t = p; if (extra) { const x = extra.get(e); if (x !== undefined && (t === undefined || x < t)) t = x; } return t; }
// soonest the car could reach each junction. mode 'seen': it cannot have passed a silent camera. mode 'now': only blocks already in place.
function flood(extra, mode) { const [f, tf] = S.fix;
  return dijkstra([[f, tf]], A.adj, A.w, CARF, (e, d, u) => { if (mode === 'seen' && u !== f && A.camSet.has(u)) return false; const t = mode === 'now' ? S.closed.get(e) : closedAt(e, extra); return !(t !== undefined && d >= t); }); }
// ways out, one per road: several lanes or driveways of one road leaving at the same place count once
function exitsOf(r) { const best = new Map(); for (let v = 0; v < r.D.length; v++) if (A.exit[v] && isFinite(r.D[v]) && r.P[v] >= 0 && !A.exit[r.P[v]]) { const p = A.nodes[v], nm = A.nm[v], key = nm ? nm + '|' + Math.floor((Math.atan2(p[1] - C, p[0] - C) + Math.PI) / (Math.PI / 4)) : (p[0] >> 8) + ',' + (p[1] >> 8); const b = best.get(key); if (!b || r.D[v] < b[0]) best.set(key, [r.D[v], v]); }
  return [...best.values()].sort((a, b) => a[0] - b[0]); }
function zone() {
  S.pending = new Map(); for (const u of S.units) if (u.state === 'moving') for (const e of u.roads) if (!S.pending.has(e) || u.eta < S.pending.get(e)) S.pending.set(e, u.eta);
  const r = flood(), seen = flood(null, 'seen'), ex = exitsOf(r), now = exitsOf(flood(null, 'now'));
  // which junctions still lead to a way out
  const leads = new Uint8Array(A.nodes.length), st = []; for (const [, v] of ex) { leads[v] = 1; st.push(v); }
  while (st.length) { const v = st.pop(), ra = A.radj[v]; for (let i = 0; i < ra.length; i += 2) { const u = ra[i], e = ra[i + 1]; if (leads[u] || !isFinite(r.D[u])) continue; const t = closedAt(e); if (t !== undefined && r.D[u] >= t) continue; leads[u] = 1; st.push(u); } }
  S.zone = { D: r.D, seen: seen.D, exits: ex, esc: ex.length ? ex[0][0] : Infinity, open: ex.length, openNow: now.length, leads, ver: (S.zone ? S.zone.ver : 0) + 1 };
  // the fewest further roadblocks that would still seal the area, or -1 when the free units can no longer do it
  { const idle = S.units.filter(u => u.state === 'idle').length; S.zone.need = !ex.length ? 0 : idle ? solve(idle).k : -1; }
}
// everything the player wants to know before committing a unit to junction n
function preview(n) { const idle = S.units.filter(u => u.state === 'idle'); if (!idle.length) return { unit: null };
  const r = dijkstra([[n, 0]], A.uadj, A.w, UNITF); let u = idle.find(x => x.id === S.pick) || null; if (!u) { u = idle[0]; for (const x of idle) if (r.D[x.home] < r.D[u.home]) u = x; }
  if (!isFinite(r.D[u.home])) return { unit: null }; const eta = r.D[u.home], path = pathTo(r.P, u.home).reverse(), roads = roadsAt(n), extra = new Map(roads.map(e => [e, S.t + eta]));
  const after = exitsOf(flood(extra)); return { unit: u, eta, path, roads, car: S.zone.D[n], seen: S.zone.seen[n], after: after.length, afterEsc: after.length ? after[0][0] : Infinity }; }
function send(n, info) {
  if (ended || n < 0 || S.blocks.some(b => b.n === n) || S.units.some(u => u.target === n && u.state === 'moving')) return false;
  const p = info || preview(n); if (!p.unit) { say('No free units. Call one back or wait.'); return false; }
  const u = p.unit, r = dijkstra([[u.home, 0]], A.uadj, A.w, UNITF); u.path = pathTo(r.P, n); u.times = u.path.map(q => r.D[q] + S.t); u.state = 'moving'; u.target = n; u.eta = S.t + r.D[n]; u.roads = p.roads; S.pick = 0; S.dirty = true;
  say('Unit ' + u.id + ' to <b>' + (A.nm[n] || 'a junction') + '</b>, ' + secs(r.D[n]) + ' away.'); zone(); if (S.zone.open === 0) S.planned = true; hoverInfo = null; ui(); return true;
}
function recall(u) { if (ended || u.state !== 'moving') return; let i = 0; while (i < u.path.length - 1 && u.times[i + 1] <= S.t) i++; u.home = u.path[i]; u.state = 'idle'; u.target = -1; S.planned = false; S.dirty = true; say('Unit ' + u.id + ' called back. It waits on <b>' + (A.nm[u.home] || 'the road') + '</b>.'); zone(); hoverInfo = null; ui(); }
function along(path, times, t) { let i = 0; while (i < path.length - 2 && times[i + 1] < t) i++; const a = A.nodes[path[i]], b = A.nodes[path[Math.min(i + 1, path.length - 1)]], f = path.length < 2 ? 0 : Math.min(1, Math.max(0, (t - times[i]) / Math.max(1e-6, times[i + 1] - times[i]))); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[0] - a[0], b[1] - a[1])]; }
function carPos() { const c = S.car; if (c.to < 0) return A.nodes[c.at]; const a = A.nodes[c.from], b = A.nodes[c.to], f = Math.min(1, Math.max(0, (S.t - c.t0) / Math.max(1e-6, c.t1 - c.t0))); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
// a confirmed position: the stain restarts from here
function sighting(n, t, text) { if (t <= S.fix[1]) return; S.fix = [n, t]; S.ping = { n, t: S.t }; zone(); if (text) say(text); }
function step(dt) {
  S.t += dt; const c = S.car;
  for (const u of S.units) if (u.state === 'moving' && S.t >= u.eta) {
    u.state = 'posted'; const shut = u.roads.filter(e => !S.closed.has(e)); for (const e of shut) S.closed.set(e, S.t); S.blocks.push({ n: u.target, t: S.t, edges: shut }); S.dirty = true;
    const k = c.trail.lastIndexOf(u.target), name = '<b>' + (A.nm[u.target] || 'the junction') + '</b>';
    if (k >= 0 && S.t > 0.5) { say('Unit ' + u.id + ' closed ' + name + ' too late: the car passed ' + secs(S.t - c.trailT[k]) + ' ago.'); if (c.trailT[k] > S.fix[1]) { S.fix = [u.target, c.trailT[k]]; S.ping = { n: u.target, t: S.t }; } }
    else say('Unit ' + u.id + ' has closed ' + name + '. Nothing has come through.');
    // the car is on a road that just closed: stopped at the block if it is still short of it, turning back if it has room
    if (c.to >= 0 && shut.includes(c.e)) { const [, s] = segDist(A.nodes[u.target], A.nodes[c.from], A.nodes[c.to]), f = (S.t - c.t0) / Math.max(1e-6, c.t1 - c.t0);
      if (f < s) { const gap = (s - f) * A.len[c.e]; if (gap > 60) { const done = S.t - c.t0, whole = c.t1 - c.t0; [c.from, c.to] = [c.to, c.from]; c.t0 = S.t - (whole - done); c.t1 = S.t + done; c.turned = true; c.stopAt = null; }
        else c.stopAt = Math.min(c.stopAt ?? Infinity, c.t0 + s * (c.t1 - c.t0)); } }
    c.replan = true; zone(); }
  for (let guard = 0; !ended && guard < 600; guard++) {
    if (c.to < 0) {
      if (c.replan || c.path[c.i] !== c.at || c.i + 1 >= c.path.length) { c.replan = false; if (!planCar()) { if (S.zone.open > 0) c.caughtAt = A.nodes[c.at]; return finish(S.zone.open > 0 ? 'caught' : 'sealed'); } }
      const nx = c.path[c.i + 1], e = c.pe[c.i + 1]; if (nx === undefined) return finish('escaped');
      if (S.closed.has(e)) { S.breach++; console.error('car entered a closed road', e); }
      c.from = c.at; c.to = nx; c.e = e; c.t0 = c.tArr ?? S.t; c.t1 = c.t0 + A.w[e] / CARF; c.turned = false; c.stopAt = null; }
    if (c.stopAt != null && S.t >= c.stopAt) { S.t = Math.max(c.stopAt, S.t - dt); c.caughtAt = carPos(); return finish('caught'); }
    if (S.t < c.t1) break;
    c.at = c.to; c.tArr = c.t1; c.to = -1; c.trail.push(c.at); c.trailT.push(c.tArr); if (c.turned) c.replan = true; else c.i++;
    if (A.exit[c.at]) return finish('escaped');
    if (A.camSet.has(c.at)) sighting(c.at, c.tArr, 'Camera sighting on <b>' + (A.nm[c.at] || 'a side road') + '</b>.');
  }
  // a unit driving to its post spots the car if they come within 90 m
  if (c.to >= 0 && S.t - S.lastSeen > 6) { const cp = carPos(); for (const u of S.units) if (u.state === 'moving') { const p = along(u.path, u.times, S.t); if (Math.hypot(p[0] - cp[0], p[1] - cp[1]) < 90) { S.lastSeen = S.t; sighting(...(c.turned ? [c.to, c.t1] : [c.from, c.t0]), 'Unit ' + u.id + ' has eyes on the car near <b>' + (A.nm[c.to] || 'a side road') + '</b>.'); break; } } }
  if (!ended && S.zone.openNow === 0 && S.t > 0) return finish('sealed');
}
function heli() { if (ended || S.heli || !S.started) return; S.heli = true; const c = S.car; S.fix = [-1, -Infinity]; sighting(...(c.to < 0 ? [c.at, S.t] : c.turned ? [c.to, c.t1] : [c.from, c.t0]), 'Helicopter has the car near <b>' + (A.nm[c.to >= 0 ? c.to : c.at] || 'a side road') + '</b>. It cannot stay.'); ui(); }
function finish(how) { ended = true; running = false; S.how = how; S.dirty = true; try { clearPick(); } catch (e) {}
  const used = S.units.filter(u => u.state !== 'idle').length, open = how === 'caught' && S.planned ? 0 : S.zone.open; // a plan that sealed the area when it was sent is not luck S.used = used;
  let got = how === 'escaped' ? 0 : used <= A.par ? 3 : used <= A.par + 2 ? 2 : 1; if (how === 'caught' && open > 0) got = 1;
  const where = A.nm[S.car.to >= 0 ? S.car.to : S.car.at] || 'a side road', head = { caught: 'Caught', sealed: 'Sealed in', escaped: 'It got away' }[how];
  const body = how === 'caught' ? 'The car ran into your roadblock on ' + where + '.' + (open ? ' ' + open + (open === 1 ? ' way out was' : ' ways out were') + ' still uncovered, so that was luck: one star.' : '') : how === 'sealed' ? 'Every way out is closed. Units are moving in.' : 'The car left the area on ' + where + '.';
  if (got) { try { const k = 'cordon.' + SC.id, old = +(localStorage.getItem(k) || 0); if (got > old) localStorage.setItem(k, got); } catch (e) {} }
  const i = SCEN.indexOf(SC), nextOk = got > 0 && i + 1 < SCEN.length && unlocked(SCEN[i + 1]); $('overbox').className = 'box';
  $('overbox').innerHTML = '<h2>' + head + '</h2><p>' + body + '</p><p>Time ' + fmt(S.t) + '. Units used: ' + used + ' of ' + A.units + '. Par is ' + A.par + (S.pauses ? '.' : '. No pauses.') + '</p>' +
    (got ? '<p style="font:400 40px/1 var(--display);color:var(--paint)">' + '★'.repeat(got) + '<span style="color:var(--line)">' + '★'.repeat(3 - got) + '</span></p>' : '') +
    '<p class="sub">The dark line shows the route the car really took' + (SC.plan && how !== 'sealed' ? ', and the white rings show one set of blocks that seals this chase' : '') + '.</p><div class="ctl"><button class="big on" id="ob1">' + (nextOk ? 'Next level' : 'Try again') + '</button><button id="ob2">' + (nextOk && got < 3 ? 'Try again' : 'Look around') + '</button></div><div class="ctl3" style="margin-top:6px"><button id="ob3">All levels</button><button id="ob4"' + (nextOk ? '' : ' hidden') + '>' + (nextOk && got < 3 ? 'Look around' : 'Try again') + '</button></div>';
  $('over').style.display = 'grid'; $('ob1').onclick = () => newGame(nextOk ? i + 1 : i); $('ob2').onclick = () => { if (nextOk && got < 3) newGame(i); else $('over').style.display = 'none'; }; $('ob3').onclick = menu; $('ob4').onclick = () => { if (nextOk && got < 3) $('over').style.display = 'none'; else newGame(i); };
  ui(); tabs(); if (typeof flyTo === 'function') { if (S.car.caughtAt) flyTo(...S.car.caughtAt, 700); else if (how === 'escaped') flyTo(...A.nodes[A.start], 3200); }
}
function intro() { const head = SC.head ? 'It has a ' + SC.head + ' second head start.' : 'It has only just left.';
  $('overbox').innerHTML = '<h2>' + SC.label + '</h2><p>A getaway car has left the red marker. ' + head + ' You cannot see it. The red on the roads is everywhere it could be.</p>' + (SCEN.some(x => stars(x) > 0) ? '' : '<ol><li><b>Goal:</b> bring "ways out open" down to zero. The banner says how few roadblocks can still do it. Each red tag on the edge is a way out, with the soonest the car could reach it.</li><li>' + (TOUCH ? '<b>Tap a junction</b> to see who would go, whether they beat the car there, and how many ways out it closes. Then tap Send. Drag with one finger to move the view, pinch to zoom, turn with two fingers.' : '<b>Point at a junction</b> to see who would go, whether they beat the car there, and how many ways out it closes. Click to send them.') + '</li><li><b>A roadblock closes the whole road</b> at that spot. The unit also radios whether the car already came through.</li><li><b>Cameras</b> (white) report the car if it passes, so quiet cameras shrink the red.</li></ol>') + '<p class="sub">' + (SC.live ? '<b>Live chase:</b> the clock starts when you take the call and cannot be paused. ' : 'The clock is stopped. Plan as long as you like, give orders, then press Start. ') + A.units + ' units. The best answer here uses ' + A.par + ' roadblocks: match it for three stars.</p><div class="ctl">' + (SC.live ? '<button class="big on" id="ob2">Take the call</button><button id="ob1" hidden></button>' : '<button class="big on" id="ob1">Plan</button><button id="ob2">Start now</button>') + '</div>';
  $('over').style.display = 'grid'; $('ob1').onclick = () => { $('over').style.display = 'none'; }; $('ob2').onclick = () => { $('over').style.display = 'none'; toggle(true); }; }
function toggle(on) { if (ended || !S) return; const was = running; if (SC.live && S.started && was && !(on ?? false)) { say('Live chase: no pausing.'); return; } running = on ?? !running; if (running) S.started = true; else if (was && S.started) S.pauses++; last = performance.now(); ui(); }
function ui() { const z = S.zone; $('clock').textContent = fmt(S.t); $('esc').textContent = z.open ? fmt(z.esc - S.t) : 'none'; $('esc').className = 'v ' + (z.open ? 'alert' : 'ok'); $('open').textContent = z.open; $('open').className = 'v ' + (z.open ? 'alert' : 'ok');
  $('par').textContent = 'par ' + A.par; $('units').innerHTML = S.units.map(u => '<button class="u ' + u.state + (S.pick === u.id ? ' sel' : '') + '" data-u="' + u.id + '" title="Unit ' + u.id + ', ' + ({ idle: 'free', moving: 'driving: click to call back', posted: 'on a roadblock' })[u.state] + '">' + u.id + '</button>').join('');
  $('go').textContent = ended ? 'Results' : running ? (SC.live ? 'Live' : 'Pause') : S.started ? 'Resume' : 'Start'; $('go').disabled = !ended && running && !!SC.live; $('heli').disabled = S.heli || !S.started || ended; $('heli').textContent = S.heli ? 'Helicopter used' : 'Helicopter sweep';
  const moving = S.units.some(u => u.state === 'moving'); $('goal').className = z.open ? '' : 'ok';
  $('goalb').textContent = ended ? ({ caught: 'Caught', sealed: 'Sealed in', escaped: 'It got away' })[S.how] : z.open ? (z.need > 0 ? z.need + (z.need === 1 ? ' more roadblock seals it' : ' more roadblocks seal it') : z.open + (z.open === 1 ? ' way out open' : ' ways out open')) : 'Every way out is covered';
  $('goals').textContent = ended ? '' : z.open ? (z.need > 0 ? z.open + ' ways out open. ' : '') + 'Soonest: ' + (A.nm[z.exits[0][1]] || 'a side road') + ' in ' + fmt(z.esc - S.t) + (z.need < 0 ? '. Too open to seal now: block its likely road' : '') + (S.started ? '' : '. Clock stopped') : moving ? 'Hold on while your units get into place' : 'Closing in'; }
$('units').onclick = e => { const b = e.target.closest('[data-u]'); if (!b || !S) return; const u = S.units.find(x => x.id === +b.dataset.u); if (u.state === 'moving') recall(u); else if (u.state === 'idle') { S.pick = S.pick === u.id ? 0 : u.id; hoverInfo = null; ui(); } };
const stars = sc => { try { return +(localStorage.getItem('cordon.' + sc.id) || 0); } catch (e) { return 0; } };
const districts = () => [...new Set(SCEN.map(x => x.a))];
const distOpen = d => true; // every district is open from the start (Nima, 2026-11-29)
const unlocked = sc => distOpen(districts().indexOf(sc.a));
function tabs() { const i = SCEN.indexOf(SC); $('lvlk').textContent = 'Level ' + (i + 1) + ' of ' + SCEN.length; $('lvlt').textContent = SC.tier; $('lvln').textContent = SC.label; $('lvlnext').disabled = i + 1 >= SCEN.length || !unlocked(SCEN[i + 1]); }
// the title and level screen
function menu() { if (running && S && !ended) { if (SC.live) { say('Live chase: finish it first.'); return; } toggle(false); } const ds = districts(), total = SCEN.reduce((t, x) => t + stars(x), 0), box = $('overbox'); box.className = 'box wide';
  let h = '<h2>OC Lockdown</h2><p>A getaway car is loose on the real roads of Orange County. Close every way out before it reaches one.</p><p class="sub">' + SCEN.length + ' chases in ' + ds.length + ' districts. You have ' + total + ' of ' + SCEN.length * 3 + ' stars. Three stars means sealing the area with no more roadblocks than the best possible answer.</p>';
  ds.forEach((a, d) => { const open = distOpen(d); h += '<div class="dist"><h3>' + ARENAS[a].label + (open ? '' : '<small>Locked. Earn 4 stars in ' + ARENAS[ds[d - 1]].label + '.</small>') + '</h3><div class="lv">' +
    SCEN.filter(x => x.a === a).map(x => { const k = SCEN.indexOf(x), st = stars(x); return '<button data-l="' + k + '"' + (open ? '' : ' disabled') + (x === SC ? ' class="cur"' : '') + '><b>' + (k + 1) + '</b>' + x.short + '<small>' + x.tier + ', par ' + x.par + '</small><span class="st">' + '★'.repeat(st) + '<i>' + '★'.repeat(3 - st) + '</i></span></button>'; }).join('') + '</div></div>'; });
  box.innerHTML = h; $('over').style.display = 'grid'; box.onclick = e => { const b = e.target.closest('[data-l]'); if (!b || b.disabled) return; box.onclick = null; newGame(+b.dataset.l); }; }
$('lvls').onclick = menu; $('lvlnext').onclick = () => { const i = SCEN.indexOf(SC); if (i + 1 < SCEN.length && !(running && SC.live)) newGame(i + 1); };
async function newGame(i, toMenu) { try { clearPick(); document.body.classList.remove('more'); $('more').textContent = 'More'; $('more').classList.remove('on'); } catch (e) {}
  $('overbox').className = 'box'; $('overbox').onclick = null; ended = false; running = false; SC = SCEN[i]; A = ARENAS[SC.a]; prepare(A); A.start = SC.start; A.units = SC.units; A.par = SC.par; tabs();
  levelCams(A, A.start); const rf = A.names.map(() => 0.6 + Math.random() * 0.9), jit = new Float64Array(A.w.length); for (let k = 0; k < jit.length; k++) jit[k] = A.w[k] * (A.names[A.edges[k][3]] ? rf[A.edges[k][3]] : 1) * (0.88 + Math.random() * 0.24);
  S = { t: 0, jit, closed: new Map(), pending: new Map(), blocks: [], units: [], fix: [A.start, -SC.head], used: 0, breach: 0, pauses: 0, pick: 0, lastSeen: -99, started: false, heli: false, dirty: true, zone: null,
    car: { at: A.start, from: A.start, to: -1, e: -1, t0: 0, t1: 0, tArr: -SC.head, path: [], pe: [], i: 0, trail: [A.start], trailT: [-SC.head] } };
  // patrol cars that have no road to the scene (across the water, say) sit this chase out
  { const homes = patrol(A, SC.units).filter(h => A.comp[h] === A.comp[A.start]); homes.forEach((h, k) => S.units.push({ id: k + 1, home: h, state: 'idle', target: -1 })); A.units = homes.length; }
  $('log').innerHTML = ''; planCar(); zone(); step(0); ui();
  if (typeof loadWorld === 'function') await loadWorld(A);
  if (typeof controls !== 'undefined' && controls && W.name) { fly = null; controls.target.set(C, lodAt(W.lodLow, C, C), C); camera.position.set(C, 3900, C + 3300); controls.update(); }
  say('Robbery reported near <b>' + (A.nm[A.start] || SC.short || 'a side road') + '</b>.'); if (toMenu) menu(); else intro();
}
// The solver used to grade chases and to show one sealing answer afterwards: the smallest set of junctions that cuts the
// start off from every way out, choosing only junctions some free unit can reach before the car possibly could.
function solve(limit, margin = 3, ban = null) { const n = A.nodes.length, car = flood().D, idle = S.units.filter(u => u.state === 'idle'); if (!idle.length) return { k: -1, nodes: [] };
  const eta = dijkstra(idle.map(u => [u.home, S.t]), A.uadj, A.w, UNITF).D, src = S.fix[0], T = 2 * n, INF = 1e9;
  const head = new Int32Array(2 * n + 1).fill(-1), to = [], cap = [], nxt = []; const arc = (u, v, c) => { to.push(v); cap.push(c); nxt.push(head[u]); head[u] = to.length - 1; to.push(u); cap.push(0); nxt.push(head[v]); head[v] = to.length - 1; };
  for (let v = 0; v < n; v++) { if (!isFinite(car[v])) continue; if (A.exit[v]) { arc(2 * v, T, INF); continue; } const can = v !== src && eta[v] + margin < car[v] && !(ban && ban.has(v)) && !S.blocks.some(b => b.n === v); arc(2 * v, 2 * v + 1, can ? 1 : INF);
    const ad = A.adj[v]; for (let i = 0; i < ad.length; i += 2) { const t = closedAt(ad[i + 1]); if (t !== undefined && car[v] >= t) continue; if (isFinite(car[ad[i]])) arc(2 * v + 1, 2 * ad[i], INF); } }
  const prev = new Int32Array(2 * n + 1), seen = new Uint8Array(2 * n + 1); let flow = 0;
  const bfs = () => { seen.fill(0); const q = [2 * src]; seen[2 * src] = 1; for (let h = 0; h < q.length; h++) { const u = q[h]; for (let e = head[u]; e >= 0; e = nxt[e]) if (cap[e] > 0 && !seen[to[e]]) { seen[to[e]] = 1; prev[to[e]] = e; if (to[e] === T) return true; q.push(to[e]); } } return false; };
  while (bfs()) { let bott = INF; for (let v = T; v !== 2 * src; v = to[prev[v] ^ 1]) bott = Math.min(bott, cap[prev[v]]); if (bott >= INF || ++flow > limit) return { k: -1, nodes: [] }; for (let v = T; v !== 2 * src; v = to[prev[v] ^ 1]) { cap[prev[v]] -= 1; cap[prev[v] ^ 1] += 1; } }
  const nodes = []; for (let v = 0; v < n; v++) if (seen[2 * v] && !seen[2 * v + 1]) nodes.push(v); nodes.sort((a, b) => (car[a] - eta[a]) - (car[b] - eta[b])); return { k: nodes.length, nodes }; }
// give each junction of the answer its own unit that arrives in time; a junction nobody can cover is ruled out and the cut is found again
function botPlan(limit) { const idle = S.units.filter(u => u.state === 'idle'), car = S.zone.D, ban = new Set(); let sol, pickOf, first = -2;
  for (let round = 0; round < 12; round++) { sol = solve(limit, 3, ban); if (first === -2) first = sol.k; if (sol.k < 0) return { ok: false, out: [], k: first };
    const opts = sol.nodes.map(nd => { const D = dijkstra([[nd, 0]], A.uadj, A.w, UNITF).D; return idle.filter(u => S.t + D[u.home] + 1 < car[nd]).sort((a, b) => D[a.home] - D[b.home]); });
    const owner = new Map(); pickOf = new Array(sol.nodes.length).fill(null); const tryNode = (i, seen) => { for (const u of opts[i]) { if (seen.has(u.id)) continue; seen.add(u.id); if (!owner.has(u.id) || tryNode(owner.get(u.id), seen)) { owner.set(u.id, i); pickOf[i] = u; return true; } } return false; };
    let bad = -1; for (const i of sol.nodes.map((_, i) => i).sort((a, b) => opts[a].length - opts[b].length)) if (!tryNode(i, new Set())) { bad = i; break; }
    if (bad < 0) break; ban.add(sol.nodes[bad]); if (round === 11) return { ok: false, out: [], k: first }; }
  const out = []; sol.nodes.forEach((nd, i) => { S.pick = pickOf[i].id; if (send(nd)) out.push(nd); }); return { ok: S.zone.open === 0, out, k: first, slack: Math.min(...sol.nodes.map(nd => car[nd] - S.units.find(u => u.target === nd).eta)) }; }
