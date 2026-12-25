// Höchstens 24 Stunden Projektzeit je Person und Tag; verständlich, wann ein Projekt „reif“ ist
const { chromium, serve, app, base, it, lg, ok, end, D } = require('./lib.cjs');
(async () => {
  const s = await serve(), b = await chromium.launch();
  const p = await app(b, s, base([it('p1', 'projekt', 'Baum'), it('p2', 'projekt', 'Haus', { target_minutes: 1200 }), it('p3', 'projekt', 'Fertig', { status: 'fertig', done_at: new Date().toISOString() })],
    [lg('p1', 'projekt', 'Baum', 2 * D, { minutes: 600 }), lg('p1', 'projekt', 'Baum', 0, { minutes: 900, user_id: 'u2' })]), { user: 'u1' });
  const add = async (id, m) => { await p.evaluate((id) => { closeSheet(); $('celebrate').className = 'hidden'; $('toast').innerHTML = ''; openMinutes(id); }, id); await p.w(400); await p.fill('#min-custom', String(m)); const n = await p.evaluate(() => logs.length); await p.evaluate(() => $('min-save').click()); await p.w(400); return { neu: await p.evaluate(() => logs.length) - n, t: await p.innerText('#toast') }; };
  ok((await add('p1', 1200)).neu === 1, '20 Stunden gehen; andere Tage und andere Personen zählen nicht mit');
  let r = await add('p2', 300); ok(r.neu === 0 && r.t.includes('noch 4 Std') && await p.evaluate(() => sheetOpen), 'über 24 Stunden, auch in einem anderen Projekt: Hinweis, Fenster bleibt offen', r);
  ok((await add('p2', 240)).neu === 1, 'genau 24 Stunden gehen'); r = await add('p1', 1); ok(r.neu === 0 && r.t.includes('schon eingetragen'), 'danach nichts mehr', r);
  await p.evaluate(() => { const l = logs.find((l) => l.item_id === 'p2'); deleteLog(l.id, true); }); ok((await add('p2', 60)).neu === 1, 'nach dem Löschen geht wieder etwas');
  await p.w(1500); await p.evaluate(() => { closeSheet(); $('celebrate').className = 'hidden'; $('toast').innerHTML = ''; openItem('p1'); }); await p.w(400);
  ok((await p.innerText('#sheet')).includes('Ab 10 Std fragt dich Spross'), 'Details sagen, wann gefragt wird'); await p.screenshot({ path: '/tmp/spross_reif.png' });
  await p.locator('#sheet a').tap(); await p.w(400); ok(await p.locator('#ed-target').isVisible(), '„Zeitziel ändern“ führt zum Feld'); await p.locator('#ed-target').scrollIntoViewIfNeeded(); await p.screenshot({ path: '/tmp/spross_ziel.png' });
  await p.evaluate(() => openItem('p2')); ok((await p.innerText('#sheet')).includes('Ab 20 Std'), 'eigenes Ziel wird genannt');
  await p.evaluate(() => openItem('p3')); ok(!(await p.innerText('#sheet')).includes('Dran gearbeitet'), 'fertige Projekte nehmen keine Zeit mehr an');
  await b.close(); s.close(); end();
})();
