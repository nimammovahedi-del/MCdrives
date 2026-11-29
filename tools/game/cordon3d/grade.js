const { chromium } = require('playwright'); const fs = require('fs');
const N = __dirname + '/npm/node_modules/three/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  p.on('pageerror', e => console.log('ERR', String(e.stack || e).slice(0, 300)));
  await p.route('**/three.min.js', r => r.fulfill({ body: fs.readFileSync(N + 'build/three.min.js'), contentType: 'text/javascript' }));
  await p.route('**/OrbitControls.js', r => r.fulfill({ body: fs.readFileSync(N + 'examples/js/controls/OrbitControls.js'), contentType: 'text/javascript' }));
  await p.route('**/fonts.g*/**', r => r.abort());
  await p.goto('http://localhost:8814/index.html'); await p.waitForFunction(() => S && W.name && document.getElementById('ob1'), null, { timeout: 90000 });
  const all = [];
  for (let a = 0; a < 3; a++) {
    const starts = await p.evaluate(a => { A = ARENAS[a]; prepare(A); const out = [], taken = []; A.nodes.forEach((q, i) => { if (A.uadj[i].length < 6 || Math.hypot(q[0] - 2560, q[1] - 2560) > 1000) return; if (taken.some(t => Math.hypot(t[0] - q[0], t[1] - q[1]) < 330)) return; taken.push(q); out.push(i); }); return out.slice(0, 18); }, a);
    for (const start of starts.slice(0, 16)) for (const [head, U] of [[0, 10], [25, 10]]) {
      const r = await p.evaluate(async ({ a, start, head, U }) => {
        // set up a chase without touching the 3D world
        const setup = () => { ended = false; running = false; A = ARENAS[a]; prepare(A); A.start = start; A.units = U; A.par = 0; SC = { id: 'g', a, start, head, units: U, par: 0, label: '', short: '', tier: '' };
          const jit = new Float64Array(A.w.length); for (let k = 0; k < jit.length; k++) jit[k] = A.w[k] * (0.82 + Math.random() * 0.36);
          S = { t: 0, jit, closed: new Map(), pending: new Map(), blocks: [], units: [], fix: [start, -head], used: 0, breach: 0, pauses: 0, pick: 0, lastSeen: -99, started: false, heli: false, dirty: true, zone: null, car: { at: start, from: start, to: -1, e: -1, t0: 0, t1: 0, tArr: -head, path: [], pe: [], i: 0, trail: [start], trailT: [-head] } };
          const homes = patrol(A, U); for (let k = 0; k < U; k++) S.units.push({ id: k + 1, home: homes[k], state: 'idle', target: -1 }); planCar(); zone(); step(0); };
        const fin = finish; let res = null; finish = how => { ended = true; running = false; S.how = how; res = how; };
        const out = { a, start, head, U, name: A.nm[start], k: [], win: [], exits: 0, esc: 0, plan: null };
        for (const delay of [0, 20, 45]) { setup(); if (!delay) { out.exits = S.zone.open; out.esc = Math.round(S.zone.esc); } res = null; let t = 0; while (!ended && t < delay) { step(0.5); t += 0.5; }
          if (ended) { out.k.push(-1); out.win.push(res); continue; } const pl = botPlan(U); out.k.push(pl.ok ? pl.out.length : -1); (out.slack = out.slack || []).push(pl.ok ? Math.round(pl.slack) : -1); (out.raw = out.raw || []).push(pl.k); if (!delay && pl.ok) out.plan = pl.out;
          let g = 0; while (!ended && g++ < 4000) step(0.5); out.win.push(res || 'none'); }
        finish = fin; return out; }, { a, start, head, U });
      all.push(r); console.log(JSON.stringify(r));
    }
  }
  fs.writeFileSync(__dirname + '/grades2.json', JSON.stringify(all)); await b.close();
})();
