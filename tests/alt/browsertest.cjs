const {chromium}=require('/opt/node-tools/node_modules/playwright'.replace('/opt/node-tools/node_modules',require('child_process').execSync('npm root -g').toString().trim()));
const fs=require('fs');const D='d0',S='5a';
const now=Date.now(),iso=(ms)=>new Date(ms).toISOString();const dk=d=>new Date(d).toLocaleDateString('sv-SE');
const base={household_id:'h',status:'aktiv',checklist:[],private:false,assigned_to:null,done_reset_at:null,remind_type:'none',remind_time:null,remind_date:null,sort:0,created_at:iso(now-9e8),user_id:D,emoji:'🧹'};
const DB={items:[{...base,id:'wc',kind:'routine',title:'Toiletten putzen',remind_type:'once',remind_date:dk(now),remind_time:'23:30'},{...base,id:'kr',kind:'routine',title:'Vitamine',remind_type:'daily',remind_time:'20:00',next_remind_at:iso(now)}, {...base,id:'fr',kind:'routine',title:'Fegen'},{...base,id:'au',kind:'aufgabe',title:'Paket',status:'fertig',done_at:iso(now-1000)}],
logs:[['wc','routine','Toiletten putzen'],['kr','routine','Vitamine'],['fr','routine','Fegen'],['au','aufgabe','Paket']].map(([i,k,t],n)=>({id:'l'+n,household_id:'h',user_id:S,item_id:i,kind:k,title:t,points:40,logged_at:iso(now-5000-n),private:false})),
members:[{household_id:'h',user_id:D,display_name:'Alex'},{household_id:'h',user_id:S,display_name:'Tom'}]};
const mock=`window.supabase={createClient(){const T={spross_items:'items',spross_logs:'logs',spross_members:'members'};
const q=(t)=>{let op='select',v,f=[],one=false;const o={select(){return o},order(){return o},limit(){return o},range(){return o},gte(){return o},lt(){return o},is(){return o},eq(a,b){f.push([a,b]);return o},single(){one=true;return o},maybeSingle(){one=true;return o},insert(x){op='ins';v=x;return o},upsert(x){op='ins';v=x;return o},update(x){op='upd';v=x;return o},delete(){op='del';return o},then(r,j){return window.__db(T[t]||t,op,v||null,f,one).then(r,j)}};return o};
return {from:q,rpc:async(n)=>({data:n==='spross_ensure_household'?'h':n==='spross_history'?{}:0}),functions:{invoke:async()=>({data:{}})},auth:{getSession:async()=>({data:{session:{user:{id:window.__me,email:'x'}}}})}}}}`;
const db=(t,op,v,f,one)=>{let a=DB[t]||(DB[t]=[]);const m=x=>f.every(([k,b])=>x[k]===b);let res;
 if(op==='ins'){const i=a.findIndex(x=>x.id===v.id);if(i>=0)res=[Object.assign(a[i],v)];else{const n=t==='items'?{...base,...v,created_at:iso(Date.now())}:v;a.push(n);res=[n]}}
 else if(op==='upd'){res=a.filter(m);res.forEach(x=>Object.assign(x,v))}else if(op==='del'){DB[t]=a.filter(x=>!m(x));res=[]}else res=a.filter(m);
 return JSON.parse(JSON.stringify({data:one?res[0]||null:t==='logs'?[...res].sort((x,y)=>x.logged_at<y.logged_at?1:-1):res,error:null}))};
