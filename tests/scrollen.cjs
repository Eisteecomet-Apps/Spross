// Offenes Fenster: Wischen bewegt nur das Fenster, nie die Seite dahinter
const {chromium,serve,app,base,it,lg,ok,end}=require('./lib.cjs');(async()=>{const b=await chromium.launch(),srv=await serve();
const p=await app(b,srv,base(Array.from({length:25},(_,i)=>it('r'+i,'routine','Sache '+i,{remind_type:'daily'})),Array.from({length:20},(_,i)=>lg('r'+i,'routine','Sache '+i,0))),{user:'u1'});const cdp=await p.context().newCDPSession(p);
const T=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:195,y}]}),wisch=async(y,d)=>{await T('touchStart',y);for(let i=1;i<=8;i++){await T('touchMove',y-d*i/8);await p.w(16)}await p.w(60);await T('touchEnd');await p.w(120)},page=()=>p.evaluate(()=>Math.round(scrollY)),sheet=()=>p.evaluate(()=>Math.round($('sheet').scrollTop));
await wisch(600,300);const y0=await page();ok(y0>150,'Seite scrollt ohne Fenster',y0);
await p.evaluate(()=>openDay(todayKey()));await p.w(500);ok(await page()===y0,'Öffnen verschiebt die Seite nicht');
await wisch(600,250);ok(await page()===y0&&await sheet()>100,'langes Fenster scrollt, Seite steht',[await page(),await sheet()]);
for(let i=0;i<5;i++)await wisch(700,500);ok(await page()===y0,'am unteren Ende weiterwischen',await page());for(let i=0;i<5;i++)await wisch(300,-450);ok(await page()===y0,'am oberen Ende weiterwischen',await page());
await p.evaluate(()=>openSheet('<h2>Kurz</h2><p>x</p>'));await p.w(400);await wisch(800,300);ok(await page()===y0,'kurzes Fenster',await page());await wisch(300,200);ok(await page()===y0,'auf dem dunklen Bereich',await page());
await p.evaluate(()=>closeSheet());await p.w(500);ok(await page()===y0,'Schließen: gleiche Stelle');await wisch(600,200);ok(await page()>y0,'danach scrollt die Seite wieder',await page());
const y1=await page();await p.evaluate(()=>celebrate('<h2>Toll</h2>'));await p.w(400);await wisch(600,-150);ok(await page()===y1,'Feier-Fenster',await page());await p.evaluate(()=>closeCelebrate());await p.w(400);await wisch(600,-150);ok(await page()<y1,'nach der Feier wieder frei');
await b.close();srv.close();end()})();
