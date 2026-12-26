// Neuer Spross ab dem Prachtbaum, fertige Bäume stehen als Wald im Garten
const { chromium, serve, app, base, it, lg, ok, end, iso, now, D } = require('./lib.cjs');
(async () => {
  const s = await serve(), b = await chromium.launch(), at = (d) => ({ created_at: iso(now - d * D) }), fin = (d) => ({ status: 'fertig', done_at: iso(now - d * D) });
  const data = (n) => base([it('p1', 'projekt', 'Haus gebaut', { ...at(90), ...fin(30) }), it('p2', 'projekt', 'Spanisch', { ...at(80), ...fin(10) }), it('p3', 'projekt', 'Garten', at(20)), it('r', 'routine', 'Kochen')],
    [lg('r', 'routine', 'Kochen', 200 * D, { points: 2000 }), lg('p1', 'projekt', 'Haus gebaut', 40 * D, { points: n - 2000, minutes: 600 })], { spross_members: [{ household_id: 'h1', user_id: 'u1', display_name: 'Lena' }, { household_id: 'h1', user_id: 'u2', display_name: 'Tom' }] });
  const vis = (p, q) => p.locator(q).isVisible(), pts = (p) => p.innerText('#p-pts');
  const fruits = (p, q) => p.evaluate((q) => [...document.querySelectorAll(q + ' [data-fruit]')].length, q);
  let p = await app(b, s, data(3590), { user: 'u1' });
  ok(!await vis(p, '#p-plant'), 'vor dem Prachtbaum gibt es den Knopf nicht'); await p.evaluate(() => show('garten')); ok(!await vis(p, '#g-forest-wrap'), 'und keinen leeren Wald');
  await p.evaluate(() => { show('heute'); addLog({ title: 'letzter Schritt', points: 10 }); }); await p.w(1400); ok((await p.innerText('#celebrate')).includes('Prachtbaum') && (await p.innerText('#celebrate')).includes('neuen Spross'), 'beim Erreichen weist Spross darauf hin'); await p.evaluate(() => closeCelebrate()); await p.w(300);
  ok(await vis(p, '#p-plant') && await fruits(p, '#plant') === 3, 'jetzt ist der Knopf da'); await p.screenshot({ path: '/tmp/w1.png' });
  await p.locator('#p-plant').tap(); await p.w(400); ok((await p.innerText('#sheet')).includes('Gesamtpunkte bleiben') && (await p.innerText('#sheet')).includes('für alle in eurem Haushalt'), 'Nachfrage erklärt, was passiert'); await p.screenshot({ path: '/tmp/w2.png' });
  await p.getByText('Baum noch behalten').tap(); await p.w(400); ok((await pts(p)) === '3600 Punkte', 'behalten ändert nichts');
  // offline
  await p.evaluate(() => { __demo.off = true; }); await p.locator('#p-plant').tap(); await p.w(400); await p.locator('#pl-go').tap(); await p.w(600); ok((await p.innerText('#toast')).includes('Internet') && await p.evaluate(() => sheetOpen && !FOREST.trees.length), 'ohne Internet: Hinweis, nichts passiert'); await p.evaluate(() => { __demo.off = false; $('toast').innerHTML = ''; });
  await p.locator('#pl-go').tap(); await p.w(900); ok(await pts(p) === '0 Punkte' && await p.innerText('#p-stage') === 'Samen' && !await vis(p, '#p-plant'), 'neuer Spross beginnt bei 0'); await p.screenshot({ path: '/tmp/w3.png' }); await p.evaluate(() => closeCelebrate()); await p.w(300);
  await p.evaluate(() => addLog({ title: 'neu', points: 30 })); await p.w(1400); ok(await pts(p) === '30 Punkte' && (await p.innerText('#celebrate')).includes('Keimling'), 'und wächst wieder'); await p.evaluate(() => closeCelebrate());
  await p.evaluate(() => show('garten')); await p.w(300); ok((await p.innerText('#g-forest-t')).toUpperCase() === 'EUER WALD' && await p.locator('#g-forest button').count() === 1 && (await p.innerText('#g-stats')).includes('3630'), 'Wald im Garten, Gesamtpunkte bleiben'); ok(await fruits(p, '#g-forest') === 2, 'am Baum hängen die fertigen Früchte'); await p.locator('#g-forest').scrollIntoViewIfNeeded(); await p.screenshot({ path: '/tmp/w4.png' });
  await p.locator('#g-forest button').tap(); await p.w(400); const t = await p.innerText('#sheet'); ok(t.includes('Haus gebaut') && t.includes('Spanisch') && !t.includes('Garten') && t.includes('3600 Punkte') && t.includes(new Date(now - 200 * D).toLocaleDateString('de-DE')), 'Details: Projekte, Punkte, von wann bis wann', t); await p.screenshot({ path: '/tmp/w5.png' });
  // neu geladen und als andere Person
  await p.reload(); await p.w(700); ok(await pts(p) === '30 Punkte', 'nach dem Neuladen gleich');
  // alten Eintrag löschen darf den neuen Spross nicht schrumpfen
  await p.evaluate(() => deleteLog(logs.find((l) => l.title === 'letzter Schritt').id)); await p.w(400); ok(await pts(p) === '30 Punkte', 'Löschen am alten Baum lässt den neuen in Ruhe'); await p.locator('#toast button').last().tap(); await p.w(400); ok(await pts(p) === '30 Punkte' && await p.db("logs2.find(l=>l.title==='letzter Schritt').tree_id") != null, 'Rückgängig auch');
  await p.evaluate(() => harvestProjektId('p3')); await p.w(500); await p.evaluate(() => closeCelebrate()); ok(await p.evaluate(() => treeProjects(FOREST.trees[0]).length) === 2, 'neu Fertiges hängt am neuen Spross');
  await p.evaluate(() => reopenId('p1')); await p.w(500); ok(await p.evaluate(() => treeProjects(FOREST.trees[0]).length) === 1, 'wieder Geöffnetes verlässt den alten Baum');
  // zurückholen
  await p.evaluate(() => { show('garten'); openTree(FOREST.trees[0].id); }); await p.w(400); await p.locator('#tr-back').tap(); await p.w(900); ok(await p.evaluate(() => !FOREST.trees.length && treePoints() === totalPoints()), 'zurückgeholt, alles zählt wieder zusammen');
  await p.context().close();
  // jemand anderes war schneller; voller Wald auf schmalem dunklem Handy
  p = await app(b, s, data(3700), { user: 'u1' }); await p.evaluate(() => { const d = __demo.DB; openPlant(); d.spross_trees = [{ id: 't', household_id: 'h1', started_at: d.spross_logs[0].logged_at, finished_at: new Date().toISOString(), points: 3700 }]; d.spross_logs.forEach((l) => { l.tree_id = 't'; }); }); await p.w(300); await p.locator('#pl-go').tap(); await p.w(900); ok((await p.innerText('#toast')).includes('schon jemand gepflanzt') && await pts(p) === '0 Punkte', 'war jemand schneller, sagt Spross das und zeigt den neuen Stand'); await p.context().close();
  const K = ['apfel', 'orange', 'birne', 'kirsche', 'zitrone', 'blaubeere', 'pfirsich', 'erdbeere'], T = [1, 2, 3, 4, 5].map((i) => ({ id: 't' + i, household_id: 'h1', started_at: iso(now - (700 - i * 100) * D), finished_at: iso(now - (600 - i * 100) * D), points: 3650 }));
  p = await app(b, s, base(T.flatMap((t, j) => Array.from({ length: 4 * (j + 1) }, (_, i) => it(t.id + i, 'projekt', 'P' + i, { ...at(500 - i), ...fin(400 - i), tree_id: t.id, fruit: K[(i + j) % 8] }))), [], { spross_trees: T }), { user: 'u1', w: 320, dark: true });
  await p.evaluate(() => show('garten')); await p.w(300); ok(await p.evaluate(() => document.documentElement.scrollWidth <= 320) && await p.locator('#g-forest button').count() === 5, 'fünf Bäume passen auf 320 Pixel'); await p.locator('#g-forest').scrollIntoViewIfNeeded(); await p.screenshot({ path: '/tmp/w6.png' });
  await p.evaluate(() => openTree('t1')); await p.w(300); ok(await p.locator('#tr-back').count() === 0, 'ältere Bäume lassen sich nicht zurückholen');
  await b.close(); s.close(); end();
})();
