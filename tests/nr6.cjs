const {chromium,serve,app,base,it,lg,ok,dk,now,D,end}=require('./lib.cjs');(async()=>{const b=await chromium.launch(),srv=await serve();
const logs=[];for(let i=0;i<4200;i++){const k=i%5;logs.push(k===0?lg('pr','projekt','Kurs',i*2*36e5,{minutes:30,points:10}):k<3?lg('ro','routine','Wäsche',i*2*36e5):lg(null,'frei',k===3?'Alte Sache':'alte sache ',i*2*36e5))}
logs.push(lg('au','aufgabe','Fertig alt',200*D,{points:30}));
const items=[it('pr','projekt','Kurs',{target_minutes:60000}),it('ro','routine','Wäsche'),it('au','aufgabe','Fertig alt',{status:'fertig',done_at:new Date(now-200*D).toISOString()}),it('on','routine','Fenster',{remind_type:'once',remind_date:dk(now-210*D),remind_time:'10:00'})];logs.push(lg('on','routine','Fenster',205*D));
for(let i=0;i<1300;i++)items.push(it('x'+i,'aufgabe','Archiv '+i,{status:'archiv'}));items.push(it('neu','aufgabe','Ganz neu',{created_at:new Date().toISOString()}));
const soll=logs.reduce((s,l)=>s+l.points,0),min=logs.reduce((s,l)=>s+(l.minutes||0),0);
const p=await app(b,srv,base(items,logs),{user:'u1'});await p.w(900);const F=(await p.txt('#p-pts')).replace(' Punkte','');ok(+F===soll,'6 Punkte über 1000er-Grenze richtig',[F,soll]);
const e=await p.evaluate(()=>({fenster:logs.length,ges:HIST.count+logs.length,min:projMinutes('pr'),st:streak(),best:bestStreak(),od:overdueItems().length,neu:items.some(i=>i.id==='neu'),n:items.length}));ok(e.ges===logs.length&&e.fenster<logs.length,'6 Anzahl stimmt, geladen nur ein Teil',e);ok(e.min===min,'6 Projektzeit',[e.min,min]);ok(e.st===e.best&&e.st>=350,'6 Serie über den Stichtag hinweg',e);ok(e.od===0,'6 früher Erledigtes wird nicht wieder überfällig');ok(e.neu&&e.n===items.length,'6 auch mehr als 1000 Aufgaben');
await p.evaluate(()=>openStats('count','all'));const s=await p.txt('#sheet');ok(s.includes(logs.length+' Einträge')&&s.includes('1680×'),'6 Statistik Gesamt',s.slice(0,200));ok(await p.evaluate(()=>{const g=allGroups();return g.reduce((a,x)=>a+x.pts,0)})===soll,'6 Statistik-Summe = Punkte');
await p.evaluate(()=>openStatItem('au'));await p.w();ok((await p.txt('#sheet')).includes('Fertig alt'),'6 Detail zu Altem');
await p.evaluate(()=>{planKind='woche';show('plan');weekOffset=-29;renderPlan()});await p.w();ok(await p.evaluate(()=>oldLogs.length)>=84,'6 alte Woche wird nachgeladen',await p.evaluate(()=>oldLogs.length));
const vor=await p.evaluate(async()=>(await sb.rpc('spross_history',{p_before:HIST.cut})).data);
await p.evaluate(()=>reopenId('au'));await p.w(900);ok(+(await p.evaluate(()=>totalPoints()))===soll-30&&await p.db(`items2.find(i=>i.id==='au').status`)==='aktiv','6 Altes wieder öffnen nimmt Punkte zurück');
// Der JS-Verlauf für den Vergleich mit SQL
require('fs').writeFileSync('/tmp/hist.json',JSON.stringify({logs:logs.map(l=>({...l,logged_at:l.logged_at})),cut:await p.evaluate(()=>HIST.cut),days:null,h:vor,wieder:true}));srv.close();await b.close();end()})();
