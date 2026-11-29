const { chromium } = require('playwright'); const fs = require('fs');
const N = __dirname + '/npm/node_modules/three/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  await p.route('**/three.min.js', r => r.fulfill({ body: fs.readFileSync(N + 'build/three.min.js'), contentType: 'text/javascript' }));
  await p.route('**/OrbitControls.js', r => r.fulfill({ body: fs.readFileSync(N + 'examples/js/controls/OrbitControls.js'), contentType: 'text/javascript' }));
  await p.route('**/fonts.g*/**', r => r.abort());
  await p.addInitScript(() => { try { for (const k of ['woodbridge-11139-0']) {} localStorage.setItem('__all', '1'); } catch (e) {} });
  const picks = [[11, 'turtlerock', 2.2], [16, 'balboa', -0.7], [22, 'spectrum', 0.9], [25, 'costamesa', 3.6], [30, 'laguna', 0.5]];
  for (const [lv, name, az] of picks) { try {
    await p.goto('http://localhost:8814/index.html'); await p.waitForFunction(() => typeof SCEN !== 'undefined' && SCEN.length > 0, null, { timeout: 60000 }); await p.evaluate(() => { for (const x of SCEN) localStorage.setItem('cordon.' + x.id, 3); }); await p.goto('http://localhost:8814/index.html?level=' + (lv + 1)); await p.waitForFunction(() => typeof S !== 'undefined' && S && W.name && W.name === A.name && document.getElementById('ob1'), null, { timeout: 150000 });
    await p.addStyleTag({ content: '#panel,#over,#goal,#mapbox,#legend,#busy,#tip{display:none!important}' });
    await p.evaluate(az => { dispatchEvent(new Event('resize')); botPlan(A.units); speed = 2; toggle(true);
      const s = A.nodes[A.start], t = new THREE.Vector3((s[0] + C) / 2, groundY(s[0] | 0, s[1] | 0), (s[1] + C) / 2), d = 1500, el = 0.62; controls.target.copy(t); camera.position.set(t.x + d * Math.cos(el) * Math.sin(az), t.y + d * Math.sin(el), t.z + d * Math.cos(el) * Math.cos(az)); controls.update(); }, az);
    await p.waitForTimeout(9000); await p.evaluate(() => { toggle(false); }); await p.waitForFunction(() => W.loading === 0, null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(25000);
    await p.screenshot({ path: __dirname + '/hero/' + name + '.png' }); console.log(name, await p.evaluate(() => [W.detail.size, S.t | 0]));
  } catch (e) { console.log(name, 'FAIL', String(e).slice(0, 200)); } }
  console.log('errors', errs.slice(0, 4)); await b.close();
})();
