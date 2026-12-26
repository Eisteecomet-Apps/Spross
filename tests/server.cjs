// Echte App gegen den echten Datenbankaufbau, ohne Supabase-Konto:
// lokales Postgres + PostgREST + Deno, davor ein kleiner Server, der die Adressen von Supabase nachstellt.
// Aufruf: DB_URL=postgres://… (Superuser, Migrationen eingespielt) PGRST=/pfad/postgrest DENO=/pfad/deno node tests/server.cjs
const http = require('http'), crypto = require('crypto'), { spawn, execFileSync } = require('child_process');
const { chromium, serve, ok, end } = require('./lib.cjs');
const { DB_URL, PGRST, DENO } = process.env, SECRET = 'nur-fuer-den-test-'.repeat(3);
const b64 = (x) => Buffer.from(x).toString('base64url');
const jwt = (c) => { const h = b64('{"alg":"HS256","typ":"JWT"}') + '.' + b64(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, ...c })); return h + '.' + crypto.createHmac('sha256', SECRET).update(h).digest('base64url'); };
const sql = (q) => execFileSync('psql', [DB_URL, '-qAtX', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const ANON = jwt({ role: 'anon' }), SERVICE = jwt({ role: 'service_role' }), GW = 54399, P = 54398, F = 54397, BASE = 'http://localhost:' + GW;
const wait = (n) => new Promise((r) => setTimeout(r, n));
const ID = {}; for (const n of ['lena', 'tom', 'eve']) ID[n] = crypto.randomUUID();
const user = (n) => ({ id: ID[n], email: n + '@example.org', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() });
const token = (n) => jwt({ role: 'authenticated', sub: ID[n], aud: 'authenticated' });

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const gw = http.createServer((q, r) => {
  if (q.method === 'OPTIONS') { r.writeHead(204, cors); return r.end(); }
  const chunks = []; q.on('data', (c) => chunks.push(c)); q.on('end', () => {
    const body = Buffer.concat(chunks), J = (o, s = 200) => { r.writeHead(s, { ...cors, 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.url.startsWith('/auth/v1/token')) { const n = JSON.parse(body).email.split('@')[0]; return J({ access_token: token(n), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: user(n) }); }
    if (q.url.startsWith('/auth/v1/user')) { const t = (q.headers.authorization || '').slice(7), n = Object.keys(ID).find((k) => { try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64url')).sub === ID[k]; } catch { return false; } }); return n ? J(user(n)) : J({ msg: 'invalid' }, 401); }
    if (q.url.startsWith('/auth/')) return J({});
    const fn = q.url.startsWith('/functions/v1/spross-push'), headers = { ...q.headers }; delete headers.host; delete headers.origin;
    const u = http.request({ port: fn ? F : P, method: q.method, path: fn ? '/' + q.url.slice(25) : q.url.replace('/rest/v1', ''), headers }, (a) => {
      const h = { ...a.headers }; for (const k in h) if (k.startsWith('access-control')) delete h[k];
      r.writeHead(a.statusCode, { ...h, ...cors }); a.pipe(r);
    }); u.on('error', () => J({ message: 'weg' }, 502)); u.end(body);
  });
});
const rest = async (who, path, method = 'GET', body, prefer = 'return=representation') => {
  const r = await fetch(BASE + '/rest/v1/' + path, { method, headers: { authorization: 'Bearer ' + (who ? token(who) : ANON), 'content-type': 'application/json', prefer }, body: body && JSON.stringify(body) });
  const t = await r.text(); return { s: r.status, d: t ? JSON.parse(t) : null };
};
const push = async (body, h = {}) => { const r = await fetch(BASE + '/functions/v1/spross-push', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(body) }); return { s: r.status, d: await r.json() }; };

(async () => {
  for (const n in ID) sql(`insert into auth.users(id, email) values ('${ID[n]}', '${n}@example.org')`);
  const env = { ...process.env, PGRST_DB_URI: DB_URL.replace(/\/\/[^@]*@/, '//authenticator:x@'), PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: SECRET, PGRST_SERVER_PORT: P, PGRST_DB_MAX_ROWS: 1000, PGRST_LOG_LEVEL: 'crit' };
  const procs = [spawn(PGRST, [], { env, stdio: 'inherit' }), spawn(DENO, ['run', '-A', '--quiet', __dirname + '/../supabase/functions/spross-push/index.ts'], { env: { ...process.env, DENO_SERVE_ADDRESS: 'tcp:127.0.0.1:' + F, SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: SERVICE, SUPABASE_SECRET_KEYS: '' }, stdio: 'inherit' })];
  await new Promise((r) => gw.listen(GW, r));
  const srv = await serve(`self.SPROSS_CONFIG={url:'${BASE}',key:'${ANON}'}`), b = await chromium.launch();
  try {
    for (let i = 0; i < 60; i++) { const a = await fetch(BASE + '/rest/v1/').then((r) => r.status).catch(() => 0), f = await fetch(BASE + '/functions/v1/spross-push?action=key').then((r) => r.status).catch(() => 0); if (a && a !== 502 && f && f !== 502) break; await wait(1000); }

    // ----- App -----
    const open = async (n) => {
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin', hasTouch: true, isMobile: true, serviceWorkers: 'block' }), p = await c.newPage();
      p.setDefaultTimeout(5000); p.on('pageerror', (e) => ok(false, 'Seitenfehler', e.message)); p.on('dialog', (d) => d.accept());
      await p.goto(srv.url + 'manifest.json'); await p.evaluate((u) => localStorage.setItem('spross_intro', u), ID[n]); await p.goto(srv.url);
      await p.fill('#li-email', n + '@example.org'); await p.fill('#li-pw', 'geheim1'); await p.click('#li-btn'); await p.waitForFunction(() => HOUSE?.invite_code); return p;
    };
    const L = await open('lena'), T = await open('tom');
    const code = await L.evaluate(() => HOUSE.invite_code);
    ok(/^[A-HJ-NP-Z2-9]{10}$/.test(code), 'Einladungscode hat 10 eindeutige Zeichen', code);
    await L.fill('#free-in', 'Keller aufgeräumt'); await L.press('#free-in', 'Enter'); await L.waitForTimeout(800);
    ok(sql(`select count(*) from spross_logs where title='Keller aufgeräumt' and user_id='${ID.lena}'`) === '1', 'freier Eintrag aus der App liegt in der Datenbank');
    await T.fill('#free-in', 'Toms Eintrag'); await T.press('#free-in', 'Enter'); await T.waitForTimeout(800);
    await T.click('nav [data-v=mehr]'); await T.click('summary:has-text("selbst einen Code")'); await T.fill('#m-join-code', code.toLowerCase()); await T.click('#m-join'); await T.waitForTimeout(1500);
    ok(await T.evaluate(() => logs.map((l) => l.title).sort().join()) === 'Keller aufgeräumt,Toms Eintrag', 'nach dem Beitritt sieht Tom beide Einträge', await T.evaluate(() => logs.map((l) => l.title)));
    ok(sql('select count(*) from spross_households') === '1', 'der leere Haushalt ist aufgelöst');
    await T.fill('#m-name', 'Tom'); await T.click('#m-name-save'); await T.waitForTimeout(600);
    ok(sql(`select display_name from spross_members where user_id='${ID.tom}'`) === 'Tom', 'Name ändern geht');
    await T.fill('#m-join-code', 'FALSCH2345'); await T.click('#m-join'); await T.waitForTimeout(600);
    ok(await T.evaluate(() => !!HH) && (await T.locator('#toast').innerText()).includes('Code nicht gefunden'), 'falscher Code wird abgelehnt');
    await T.setViewportSize({ width: 320, height: 700 }); ok(await T.evaluate(() => $('m-code').scrollWidth <= $('m-code').clientWidth && document.documentElement.scrollWidth <= 320), 'Code passt auch auf ein schmales Handy'); await T.locator('#m-code').scrollIntoViewIfNeeded(); await T.screenshot({ path: '/tmp/spross_code.png' });
    const hh = sql('select id from spross_households');
    // Altes kommt zusammengezählt, mehr als 1000 Zeilen kommen vollständig
    sql(`insert into spross_logs(household_id,user_id,title,points,logged_at) select '${hh}','${ID.lena}','alt',2,now()-interval '200 days' from generate_series(1,50); insert into spross_logs(household_id,user_id,title,points,logged_at) select '${hh}','${ID.lena}','neu',1,now()-interval '3 days' from generate_series(1,1500)`);
    await L.evaluate(() => connect(true));
    ok(await L.evaluate(() => logs.length) === 1502 && await L.evaluate(() => HIST.points) === 100, 'über 1000 Einträge und der alte Verlauf werden geladen', await L.evaluate(() => [logs.length, HIST]));

    // ----- Zugriffsschutz -----
    const item = (o) => ({ household_id: hh, user_id: ID.lena, kind: 'routine', title: 'x', ...o });
    const pr = (await rest('lena', 'spross_items', 'POST', item({ title: 'Geschenk', private: true, assigned_to: ID.tom }))).d[0], pub = (await rest('lena', 'spross_items', 'POST', item({ title: 'Müll', assigned_to: ID.tom }))).d[0];
    ok(pr.assigned_to === null && pub.assigned_to === ID.tom, 'Privates lässt sich nicht zuweisen, Gemeinsames schon');
    await rest('lena', 'spross_logs', 'POST', { household_id: hh, title: 'geheim', points: 7, private: true });
    ok(!(await rest('tom', 'spross_items?select=title')).d.some((x) => x.title === 'Geschenk') && !(await rest('tom', 'spross_logs?title=eq.geheim')).d.length, 'Tom sieht Lenas private Einträge nicht');
    ok((await rest('tom', 'rpc/spross_hidden_points', 'POST', {})).d === 7, 'ihre Punkte zählen trotzdem');
    ok((await rest('tom', 'spross_items?id=eq.' + pub.id, 'PATCH', { private: true })).s >= 400, 'Tom kann Lenas Eintrag nicht privat schalten');
    const two = await Promise.all([1, 2, 3, 4].map(() => rest('eve', 'rpc/spross_ensure_household', 'POST', {}))); ok(new Set(two.map((x) => x.d)).size === 1 && sql(`select count(*) from spross_members where user_id='${ID.eve}'`) === '1', 'gleichzeitiger erster Start legt nur einen Haushalt an');
    for (const t of ['spross_items', 'spross_logs', 'spross_members', 'spross_households']) ok(!(await rest('eve', t)).d.some((x) => (x.household_id || x.id) === hh), 'Fremde sehen nichts: ' + t);
    ok((await rest('eve', 'spross_members?user_id=eq.' + ID.eve, 'PATCH', { household_id: hh })).s === 403, 'niemand trägt sich selbst in einen fremden Haushalt ein');
    ok((await rest('eve', 'spross_items', 'POST', item({ user_id: ID.eve }))).s === 403, 'Fremde legen dort nichts an');
    ok((await rest('eve', 'spross_items?id=eq.' + pub.id, 'PATCH', { title: 'gehackt' })).d.length === 0 && (await rest('eve', 'spross_items?id=eq.' + pub.id, 'DELETE')).d.length === 0, 'Fremde ändern und löschen dort nichts');
    ok((await rest('eve', 'spross_households?id=not.is.null', 'PATCH', { invite_code: 'A' })).s === 403, 'Einladungscode lässt sich nicht überschreiben');
    for (const t of ['spross_push_config', 'spross_push_events']) ok((await rest('eve', t)).s === 403, 'nur der Server liest ' + t);
    for (const f of ['spross_due_items', 'spross_push_tick', 'spross_mark_reminded']) ok([401, 403, 404].includes((await rest('eve', 'rpc/' + f, 'POST', f === 'spross_mark_reminded' ? { p_id: pub.id } : {})).s), 'nur der Server ruft ' + f);
    for (const t of ['spross_items', 'spross_logs', 'spross_members', 'spross_households', 'spross_push_subs', 'rpc/spross_history?p_before=2030-01-01', 'rpc/spross_hidden_points', 'rpc/spross_my_households']) ok((await rest(null, t)).s === 401, 'ohne Anmeldung gesperrt: ' + t);

    // ----- Erinnerungen -----
    ok((await push({ action: 'tick' })).s === 403 && (await push({ action: 'tick' }, { 'x-tick-secret': 'falsch' })).s === 403, 'Zeitplan ohne Geheimnis wird abgewiesen');
    ok(sql('select function_url from spross_push_config') === BASE + '/functions/v1/spross-push', 'Funktion trägt ihre Adresse selbst ein');
    const sec = { 'x-tick-secret': sql('select tick_secret from spross_push_config') };
    const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
    const subOf = (e) => ({ endpoint: e, sub: { endpoint: e, keys: { p256dh: ecdh.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') } } });
    ok((await rest('tom', 'spross_push_subs', 'POST', subOf('https://fcm.googleapis.com/fcm/send/erfunden'))).s === 201, 'Gerät anmelden geht');
    await rest('eve', 'spross_push_subs', 'POST', subOf(BASE + '/auth/v1/ziel'));
    ok((await push({ action: 'test' }, { authorization: 'Bearer ' + token('eve') })).d.sent === 0 && sql("select count(*) from spross_push_events where kind='fremde-adresse'") === '1', 'an fremde Adressen wird nichts gesendet');
    const past = (id) => sql(`update spross_items set next_remind_at=now()-interval '1 minute' where id='${id}'`), next = (id) => sql(`select next_remind_at > now() from spross_items where id='${id}'`);
    const mk = async (o) => (await rest('lena', 'spross_items', 'POST', item(o))).d[0].id, today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    const daily = await mk({ title: 'täglich', remind_type: 'daily', remind_time: '08:00', assigned_to: ID.tom }), done = await mk({ title: 'erledigt', remind_type: 'daily', remind_time: '08:00' }), once = await mk({ title: 'einmal', kind: 'aufgabe', remind_type: 'once', remind_date: '2026-01-05', remind_time: '08:00' });
    ok(next(daily) === 't', 'nächster Termin wird beim Anlegen berechnet');
    await rest('lena', 'spross_logs', 'POST', { household_id: hh, item_id: done, kind: 'routine', title: 'erledigt' }); [daily, done, once].forEach(past);
    // Kurz nach Mitternacht läge der Termin von eben noch am Vortag; „erledigt am fälligen Tag“ gilt dann genauso.
    const users = sql('begin; select title, array_length(users,1), overdue from spross_due_items() order by title; rollback').split('\n').join(';');
    ok(users === 'einmal|2|t;täglich|1|f', 'fällig: Zugewiesenes nur an Tom, Überfälliges an beide, Erledigtes nicht', users);
    sql('select spross_push_tick()'); ok(sql('select count(*) from net.calls') === '1' && sql("select headers->>'x-tick-secret' from net.calls") === sec['x-tick-secret'], 'Zeitplan der Datenbank ruft die Funktion mit Geheimnis auf');
    const t = await push({ action: 'tick' }, sec); ok(t.s === 200 && t.d.due === 2, 'Durchlauf bearbeitet beide', t);
    ok([daily, done, once].every((i) => next(i) === 't'), 'danach steht überall der nächste Termin');
    ok(sql(`select count(*) from spross_push_events where user_id='${ID.tom}' and kind in ('fehler','abo-tot')`) !== '0', 'Sendeversuch an Toms erfundenes Gerät ist protokolliert: ' + sql(`select detail from spross_push_events where user_id='${ID.tom}' limit 1`).slice(0, 60));
    ok((await push({ action: 'tick' }, sec)).d.due === 0, 'zweiter Durchlauf hat nichts mehr zu tun');
    ok((await push({ action: 'note', kind: 'x' })).s === 401 && (await push({ action: 'note', kind: 'probe' }, { authorization: 'Bearer ' + token('lena') })).d.ok, 'Protokoll nur mit Anmeldung');
    ok((await push({ action: 'resub', old: 'gibtsnicht', sub: subOf('https://fcm.googleapis.com/x').sub })).d.ok === false, 'unbekanntes Abo lässt sich nicht übernehmen');

    // ----- Wald -----
    ok((await rest('eve', 'spross_trees')).s === 403 && (await rest(null, 'rpc/spross_forest?p_before=2030-01-01')).s === 401, 'Bäume gibt es nur über die Funktionen');
    ok((await rest('eve', 'rpc/spross_plant', 'POST', {})).d.message?.includes('noch nicht ausgewachsen'), 'zu früh pflanzen lehnt der Server ab');
    const sum = (w) => +sql(`select coalesce(sum(points),0) from spross_logs where household_id='${hh}' and ${w}`);
    sql(`insert into spross_logs(household_id,user_id,title,points,private,logged_at) values ('${hh}','${ID.lena}','viel',2500,false,now()-interval '150 days'),('${hh}','${ID.lena}','heimlich',500,true,now()-interval '1 day')`);
    const haus = (await rest('lena', 'spross_items', 'POST', item({ title: 'Haus', kind: 'projekt', status: 'fertig', done_at: new Date().toISOString() }))).d[0].id, buch = (await rest('lena', 'spross_items', 'POST', item({ title: 'Buch', kind: 'projekt' }))).d[0].id;
    const before = sum('true'); await L.evaluate(() => connect(true)); await T.evaluate(() => connect(true));
    ok(await L.evaluate(() => treePoints()) === before && await T.evaluate(() => treePoints()) === before, 'vorher zählen beide dieselben Punkte', [before, await T.evaluate(() => treePoints())]);
    const both = await Promise.all(['lena', 'tom'].map((n) => rest(n, 'rpc/spross_plant', 'POST', {}))); ok(both.filter((x) => x.s === 200).length === 1 && sql('select count(*) from spross_trees') === '1', 'pflanzen zwei gleichzeitig, gibt es nur einen neuen Baum', both);
    await L.evaluate(() => connect(true)); await T.evaluate(() => connect(true));
    for (const [n, p] of [['Lena', L], ['Tom', T]]) ok(await p.evaluate(() => treePoints()) === 0 && await p.evaluate(() => totalPoints()) === before && await p.evaluate(() => FOREST.trees[0].points) === before, n + ': neuer Spross bei 0, Gesamtpunkte bleiben', [await p.evaluate(() => [treePoints(), totalPoints(), FOREST]), before]);
    ok(sql(`select tree_id is not null from spross_items where id='${haus}'`) === 't' && sql(`select tree_id is null from spross_items where id='${buch}'`) === 't', 'fertige Projekte hängen am alten Baum, laufende ziehen mit um');
    await rest('tom', 'spross_logs', 'POST', { household_id: hh, title: 'danach', points: 5 }); await L.evaluate(() => connect(true)); ok(await L.evaluate(() => treePoints()) === 5, 'Neues zählt für den neuen Spross');
    await rest('lena', 'spross_items?id=eq.' + haus, 'PATCH', { status: 'aktiv', done_at: null }); ok(sql(`select tree_id is null from spross_items where id='${haus}'`) === 't', 'wieder geöffnetes Projekt wächst am neuen Spross');
    await rest('tom', 'rpc/spross_unplant', 'POST', {}); await L.evaluate(() => connect(true)); ok(await L.evaluate(() => treePoints() === totalPoints() && !FOREST.trees.length) && await L.evaluate(() => treePoints()) === before + 5, 'zurückgeholt: alles zählt wieder zusammen');
    await rest('lena', 'rpc/spross_plant', 'POST', {}); sql("update spross_trees set finished_at=now()-interval '8 days'"); ok((await rest('lena', 'rpc/spross_unplant', 'POST', {})).s === 400, 'nach einer Woche geht das nicht mehr');
    // Eve bringt ihren eigenen Wald in einen anderen Haushalt mit
    const eh = sql(`select household_id from spross_members where user_id='${ID.eve}'`);
    sql(`insert into spross_logs(household_id,user_id,title,points) values ('${eh}','${ID.eve}','Eves Baum',4000)`); await rest('eve', 'rpc/spross_plant', 'POST', {});
    const code2 = sql(`select invite_code from spross_households where id='${hh}'`), own = await L.evaluate(async () => { await connect(true); return treePoints(); });
    await rest('eve', 'rpc/spross_join_household', 'POST', { p_code: code2 }); await L.evaluate(() => connect(true));
    ok(await L.evaluate(() => FOREST.trees.length) === 2 && await L.evaluate(() => treePoints()) === own, 'zieht jemand mit eigenem Wald ein, kommt der Wald dazu und die gemeinsame Pflanze bleibt, wie sie ist', [own, await L.evaluate(() => [treePoints(), FOREST.trees.length])]);
    sql(`delete from spross_members where user_id='${ID.eve}'`); await rest('eve', 'rpc/spross_ensure_household', 'POST', {});

    // ----- Haushalt verlassen, Konto löschen -----
    await rest('tom', 'spross_items', 'POST', { household_id: hh, kind: 'routine', title: 'Toms privat', private: true });
    const eveCode = sql(`select invite_code from spross_households h join spross_members m on m.household_id=h.id where m.user_id='${ID.eve}'`);
    await rest('tom', 'rpc/spross_join_household', 'POST', { p_code: eveCode.slice(0, 5) + '-' + eveCode.slice(5) });
    const tomSees = (await rest('tom', 'spross_items?select=title')).d.map((x) => x.title).join();
    ok(tomSees === 'Toms privat', 'beim Wechsel zieht Privates mit, Gemeinsames bleibt', tomSees);
    ok(sql(`select display_name from spross_members where user_id='${ID.tom}'`) === 'Tom' && sql(`select count(*) from spross_items where household_id='${hh}' and assigned_to is not null`) === '0', 'Name bleibt, alte Zuweisungen sind aufgehoben');
    sql(`delete from auth.users where id='${ID.lena}'`); ok(sql(`select count(*) from spross_members where user_id='${ID.lena}'`) === '0', 'ein Konto lässt sich löschen, ohne dass Verweise es verhindern');
  } catch (e) { ok(false, 'Abbruch', e.stack); }
  finally { await b.close(); srv.close(); gw.closeAllConnections(); gw.close(); procs.forEach((p) => p.kill()); }
  end();
})();
