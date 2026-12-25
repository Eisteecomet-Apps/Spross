import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.58.0';

// Spross Push-Server
// GET  ?action=key        -> öffentlicher VAPID-Schlüssel
// POST {action:'tick'}    -> fällige Erinnerungen verschicken (Zeitplan der Datenbank, mit x-tick-secret)
// POST {action:'test'}    -> Testnachricht an die angemeldete Person
// POST {action:'resub'}   -> Service Worker meldet ein erneuertes Abo (alter Endpoint als Nachweis)
// POST {action:'note'}    -> App meldet ein Ereignis fürs Protokoll (angemeldet)

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

const URL_ = Deno.env.get('SUPABASE_URL')!;
const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(URL_, secret, { auth: { persistSession: false } });

async function note(user_id: string | null, kind: string, detail = '') {
  const { error } = await admin.from('spross_push_events').insert({ user_id, kind, detail: detail.slice(0, 500) });
  if (error) console.error(error);
}

type Config = { public_key: string; private_key: string; tick_secret: string };
let config: Config | null = null;
/* Beim allerersten Aufruf entstehen Schlüssel und Geheimnis und werden in der Datenbank abgelegt */
async function getConfig(): Promise<Config> {
  if (config) return config;
  const read = () => admin.from('spross_push_config').select('public_key, private_key, tick_secret').eq('id', 1).maybeSingle();
  let { data, error } = await read();
  if (error) throw error;
  if (!data) {
    const k = webpush.generateVAPIDKeys();
    const ins = await admin.from('spross_push_config').insert({
      id: 1, public_key: k.publicKey, private_key: k.privateKey,
      tick_secret: crypto.randomUUID() + crypto.randomUUID(), function_url: URL_ + '/functions/v1/spross-push',
    });
    if (ins.error && ins.error.code !== '23505') throw ins.error; // 23505: ein anderer Aufruf war schneller
    ({ data, error } = await read());
    if (error || !data) throw error || new Error('Push-Schlüssel fehlen');
  }
  webpush.setVapidDetails('https://github.com/Eisteecomet-Apps/spross', data.public_key, data.private_key);
  return config = data;
}

/* Die Adresse kommt vom Gerät. Nur an echte Push-Dienste senden, sonst ließe sich der Server beliebig losschicken. */
const PUSH_HOSTS = ['fcm.googleapis.com', '.push.services.mozilla.com', '.notify.windows.com', '.push.apple.com'];
function allowed(endpoint: unknown) {
  try {
    const u = new URL(String(endpoint));
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some((h) => h.startsWith('.') ? u.hostname.endsWith(h) : u.hostname === h);
  } catch { return false; }
}

async function sendTo(userIds: string[], payload: Record<string, unknown>) {
  await getConfig();
  const { data: subs, error } = await admin.from('spross_push_subs').select('id, user_id, sub, fail_count').in('user_id', userIds);
  if (error) throw error;
  let sent = 0;
  await Promise.all((subs || []).map(async (s) => {
    if (!allowed(s.sub?.endpoint)) { await admin.from('spross_push_subs').delete().eq('id', s.id); return note(s.user_id, 'fremde-adresse'); }
    try {
      await webpush.sendNotification(s.sub, JSON.stringify(payload), { TTL: 60 * 60 * 6, urgency: 'high', timeout: 10000 });
      sent++;
      await admin.from('spross_push_subs').update({ last_ok_at: new Date().toISOString(), fail_count: 0 }).eq('id', s.id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      const text = String((e as { body?: string }).body || (e as Error).message || '').slice(0, 200);
      if (code === 404 || code === 410) {
        await admin.from('spross_push_subs').delete().eq('id', s.id);
        await note(s.user_id, 'abo-tot', `HTTP ${code} ${text}`);
      } else {
        await admin.from('spross_push_subs').update({ fail_count: (s.fail_count || 0) + 1 }).eq('id', s.id);
        await note(s.user_id, 'fehler', `HTTP ${code} ${text}`);
      }
    }
  }));
  return sent;
}

const KIND_TITLE: Record<string, string> = { routine: 'Kurz erinnert', aufgabe: 'Nicht vergessen', projekt: 'Dranbleiben' };
type Due = { id: string; title: string; emoji: string | null; kind: string; overdue: boolean; users: string[] };

async function tick() {
  const until = Date.now() + 50000;
  let due = 0, sent = 0;
  while (Date.now() < until) {
    const { data, error } = await admin.rpc('spross_due_items', { p_limit: 20 });
    if (error) throw error;
    const list = (data || []) as Due[];
    await Promise.all(list.map(async (it) => {
      // erst den nächsten Termin setzen: lieber einmal keine Erinnerung als eine Endlosschleife
      const { error } = await admin.rpc('spross_mark_reminded', { p_id: it.id });
      if (error) throw error;
      sent += await sendTo(it.users, {
        title: `${it.emoji ? it.emoji + ' ' : ''}${it.overdue ? 'Überfällig' : (KIND_TITLE[it.kind] || 'Erinnerung')}`,
        body: it.title, tag: 'spross-' + it.id, itemId: it.id, kind: it.kind,
      });
    }));
    due += list.length;
    if (list.length < 20) break;
  }
  return { due, sent };
}

async function userFrom(req: Request) {
  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data?.user || null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method === 'GET' && new URL(req.url).searchParams.get('action') === 'key') return json({ publicKey: (await getConfig()).public_key });
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    if (body.action === 'tick') {
      if (req.headers.get('x-tick-secret') !== (await getConfig()).tick_secret) return json({ error: 'nicht erlaubt' }, 403);
      return json(await tick());
    }
    if (body.action === 'resub') {
      const sub = body.sub;
      if (typeof body.old !== 'string' || !allowed(sub?.endpoint)) return json({ ok: false });
      const { data: row } = await admin.from('spross_push_subs').select('id, user_id').eq('endpoint', body.old).maybeSingle();
      if (!row) return json({ ok: false });
      const { error } = await admin.from('spross_push_subs').update({ endpoint: sub.endpoint, sub, last_seen_at: new Date().toISOString(), fail_count: 0 }).eq('id', row.id);
      if (error) throw error;
      await note(row.user_id, 'abo-erneuert-sw');
      return json({ ok: true });
    }
    if (body.action === 'test' || body.action === 'note') {
      const u = await userFrom(req);
      if (!u) return json({ error: 'nicht angemeldet' }, 401);
      if (body.action === 'test') return json({ sent: await sendTo([u.id], { title: '🌱 Spross', body: 'Push funktioniert! So sehen deine Erinnerungen aus.', tag: 'spross-test' }) });
      await note(u.id, String(body.kind || 'info').slice(0, 40), String(body.detail || ''));
      return json({ ok: true });
    }
    return json({ error: 'unbekannte Aktion' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'Serverfehler' }, 500);
  }
});
