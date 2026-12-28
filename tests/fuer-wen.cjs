// „Für wen?“: Gemeinsam, Für mich (die andere Person sieht es), Für die andere Person, Privat
const {chromium,serve,app,base,it,lg,ok,end}=require('./lib.cjs');(async()=>{const b=await chromium.launch(),srv=await serve();
const zwei={spross_members:[{household_id:'h1',user_id:'u1',display_name:'Lena'},{household_id:'h1',user_id:'u2',display_name:'Tom'}]},today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Berlin'});
let p=await app(b,srv,base([it('k','routine','Kreatin',{private:true,remind_type:'daily'})],[],zwei),{user:'u1',dpr:2});
const neu=async(titel,wer)=>{await p.evaluate(k=>openNew('aufgabe',k),today);await p.w();await p.fill('#ed-title',titel);await p.locator('#ed-who button',{hasText:wer}).click();const h=await p.txt('#ed-who-hint');if(titel==='Keller')await p.locator('#ed-who').scrollIntoViewIfNeeded(),await p.screenshot({path:'/tmp/wer.png'});await p.click('#ed-save');await p.w(600);return h};
await p.evaluate(()=>openNew('aufgabe'));await p.w();const t=(await p.txt('#ed-who')).replace(/\n+/g,'|');ok(/Gemeinsam.*Für mich.*Für Tom.*Privat/.test(t),'vier klare Möglichkeiten',t);await p.evaluate(()=>closeSheet());await p.w(400);
const h=await neu('Keller','Für mich');ok(/nur bei dir unter „Heute“/.test(h)&&/Tom sieht es unter „Planen“/.test(h),'Hinweis sagt, dass Tom es sieht',h);ok(/siehst nur du/.test(await neu('Geschenk','Privat')),'Hinweis Privat');await neu('Regal','Für Tom');
ok(await p.db("(x=>x.assigned_to==='u1'&&!x.private)(items2.find(i=>i.title==='Keller'))&&items2.find(i=>i.title==='Geschenk').private&&items2.find(i=>i.title==='Regal').assigned_to==='u2'"),'richtig gespeichert');
ok(/Keller/.test(await p.txt('#h-due'))&&!/Regal/.test(await p.txt('#h-due')),'bei mir unter Heute');
await p.evaluate(()=>dueDone(items.find(i=>i.title==='Keller').id));await p.w(500);const db=await p.evaluate(()=>JSON.parse(JSON.stringify(__demo.DB)));await p.close();
const q=await app(b,srv,{...db,spross_items:db.spross_items.filter(i=>!i.private),spross_logs:db.spross_logs.filter(l=>!l.private)},{user:'u2'});ok(!/Keller/.test(await q.txt('#h-due'))&&/Keller/.test(await q.txt('#h-log'))&&/von Lena/.test(await q.txt('#h-log')),'Tom: nicht als eigene Aufgabe, aber „von Lena“ geschafft',await q.txt('#h-log'));
await q.evaluate(()=>show('plan'));await q.w();const w=await q.txt('#plan-list');ok(/Keller/.test(w)&&/für Lena/.test(w)&&!/Geschenk/.test(w),'Tom sieht sie abgehakt unter Planen',w);await q.close();
p=await app(b,srv,base([]),{user:'u1'});await p.evaluate(()=>openNew('aufgabe'));await p.w();ok(!await p.locator('#ed-who').isVisible(),'allein: keine Auswahl');
await b.close();srv.close();end()})();
