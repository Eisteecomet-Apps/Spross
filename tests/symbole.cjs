// Eigene Symbole statt Emojis, Früchte über die Krone verteilt
const {chromium,serve,app,base,it,lg,ok,now,D,end}=require('./lib.cjs');(async()=>{const b=await chromium.launch(),srv=await serve();
const P=['Eins','Zwei','Drei','Vier'].map((t,i)=>it('p'+i,'projekt',t,{status:'fertig',done_at:new Date(now-(i+5)*D).toISOString()}));
const p=await app(b,srv,base([it('w','routine','Wäsche',{emoji:'🧺'}),it('x','routine','Team 👩‍🔧 💪🏽 🧺 <b>x</b>',{emoji:'🦄'}),...P],Array.from({length:8},(_,i)=>lg('w','routine','Wäsche',(i+1)*D,{points:500,emoji:'🧺'}))),{user:'u1'});
ok(await p.locator('#h-quick .ic[data-e="🧺"], .qbtn .ic[data-e="🧺"]').count()>=1,'Eintrag zeigt das eigene Symbol');
const t=await p.evaluate(()=>[...document.querySelectorAll('.qbtn')].find(b=>b.innerText.includes('Team')).innerHTML);
ok(t.includes('👩‍🔧')&&t.includes('💪🏽')&&t.includes('🦄'),'unbekannte und zusammengesetzte Emojis bleiben',t);ok(t.includes('&lt;b&gt;')&&!t.includes('<b>x'),'Titel bleibt reiner Text',t);
await p.evaluate(()=>editItem('x'));await p.w(500);ok((await p.inputValue('#ed-title')).includes('🧺'),'Eingabefeld bleibt unberührt');
await p.locator('#ed-emoji button[data-e="🚗"]').click();ok(await p.locator('#ed-emoji button.on').getAttribute('data-e')==='🚗','Symbol wählen');await p.click('#ed-save');await p.w(700);ok(await p.db("items2.find(i=>i.id==='x').emoji")==='🚗','gespeichert wird weiter das Emoji');
const w=await p.evaluate(()=>{const s=document.querySelector('#plant svg').getBoundingClientRect(),x=[...document.querySelectorAll('#plant [data-fruit]')].map(f=>{const r=f.getBoundingClientRect();return r.x+r.width/2});return (Math.max(...x)-Math.min(...x))/s.width});ok(w>.35,'vier Früchte verteilen sich über die Krone',w);
for(const n of [0,1,2,3,4,5,6,7,8])for(const f of [1,.12])ok(!(await p.evaluate(([n,f])=>plantSVG({p:n,fresh:f,fruits:[{k:'apfel',ripe:.5}]}),[n,f])).match(/NaN|undefined/),'Stufe '+n+' sauber gezeichnet, Frische '+f);
await p.close();const q=await app(b,srv,base([],[lg(null,'frei','x',D,{points:4000})]),{user:'u1',w:320});ok(await q.evaluate(()=>document.documentElement.scrollWidth<=320),'schmales Handy: nichts ragt heraus');await q.screenshot({path:'/tmp/s320.png'});
await b.close();srv.close();end()})();
