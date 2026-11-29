const { chromium } = require('playwright'); const fs = require('fs');
const N = __dirname + '/npm/node_modules/three/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300))); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.route('**/three.min.js', r => r.fulfill({ body: fs.readFileSync(N + 'build/three.min.js'), contentType: 'text/javascript' }));
  await p.route('**/OrbitControls.js', r => r.fulfill({ body: fs.readFileSync(N + 'examples/js/controls/OrbitControls.js'), contentType: 'text/javascript' }));
  await p.route('**/fonts.g*/**', r => r.abort());
  await p.goto('http://localhost:8814/index.html'); await p.waitForFunction(() => S && W.name && document.getElementById('ob1'), null, { timeout: 90000 });
  for (let i = 0; i < 6; i++) {
    const r = await p.evaluate(async i => { const res = { solver: [], naive: [] };
      for (let g = 0; g < 6; g++) { await newGame(i); document.getElementById('over').style.display = 'none'; const pl = botPlan(A.units); S.started = true; let n = 0; while (!ended && n++ < 6000) step(0.5); res.solver.push(S.how[0] + S.used + (S.breach ? '!' : '')); }
      // a careless player: every 12 s sends the nearest unit to a junction 40% of the way along the soonest escape route
      for (let g = 0; g < 6; g++) { await newGame(i); document.getElementById('over').style.display = 'none'; S.started = true; let n = 0; while (!ended && n++ < 6000) { if (n % 24 === 1 && S.zone.open) { const r = flood(), ex = exitsOf(r); if (ex.length) { const path = pathTo(r.P, ex[0][1]); const nd = path[Math.floor(path.length * 0.4)]; if (!A.exit[nd]) send(nd); } } step(0.5); } res.naive.push(S.how[0] + S.used); }
      return res; }, i);
    console.log(i + 1, JSON.stringify(r));
  }
  await p.evaluate(() => newGame(4)); await p.waitForTimeout(9000); await p.click('#ob1'); await p.waitForTimeout(800); await p.screenshot({ path: process.argv[2] + '/f1.png' });
  await p.evaluate(() => { botPlan(A.units); toggle(true); }); await p.waitForTimeout(5000);
  await p.evaluate(() => { toggle(false); const u = S.units.find(u => u.state === 'moving'); flyTo(u.mark.position.x, u.mark.position.z, 300); }); await p.waitForTimeout(12000); await p.screenshot({ path: process.argv[2] + '/f2.png' });
  await p.evaluate(() => { const q = A.nodes[A.start]; flyTo(q[0], q[1], 1700); }); await p.waitForTimeout(9000); await p.screenshot({ path: process.argv[2] + '/f3.png' });
  console.log('errors', errs.slice(0, 5)); await b.close();
})();
