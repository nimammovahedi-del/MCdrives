const { chromium } = require('playwright'); const fs = require('fs');
const N = __dirname + '/npm/node_modules/three/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  await p.route('**/three.min.js', r => r.fulfill({ body: fs.readFileSync(N + 'build/three.min.js'), contentType: 'text/javascript' }));
  await p.route('**/OrbitControls.js', r => r.fulfill({ body: fs.readFileSync(N + 'examples/js/controls/OrbitControls.js'), contentType: 'text/javascript' }));
  await p.route('**/fonts.g*/**', r => r.abort());
  await p.goto('http://localhost:8814/index.html'); await p.waitForFunction(() => S && W.name, null, { timeout: 120000 });
  const res = await p.evaluate(async () => { loadWorld = async () => {}; const out = [];
    for (let i = 0; i < SCEN.length; i++) { const r = []; let rec = null;
      for (let g = 0; g < 4; g++) { await newGame(i); const pl = botPlan(A.units); if (!g) rec = { i, ok: pl.ok, k: pl.out.length, plan: pl.out, slack: Math.round(pl.slack), reach: S.units.filter(u => isFinite(dijkstra([[A.start, 0]], A.uadj, A.w, 1).D[u.home])).length, ways: S.zone.open, cams: A.cams.length }; S.started = true; let n = 0; while (!ended && n++ < 6000) step(0.5); r.push(S.how[0] + S.used + (S.breach ? '!' : '')); }
      // free runs: how varied is the car, how often is it seen
      const ex = new Set(); let sight = 0; for (let g = 0; g < 8; g++) { await newGame(i); S.started = true; const f0 = S.fix[1]; let n = 0, seen = 0; while (!ended && n++ < 6000) { step(0.5); if (S.fix[1] !== f0) seen = 1; } ex.add(A.nm[S.car.at] + (S.car.at >> 0)); sight += seen; }
      rec.runs = r.join(','); rec.exits = ex.size; rec.sight = sight; out.push(rec); }
    return out; });
  fs.writeFileSync(__dirname + '/regrade.json', JSON.stringify(res)); for (const r of res) console.log(r.i, r.ok, 'k', r.k, 'par', 'slack', r.slack, 'reach', r.reach, 'ways', r.ways, 'cams', r.cams, r.runs, 'exits', r.exits, 'sight', r.sight);
  console.log('errors', errs.slice(0, 4)); await b.close();
})();
