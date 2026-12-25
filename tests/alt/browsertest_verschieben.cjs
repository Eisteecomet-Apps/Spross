const {chromium}=require('/opt/node-tools/node_modules/playwright'.replace('/opt/node-tools/node_modules',require('child_process').execSync('npm root -g').toString().trim()));
const fs=require('fs');const D='d0',S='5a';
const now=+new Date('2026-12-24T08:41:00'),iso=(ms)=>new Date(ms).toISOString();const dk=d=>new Date(d).toLocaleDateString('sv-SE');
const base={household_id:'h',status:'aktiv',checklist:[],private:false,assigned_to:null,done_reset_at:null,remind_type:'none',remind_time:null,remind_date:null,sort:0,created_at:iso(now-9e8),user_id:D,emoji:'🧹'};
const it=(id,kind,title,o)=>({...base,id,kind,title,...o});
const DB={items:[it('co','routine','Couch machen',{remind_type:'once',remind_date:'2026-12-23',remind_time:'10:00'}),it('bl','routine','Blumen gießen',{remind_type:'interval',remind_every:3,remind_date:'2026-12-18',remind_time:'18:00',next_remind_at:'2026-12-24T17:00:00Z'}),it('mi','aufgabe','Mikrowelle',{remind_type:'once',remind_date:'2026-12-25',remind_time:'12:00'}),it('kr','routine','Vitamine',{remind_type:'daily',remind_time:'20:00'}),it('we','routine','Müll',{remind_type:'weekly',remind_days:[4],remind_time:'09:00'}),it('fe','aufgabe','Fertig',{status:'fertig',done_at:iso(now-9e4),remind_type:'once',remind_date:'2026-12-24',remind_time:'07:00'})],
logs:[{id:'x',household_id:'h',user_id:D,item_id:'bl',kind:'routine',title:'Blumen gießen',points:40,logged_at:'2026-12-21T17:00:00Z'}],
members:[{household_id:'h',user_id:D,display_name:'Alex'},{household_id:'h',user_id:S,display_name:'Tom'}]};
const mock=`window.supabase={createClient(){const T={spross_items:'items',spross_logs:'logs',spross_members:'members'};
const q=(t)=>{let op='select',v,f=[],one=false;const o={select(){return o},order(){return o},limit(){return o},range(){return o},gte(){return o},lt(){return o},is(){return o},eq(a,b){f.push([a,b]);return o},single(){one=true;return o},maybeSingle(){one=true;return o},insert(x){op='ins';v=x;return o},upsert(x){op='ins';v=x;return o},update(x){op='upd';v=x;return o},delete(){op='del';return o},then(r,j){return window.__db(T[t]||t,op,v||null,f,one).then(r,j)}};return o};
return {from:q,rpc:async(n)=>({data:n==='spross_ensure_household'?'h':n==='spross_history'?{}:0}),functions:{invoke:async()=>({data:{}})},auth:{getSession:async()=>({data:{session:{user:{id:window.__me,email:'x'}}}})}}}}`;
const db=(t,op,v,f,one)=>{let a=DB[t]||(DB[t]=[]);const m=x=>f.every(([k,b])=>x[k]===b);let res;
 if(op==='ins'){const i=a.findIndex(x=>x.id===v.id);if(i>=0)res=[Object.assign(a[i],v)];else{const n=t==='items'?{...base,...v,created_at:iso(Date.now())}:v;a.push(n);res=[n]}}
 else if(op==='upd'){res=a.filter(m);res.forEach(x=>Object.assign(x,v))}else if(op==='del'){DB[t]=a.filter(x=>!m(x));res=[]}else res=a.filter(m);
 return JSON.parse(JSON.stringify({data:one?res[0]||null:t==='logs'?[...res].sort((x,y)=>x.logged_at<y.logged_at?1:-1):res,error:null}))};
