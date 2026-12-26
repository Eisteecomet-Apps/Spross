// Jedes Projekt hat eine eigene Frucht, fertige bleiben golden an der Pflanze
const { chromium, serve, app, base, it, lg, ok, end, iso, now, D } = require('./lib.cjs');
(async () => {
  const s = await serve(), b = await chromium.launch(), at = (d) => ({ created_at: iso(now - d * D) }), fin = (d) => ({ status: 'fertig', done_at: iso(now - d * D) });
  const pts = (n) => lg('r', 'routine', 'x', 3 * D, { points: n });
  const plant = (p) => p.evaluate(() => [...document.querySelectorAll('#plant [data-fruit]')].map((g) => g.dataset.fruit + (g.hasAttribute('data-gold') ? '*' : '')).join());
  let p = await app(b, s, base([it('p1', 'projekt', 'Haus', { ...at(9), ...fin(3) }), it('p2', 'projekt', 'Baum', { ...at(8), ...fin(2) }), it('p3', 'projekt', 'Lauf', { ...at(7), ...fin(1) }), it('p4', 'projekt', 'Buch', at(6))], [pts(641), lg('p4', 'projekt', 'Buch', D, { minutes: 300 })]), { user: 'u1' });
  ok(await plant(p) === 'apfel*,orange*,birne*,kirsche', 'alte Projekte bekommen verschiedene Früchte, fertige sind golden', await plant(p));
  await p.screenshot({ path: '/tmp/spross_pflanze.png' });
  // neu anlegen: Vorschlag ist eine, die es noch nicht gibt
  await p.evaluate(() => openNew('projekt')); await p.w(400); ok(await p.locator('#ed-fruit button').count() === 8 && await p.getAttribute('#ed-fruit .on', 'data-f') === 'zitrone', 'acht Früchte zur Wahl, vorgeschlagen wird eine neue');
  await p.fill('#ed-title', 'Garten'); await p.locator('#ed-fruit [data-f=erdbeere]').scrollIntoViewIfNeeded(); await p.locator('#ed-fruit [data-f=erdbeere]').tap(); await p.screenshot({ path: '/tmp/spross_wahl.png' });
  await p.evaluate(() => $('ed-save').click()); await p.w(600); ok(await p.db("items2.find(i=>i.title==='Garten').fruit") === 'erdbeere' && (await plant(p)).endsWith('erdbeere'), 'gewählte Frucht wird gespeichert und hängt an der Pflanze', await plant(p));
  // ändern
  await p.evaluate(() => editItem('p1')); await p.w(400); ok(await p.getAttribute('#ed-fruit .on', 'data-f') === 'apfel', 'beim Bearbeiten ist die bisherige Frucht gewählt'); await p.evaluate(() => document.querySelector('#ed-fruit [data-f=blaubeere]').click()); await p.evaluate(() => $('ed-save').click()); await p.w(600);
  ok((await plant(p)).startsWith('blaubeere*,orange*,birne*,kirsche'), 'Ändern geht, die anderen bleiben gleich', await plant(p));
  ok(await p.db("'fruit' in items2.find(i=>i.id==='p2')") === false, 'andere Projekte werden nicht angefasst');
  // abschließen
  await p.evaluate(() => harvestProjektId('p4')); await p.w(700); ok(await p.locator('#celebrate .ic[data-e="🍒"]').count()===1 && (await plant(p)).includes('kirsche*'), 'Abschließen: eigene Frucht, danach golden');
  await p.screenshot({ path: '/tmp/spross_geschafft.png' });
  await p.evaluate(() => { closeCelebrate(); show('garten'); }); await p.w(500); ok(await p.evaluate(() => [...document.querySelectorAll('#g-harvest [data-fruit]')].map((g) => g.dataset.fruit).sort().join()) === 'birne,blaubeere,kirsche,orange', 'Garten zeigt die eigenen Früchte'); await p.locator('#g-harvest').scrollIntoViewIfNeeded(); await p.screenshot({ path: '/tmp/spross_garten.png' });
  await p.evaluate(() => { show('plan'); document.querySelector('#plan-seg [data-k=projekt]').click(); }); await p.w(300); await p.screenshot({ path: '/tmp/spross_projekte.png' });
  // Aufgaben und Alltag bekommen kein Fruchtfeld
  await p.evaluate(() => openNew('aufgabe')); await p.w(400); ok(await p.locator('#ed-fruit').count() === 0, 'nur Projekte haben eine Frucht'); await p.fill('#ed-title', 'Brief'); await p.evaluate(() => $('ed-save').click()); await p.w(500); ok(await p.db("!('fruit' in items2.find(i=>i.title==='Brief'))"), 'Aufgaben speichern keine');
  await p.context().close();
  // viele Projekte: laufende immer, fertige nur die neuesten
  for (const n of [120, 300, 641, 890, 910, 1000, 2000, 4000]) {
    p = await app(b, s, base([...Array.from({ length: 30 }, (_, i) => it('f' + i, 'projekt', 'F' + i, { ...at(100 - i), ...fin(60 - i), fruit: i > 26 ? 'zitrone' : 'apfel' })), it('a1', 'projekt', 'A', { ...at(2), fruit: 'birne' })], [pts(n)]), { user: 'u1' });
    const l = (await plant(p)).split(',').filter(Boolean); ok(l.length === 0 || (l.includes('birne') && l.length <= 16 && (l.length < 4 || l.filter((x) => x === 'zitrone*').length === 3)), `bei ${n} Punkten: laufendes Projekt und die neuesten fertigen (${l.length} Früchte)`, l); await p.context().close();
  }
  await b.close(); s.close(); end();
})();
