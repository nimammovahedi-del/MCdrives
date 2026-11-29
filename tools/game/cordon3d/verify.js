const { chromium } = require('playwright'); const fs = require('fs');
const N = __dirname + '/npm/node_modules/three/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  await p.route('**/three.min.js', r => r.fulfill({ body: fs.readFileSync(N + 'build/three.min.js'), contentType: 'text/javascript' }));
  await p.route('**/OrbitControls.js', r => r.fulfill({ body: fs.readFileSync(N + 'examples/js/controls/OrbitControls.js'), contentType: 'text/javascript' }));
  await p.route('**/fonts.g*/**', r => r.abort());
  await p.goto('http://localhost:8814/index.html'); await p.waitForFunction(() => S && W.name, null, { timeout: 120000 });
  const res = await p.evaluate(async () => { const lw = loadWorld; loadWorld = async () => {}; const out = [];
    for (let i = 0; i < SCEN.length; i++) { const r = [];
      for (let g = 0; g < 3; g++) { await newGame(i); const pl = botPlan(A.units); S.started = true; let n = 0; while (!ended && n++ < 6000) step(0.5); r.push(S.how[0] + S.used + (S.breach ? '!' : '') + (pl.ok ? '' : '?')); }
      out.push(i + 1 + ':' + r.join(',') + '/par' + SCEN[i].par); }
    loadWorld = lw; return out; });
  console.log(res.join('  ')); console.log('errors', errs.slice(0, 4)); await b.close();
})();