(async()=>{const b=await chromium.launch();let bad=0;const ok=(c,m)=>{console.log(c?'ok  ':'FAIL',m);if(!c)bad++};
const open=async(me)=>{const c=await b.newContext({viewport:{width:400,height:860},hasTouch:true,isMobile:true,locale:'de-DE',serviceWorkers:'block'});const p=await c.newPage();p.setDefaultTimeout(4000);p.on('pageerror',e=>ok(false,'pageerror '+e.message));
 await p.exposeFunction('__db',db);await p.clock.install({time:new Date(now)});await p.addInitScript(`window.__me='${me}'`);
 await p.route('**/*',r=>{const u=r.request().url();if(u.startsWith('http://x.test/')&&!/\.(js|woff2|json|png)$/.test(u))return r.fulfill({contentType:'text/html',body:fs.readFileSync(__dirname+'/../../app/index.html','utf8')});if(u.endsWith('config.js'))return r.fulfill({contentType:'text/javascript',body:"self.SPROSS_CONFIG={url:'http://srv.test',key:'k'}"});if(u.includes('supabase.min.js'))return r.fulfill({contentType:'text/javascript',body:mock});return r.abort()});
 await p.addInitScript(()=>addEventListener('load',()=>{rowTap=(e,id)=>{if(!e.target.closest('button'))openSchedule(id)}}));/* Antippen öffnet inzwischen die Details (Nr. 28); hier geht es um das Termin-Fenster */await p.goto('http://x.test/');await p.waitForTimeout(400);return p};
const txt=(p,s)=>p.locator(s).innerText();
const I=id=>DB.items.find(i=>i.id===id);const p=await open(D);const w=(n=500)=>p.waitForTimeout(n).then(()=>0);
const shown=()=>p.locator('#sheet.show').count();const row=(r,t)=>p.locator(r+' .row',{hasText:t}).first();
const press=async(l)=>{await l.evaluate(e=>e.scrollIntoView({block:'center'}));await w(150);const b=await l.boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await w(650);await p.mouse.up();await w()};
const close=async()=>{await p.evaluate(()=>closeSheet());await w()};
ok((await p.locator('#h-due').innerText()).includes('Blumen'),'Blumen heute dran');
ok(await p.evaluate(()=>getComputedStyle(document.querySelector('#h-due b')).userSelect)==='none','nicht markierbar');
ok(await p.evaluate(()=>{const f=document.querySelector('#free-in');f.focus();const u=getComputedStyle(f).userSelect;f.blur();return u})==='text','Eingabefeld beim Schreiben markierbar');
await row('#h-due','Blumen').tap();await w();ok(await shown()===1,'Heute: Tippen öffnet');await close();
await p.locator('nav [data-v=plan]').tap();
for(const t of ['Couch','Blumen','Mikrowelle']){const l=row('#plan-list','x').page().locator('#plan-list .day:not(.past) .row',{hasText:t}).first();await l.tap();await w();ok(await shown()===1&&(await p.locator('#sheet h2').innerText()).includes(t),'Tippen '+t);if(t==='Blumen')await p.screenshot({path:'/tmp/spross_b1.png'});await close();await press(l);ok(await shown()===1,'Halten '+t);await close()}
const bl=p.locator('.day.today .row',{hasText:'Blumen'});await bl.locator('.tbadge').tap();await w();ok(await shown()===1,'Uhrzeit antippen');
await p.locator('#qr-days button').nth(2).tap();await p.locator('#qr-times [data-t="12:00"]').tap();await p.locator('#qr-save').tap();await w();
ok(I('bl').remind_type==='interval'&&I('bl').remind_date==='2026-12-26'&&I('bl').remind_time==='12:00','Blumen verschoben, Wiederholung bleibt');
ok(await bl.count()===0,'heute weg');ok(await p.locator('.day.past .row',{hasText:'Blumen'}).count()===1,'Rückblick 21.12. bleibt');await p.screenshot({path:'/tmp/spross_b2.png',fullPage:true});
await p.evaluate(()=>show('heute'));ok(!(await p.locator('#h-due').innerText()).includes('Blumen'),'Heute-Tab ohne Blumen');
await p.locator('#toast button').first().tap();await w();ok(I('bl').remind_date==='2026-12-18'&&(await p.locator('#h-due').innerText()).includes('Blumen'),'Rückgängig');
await p.evaluate(()=>show('plan'));
await p.locator('.day.today .row',{hasText:'Couch'}).tap();await w();await p.locator('#qr-days button').nth(1).tap();await p.locator('#qr-save').tap();await w();ok(I('co').remind_date==='2026-12-25','Couch auf morgen');
await p.evaluate(()=>show('heute'));
const n=DB.logs.length;await press(p.locator('#quick .qbtn',{hasText:'Vitamine'}));ok(await shown()===1&&DB.logs.length===n,'Knopf halten hakt nicht ab');
ok(await p.locator('#qr-days').count()===0,'täglich nur Uhrzeit');await p.locator('#qr-times [data-t="08:00"]').tap();await p.locator('#qr-save').tap();await w();ok(I('kr').remind_type==='daily'&&I('kr').remind_time==='08:00'&&(await p.locator('#h-due').innerText()).includes('Vitamine'),'täglich Uhrzeit');
await p.locator('#quick .qbtn',{hasText:'Vitamine'}).tap();await w();ok(DB.logs.length===n+1,'Knopf tippen hakt ab');
await press(row('#h-due','Müll').locator('.check'));ok(DB.logs.length===n+1&&await shown()===1,'Kreis halten hakt nicht ab');await p.locator('#qr-wd [data-d="5"]').tap();await p.locator('#qr-save').tap();await w();ok(I('we').remind_days.join()==='4,5','Wochentage');
await row('#h-due','Müll').locator('.check').tap();await w();ok(DB.logs.length===n+2,'Kreis tippen hakt ab');
await p.evaluate(()=>show('plan'));await p.locator('.day.today .row',{hasText:'Fertig'}).tap();await w();ok((await p.locator('#sheet').innerText()).includes('Wieder öffnen'),'Erledigte Aufgabe zeigt Details');
console.log('bad',bad);await b.close()})();