(async()=>{const b=await chromium.launch();let bad=0;const ok=(c,m)=>{console.log(c?'ok  ':'FAIL',m);if(!c)bad++};
const open=async(me)=>{const c=await b.newContext({viewport:{width:400,height:860},locale:'de-DE',serviceWorkers:'block'});const p=await c.newPage();p.on('pageerror',e=>ok(false,'pageerror '+e.message));
 await p.exposeFunction('__db',db);await p.addInitScript(`window.__me='${me}'`);
 await p.route('**/*',r=>{const u=r.request().url();if(u.startsWith('http://x.test/')&&!/\.(js|woff2|json|png)$/.test(u))return r.fulfill({contentType:'text/html',body:fs.readFileSync(__dirname+'/../../app/index.html','utf8')});if(u.endsWith('config.js'))return r.fulfill({contentType:'text/javascript',body:"self.SPROSS_CONFIG={url:'http://srv.test',key:'k'}"});if(u.includes('supabase.min.js'))return r.fulfill({contentType:'text/javascript',body:mock});return r.abort()});
 await p.goto('http://x.test/');await p.waitForTimeout(400);return p};
const txt=(p,s)=>p.locator(s).innerText();const w=p=>p.waitForTimeout(400);
let s=await open(S);
ok(!(await txt(s,'#h-due').catch(()=>'')).includes('Toiletten'),'vorher erledigt');
await s.screenshot({path:'/tmp/spross_a.png',fullPage:true});
for(const t of ['Toiletten putzen','Vitamine','Fegen','Paket']){await s.locator('#h-log .row',{hasText:t}).getByLabel('Nochmal aktivieren').click();await w(s)}
let d=await txt(s,'#h-due');ok(['Toiletten','Vitamine','Fegen'].every(x=>d.includes(x)),'drei wieder dran: '+d.replace(/\n/g,'|'));
ok(DB.logs.length===4,'Einträge bleiben');ok(DB.items.find(i=>i.id==='au').status==='aktiv','Aufgabe offen');
await s.screenshot({path:'/tmp/spross_b.png',fullPage:true});
await s.locator('#h-due .row',{hasText:'Toiletten'}).locator('.check').click();await w(s);
ok(!(await txt(s,'#h-due')).includes('Toiletten'),'2. Mal erledigt');ok(DB.logs.filter(l=>l.item_id==='wc').length===2,'zwei Einträge');
ok(await s.locator('#h-log .row',{hasText:'Toiletten'}).getByLabel('Nochmal aktivieren').count()===1,'↺ nur einmal');
// Woche: Haken antippen + Rückgängig
await s.locator('nav [data-v=plan]').click();await s.locator('.day.today .row',{hasText:'Toiletten'}).locator('button.check.on').click();await w(s);
ok(await s.locator('.day.today .row',{hasText:'Toiletten'}).locator('.check.on').count()===0,'Woche wieder offen');
await s.locator('#toast button').first().click();await w(s);ok(await s.locator('.day.today .row',{hasText:'Toiletten'}).locator('.check.on').count()===1,'Rückgängig');
// erneut für heute einplanen (der alte Fehler)
await s.evaluate(()=>openQuickRemind('wc'));await s.locator('#qr-days button').first().click();await s.locator('#qr-save').click();await w(s);
await s.locator('nav [data-v=heute]').click();ok((await txt(s,'#h-due')).includes('Toiletten'),'heute neu eingeplant');
// Zuweisen
const mk=async(kind,t,who,once)=>{await s.evaluate(k=>openNew(k),kind);await s.fill('#ed-title',t);await s.locator('#ed-who button',{hasText:who}).click();if(once)await s.locator('#ed-rt [data-k=once]').click();if(t==='Regal')await s.screenshot({path:'/tmp/spross_c.png'});await s.locator('#ed-save').click();await w(s)};
await mk('aufgabe','Regal','Für Alex');await mk('aufgabe','Auto','Für Alex',true);await mk('routine','Geheim','Nur für mich');await mk('routine','Toiletten putzen','Für Alex');
ok(DB.items.find(i=>i.title==='Regal').assigned_to===D,'assigned');ok(DB.items.filter(i=>i.title==='Toiletten putzen').length===2,'kein falsches Zusammenlegen');
ok(!(await txt(s,'#v-heute')).includes('Auto'),'nicht bei Tom Heute');
await s.locator('nav [data-v=plan]').click();ok((await txt(s,'.day.today')).includes('für Alex'),'Woche zeigt für Alex');await s.screenshot({path:'/tmp/spross_d.png'});
let c=await open(D);ok((await txt(c,'#h-due')).includes('Auto'),'Alex Heute dran');let fm=await txt(c,'#h-me');ok(fm.includes('Regal')&&fm.includes('von Tom'),'Für dich: '+fm.replace(/\n/g,'|'));
await c.screenshot({path:'/tmp/spross_e.png',fullPage:true});
await c.evaluate(()=>editItem(items.find(i=>i.title==='Regal').id));let o=await txt(c,'#ed-who');ok(o.includes('Für mich')&&!o.includes('Nur für mich'),'Editor Alex: '+o.replace(/\n/g,'|'));await c.locator('#ed-save').click();await w(c);ok(DB.items.find(i=>i.title==='Regal').assigned_to===D,'bleibt zugewiesen');
await c.locator('#h-me .check').first().click();await w(c);ok(DB.items.find(i=>i.title==='Regal').status==='fertig','abgehakt');
console.log('bad',bad);await b.close()})();
