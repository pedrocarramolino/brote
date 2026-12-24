// «Monta tu plato»: servir tocando y arrastrando, mover, quitar, ajustar, deshacer, vaciar, pasarse y registrar.
// Uso: npm run build && npx vite preview --port 4173 (en otra terminal) && node e2e/plato.cjs [light|dark]
const { chromium, devices } = require('playwright');
const mode = process.argv[2] || 'light';
const DIR = process.env.SHOTS || 'e2e/screens';
require('node:fs').mkdirSync(DIR, { recursive: true });
const S = `${DIR}/plato-${mode}-`;
const B = 'http://localhost:4173';
const res = []; const ok = (c, m, d = '') => { res.push(!!c); console.log(`${c ? '✓' : '✗'} ${m}${d !== '' ? ' — ' + d : ''}`); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid', colorScheme: mode });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(B + '/'); await p.waitForSelector('#splash', { state: 'detached', timeout: 15000 });
  await p.getByText('Probar con datos de demostración').click(); await p.waitForTimeout(800);
  const shot = (n) => p.screenshot({ path: `${S}${n}.png` });
  const wait = (ms) => p.waitForTimeout(ms);
  const kcal = async () => Number(await p.locator('[data-plate-kcal]').getAttribute('data-plate-kcal'));
  const mid = async (sel) => { const r = await p.locator(sel).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; };
  const served = () => p.locator('[data-plate-food][aria-label]').count();
  // arrastre con el dedo (eventos táctiles reales del navegador)
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const drag = async (from, to, hold) => {
    await touch('touchStart', from.x, from.y);
    for (let i = 1; i <= 12; i++) { await touch('touchMove', from.x + ((to.x - from.x) * i) / 12, from.y + ((to.y - from.y) * i) / 12); await wait(16); }
    await wait(120); if (hold) await hold();
    await touch('touchEnd'); await wait(900);
  };

  await p.locator('[data-quick="plate"]').scrollIntoViewIfNeeded(); await shot('0-inicio');
  await p.locator('[data-quick="plate"]').click(); await wait(600);
  await p.locator('[data-plate-slot]').selectOption('comida'); await wait(800);
  await shot('1-vacio');
  ok(await p.locator('[data-plate-log]').isDisabled(), 'Con el plato vacío no se puede registrar');
  const ids = await p.locator('[data-tray-food]').evaluateAll((l) => l.map((e) => e.dataset.trayFood));
  ok(ids.length === 6, 'La bandeja ofrece seis alimentos', ids.join(', '));
  const fit = await p.evaluate(() => { const s = document.querySelector('[data-plate-stage]').parentElement; return [s.scrollHeight, s.clientHeight]; });
  ok(fit[0] <= fit[1] + 1, 'Todo cabe sin hacer scroll', fit.join('/'));

  // arrastrar el primero al plato
  const c = await mid('[data-plate]');
  await drag(await mid(`[data-hollow="${ids[0]}"]`), { x: c.x - c.w * 0.16, y: c.y - c.w * 0.1 }, () => shot('2-en-el-aire'));
  const k1 = await kcal();
  ok(k1 > 0 && (await served()) === 1, 'Al soltarlo en el plato suma sus kcal', k1);
  const pos = await mid(`[data-plate-food="${ids[0]}"]`);
  ok(Math.hypot(pos.x - (c.x - c.w * 0.16), pos.y - (c.y - c.w * 0.1)) < 12, 'Se queda donde se suelta');
  ok((await p.locator(`[data-hollow="${ids[0]}"] svg`).count()) === 0, 'Su hueco queda vacío en la bandeja');

  // soltar fuera: vuelve
  await drag(await mid(`[data-hollow="${ids[2]}"]`), { x: 30, y: c.y - c.w * 0.72 });
  ok((await served()) === 1 && (await kcal()) === k1 && (await p.locator(`[data-hollow="${ids[2]}"] svg`).count()) === 1, 'Soltado fuera del plato, vuelve a la bandeja');

  // tocar los demás
  for (const id of ids.slice(1)) { await p.locator(`[data-tray-food="${id}"]`).tap(); await wait(220); }
  await wait(900); await shot('3-lleno');
  const k6 = await kcal();
  ok((await served()) === 6 && k6 > k1, 'Tocar también sirve', k6);
  const arcs = await p.locator('[data-arc]').count();
  ok(arcs >= 6, 'El borde tiene un tramo por alimento', arcs);
  ok(/quedan|por encima/.test(await p.locator('[data-plate-left]').innerText()), 'Indica lo que queda o lo que se pasa', await p.locator('[data-plate-left]').innerText());

  // ajustar cantidad
  await p.locator(`[data-plate-food="${ids[1]}"]`).evaluate((e) => e.click()); await wait(300);
  const q0 = await p.locator('[data-plate-qty]').innerText();
  for (let i = 0; i < 6; i++) await p.locator('[data-plate-edit] button').nth(1).tap();
  await wait(700); await shot('4-ajuste');
  ok((await p.locator('[data-plate-qty]').innerText()) !== q0 && (await kcal()) > k6, 'Ajustar la cantidad cambia las kcal', `${q0} → ${await p.locator('[data-plate-qty]').innerText()}`);

  // arrastrar fuera = quitar; deshacer = vuelve
  const kq = await kcal();
  await drag(await mid(`[data-plate-food="${ids[0]}"]`), { x: c.x, y: c.y + c.w * 0.8 });
  ok((await served()) === 5 && (await kcal()) < kq, 'Arrastrado a la bandeja se quita');
  await p.locator('[data-plate-undo]').tap(); await wait(900);
  ok((await served()) === 6 && (await kcal()) === kq, 'Deshacer lo devuelve al plato');
  await p.locator('[data-plate-clear]').tap(); await wait(900);
  ok((await served()) === 0 && (await kcal()) === 0 && (await p.locator('[data-hollow] svg').count()) === 6, 'Vaciar devuelve todo a la bandeja');
  await p.locator('[data-plate-undo]').tap(); await wait(900);
  ok((await served()) === 6, 'Y también se puede deshacer');

  // buscar otro
  await p.locator('[data-plate-clear]').tap(); await wait(900);
  await p.locator('[data-plate-search]').tap(); await wait(300);
  await p.locator('[data-ingredient-search]').fill('manzana'); await wait(400);
  await p.locator('[data-food-row]').first().tap(); await wait(900);
  ok((await served()) === 1, '«Buscar otro» sirve cualquier alimento de la base');
  await p.locator(`[data-tray-food="${ids[1]}"]`).tap(); await p.locator(`[data-tray-food="${ids[4]}"]`).tap(); await wait(800);
  await shot('5-buscado');
  const kl = await kcal();

  // registrar
  const n0 = await p.evaluate(() => JSON.parse(localStorage.getItem('brote:data:v1')).log.length);
  await p.locator('[data-plate-log]').tap(); await wait(450); await shot('6-registrado');
  ok(/Registrado/.test(await p.locator('[data-plate-log]').innerText()), 'El botón confirma «Registrado»');
  await wait(850); await shot('7-cambio');
  await wait(1200); await shot('8-siguiente');
  const log = await p.evaluate(() => JSON.parse(localStorage.getItem('brote:data:v1')).log);
  const e = log[log.length - 1];
  ok(log.length === n0 + 1 && e.slot === 'comida' && e.items.length === 3 && Math.abs(e.snapshot.perServing.kcal - kl) < 1, 'Queda registrado una sola vez en la comida, con sus alimentos', Math.round(e.snapshot.perServing.kcal));
  ok((await served()) === 0 && (await kcal()) === 0 && (await p.locator('[data-plate-slot]').inputValue()) !== 'comida', 'Entra un plato vacío para la siguiente comida', await p.locator('[data-plate-slot]').inputValue());
  await p.getByRole('button', { name: 'Cerrar' }).tap(); await wait(600);
  ok((await p.locator('[data-plate-stage]').count()) === 0, 'Se cierra sin preguntar si el plato está vacío');
  ok(!errs.length, 'Sin errores en consola', errs.join(' | '));
  await b.close();
  console.log(`${res.filter(Boolean).length}/${res.length}`);
  process.exit(res.every(Boolean) ? 0 : 1);
})();
