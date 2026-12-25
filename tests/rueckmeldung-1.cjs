// Rückmeldung vom Handy: Google-Suchleiste durch markierten Text, helle Statusleiste im dunklen Design
const { chromium, serve, app, base, it, ok, end } = require('./lib.cjs');
(async () => {
  const s = await serve(), b = await chromium.launch();
  for (const dark of [false, true]) {
    const p = await app(b, s, base([it('p1', 'projekt', 'Test1')]), { user: 'u1', dark });
    // Der Browser nimmt den ersten passenden Eintrag
    const c = await p.evaluate(() => [...document.querySelectorAll('meta[name=theme-color]')].find((m) => !m.media || matchMedia(m.media).matches).content);
    ok(c === (dark ? '#17201a' : '#f4efe4'), 'Farbe der Statusleiste passt, dunkel=' + dark, c);
    if (dark) { await p.evaluate(() => editItem('p1')); await p.w(500); await p.screenshot({ path: '/tmp/spross_dunkel.png' }); await p.evaluate(() => closeSheet()); await p.w(400); }
    const sel = (q) => p.evaluate((q) => getComputedStyle(document.querySelector(q)).userSelect, q);
    await p.evaluate(() => editItem('p1')); await p.w(400);
    ok(await sel('#ed-title') === 'none', 'Feld ist vor dem Hineintippen nicht markierbar');
    await p.click('#ed-title'); await p.keyboard.type('x'); ok(await sel('#ed-title') === 'text' && (await p.inputValue('#ed-title')).includes('x'), 'beim Schreiben schon, und Schreiben geht');
    await p.evaluate(() => $('ed-title').select()); await p.evaluate(() => closeSheet()); await p.w(400);
    ok(await p.evaluate(() => document.activeElement === document.body && !String(getSelection()) && !$('sheet-body').innerHTML), 'nach dem Schließen ist nichts mehr markiert');
    await p.evaluate(() => { closeSheet(); openItem('p1'); }); await p.w(400); ok(await p.evaluate(() => $('sheet-body').innerText.includes('Test1')), 'gleich wieder geöffnetes Fenster bleibt gefüllt');
    await p.context().close();
  }
  // Punkte für Projektzeit
  const p = await app(b, s, base([it('p1', 'projekt', 'Baum'), it('p2', 'projekt', 'Haus')]), { user: 'u1' });
  const P = await p.evaluate(() => [1, 30, 60, 120, 150, 300, 480, 1000].map(dayPoints));
  ok(P.join() === '2,10,20,40,45,70,100,100', 'Punkte je Tag: 2 Std 40, 5 Std 70, 8 Std 100', P);
  const add = async (id, m) => { await p.evaluate((id) => openMinutes(id), id); await p.w(350); await p.fill('#min-custom', String(m)); await p.evaluate(() => $('min-save').click()); await p.w(400); return p.evaluate(() => logs[0].points); };
  const parts = []; for (const m of [120, 90, 90, 10, 170, 60]) parts.push(await add('p1', m));
  ok(parts.join() === '40,15,15,2,28,0', 'aufgeteilt gibt es zusammen genauso viel wie am Stück', parts);
  ok((await p.innerText('#toast')).includes('keine Punkte mehr'), 'ab 8 Stunden sagt die App, dass nur die Zeit zählt');
  ok(await add('p2', 300) === 70, 'jedes Projekt zählt für sich');
  await p.evaluate(() => deleteLog(logs[0].id)); await p.w(300); ok(await add('p2', 180) === 50, 'vertippt, gelöscht, neu eingetragen: richtige Punkte');
  await p.evaluate(() => logs.unshift({ ...logs[0], id: 'x', user_id: 'u2', minutes: 480, points: 100 })); ok(await p.evaluate(() => minutePoints('p2', 120)) === 20, 'die Zeit der anderen Person nimmt keine Punkte weg');
  await p.w(1200); await p.evaluate(() => { $('celebrate').className = 'hidden'; openMinutes('p2'); }); await p.w(400); await p.screenshot({ path: '/tmp/spross_minuten.png' });
  await b.close(); s.close(); end();
})();
