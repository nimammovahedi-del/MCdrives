const { chromium } = require('playwright'); const fs = require('fs');
const N = __dirname + '/npm/node_modules/three/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 720, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  await p.route('**/three.min.js', r => r.fulfill({ body: fs.readFileSync(N + 'build/three.min.js'), contentType: 'text/javascript' }));
  await p.route('**/OrbitControls.js', r => r.fulfill({ body: fs.readFileSync(N + 'examples/js/controls/OrbitControls.js'), contentType: 'text/javascript' }));
  await p.route('**/fonts.g*/**', r => r.abort());
  await p.goto('http://localhost:8814/index.html?level=1'); await p.waitForFunction(() => typeof S !== 'undefined' && S && W.name && W.name === A.name && document.getElementById('ob1'), null, { timeout: 150000 });
  await p.addStyleTag({ content: '#panel,#over,#goal,#mapbox,#legend,#busy,#tip,#labels{display:none!important}' }); await p.evaluate(() => dispatchEvent(new Event('resize')));
  const n = await p.evaluate(() => SCEN.length);
  for (let i = 0; i < n; i++) { const f = __dirname + '/thumbs/' + String(i + 1).padStart(2, '0') + '.png'; if (fs.existsSync(f)) continue; try {
    await p.evaluate(async i => { await newGame(i); document.getElementById('over').style.display = 'none';
      const s = A.nodes[A.start], t = new THREE.Vector3(s[0], groundY(s[0] | 0, s[1] | 0), s[1]), d = 760, el = 0.78, az = 0.5 + i * 1.1; controls.target.copy(t); camera.position.set(t.x + d * Math.cos(el) * Math.sin(az), t.y + d * Math.sin(el), t.z + d * Math.cos(el) * Math.cos(az)); controls.update(); }, i);
    await p.waitForTimeout(4000); await p.waitForFunction(() => W.loading === 0, null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(9000); await p.waitForFunction(() => W.loading === 0, null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(3000);
    await p.screenshot({ path: f }); console.log(i + 1, await p.evaluate(() => [A.name, W.detail.size]));
  } catch (e) { console.log(i + 1, 'FAIL', String(e).slice(0, 160)); } }
  console.log('errors', errs.slice(0, 4)); await b.close();
})();
