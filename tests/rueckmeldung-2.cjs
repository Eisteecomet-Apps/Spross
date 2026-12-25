// Google-Suchleiste: Nach dem Schreiben darf nirgends eine Schreibmarke stehen bleiben (Chrome sucht sonst das Wort daneben)
const { chromium, serve, app, base, it, lg, ok, end, iso, now } = require('./lib.cjs');
(async () => {
  const s = await serve(), b = await chromium.launch();
  const f = { status: 'fertig', done_at: iso(now) };
  const p = await app(b, s, base([it('p1', 'projekt', 'Haus', f), it('a1', 'aufgabe', 'Brief', f), it('r1', 'routine', 'Film')], [lg('p1', 'projekt', 'Haus', 1000, { minutes: 1760 })]), { user: 'u1' });
  const none = () => p.evaluate(() => getSelection().type === 'None');
  const tap = async (q) => { const r = await p.locator(q).first().boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await p.w(400); };
  await p.evaluate(() => editItem('r1')); await p.w(400); await tap('#ed-title'); ok(!await none(), 'im Feld gibt es eine Schreibmarke');
  await tap('#sheet h2'); ok(await none(), 'daneben getippt: weg, Fenster bleibt offen'); ok(await p.evaluate(() => sheetOpen && $('ed-title').value === 'Film'), 'Text bleibt stehen');
  await tap('#ed-title'); await p.evaluate(() => $('ed-save').click()); await p.w(700); ok(await none(), 'gespeichert: weg');
  await p.evaluate(() => show('heute')); await tap('#free-in'); await p.keyboard.type('halb fertig'); await tap('#h-date, .top h1'); ok(await none() && await p.inputValue('#free-in') === 'halb fertig', 'freies Feld verlassen: weg, Text bleibt');
  await p.evaluate(() => show('mehr')); await p.w(); await tap('#m-name'); await tap('#m-code-t'); ok(await none(), 'Name-Feld verlassen: weg');
  await p.evaluate(() => { document.activeElement.blur(); show('garten'); }); await p.w();
  ok((await p.innerText('#g-stats')).includes('29 Std\n') && !(await p.innerText('#g-stats')).includes('20 Min'), 'lange Zeit passt in die Kachel', await p.innerText('#g-stats'));
  await p.screenshot({ path: '/tmp/spross_garten.png' });
  await tap('.jar b'); ok(await none() && await p.evaluate(() => sheetOpen) && (await p.innerText('#sheet h2')).includes('Haus'), 'fertiges Projekt öffnet sich beim Antippen');
  await p.screenshot({ path: '/tmp/spross_fertig.png' });
  await p.evaluate(() => { closeSheet(); show('plan'); document.querySelector('#plan-seg [data-k=projekt]').click(); }); await p.w(); await tap('#plan-done .row b'); ok(await p.evaluate(() => sheetOpen), 'auch in der Liste „Fertig“');
  await p.evaluate(() => closeSheet()); await p.w(400); await p.locator('#plan-done .icon-btn').click(); await p.w(400); ok(await p.evaluate(() => !sheetOpen && items.find((i) => i.id === 'p1').status === 'aktiv'), 'der Knopf „wieder öffnen“ macht weiter nur das');
  await b.close(); s.close(); end();
})();
