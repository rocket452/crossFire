// "You won" screen and survey in a real browser (Playwright + Chromium), against a stub endpoint. Uses a small synthetic page, not the
// game, so it runs without the private character assets. Checks: with no endpoint (public main) only the congratulations and a Back to
// missions button appear and nothing is sent; with one, the one-thing-to-change question is first, the hero list comes from the game,
// typed keys never reach the game, Enter moves between text boxes and sends from the last, the right JSON is posted as text/plain, a
// failed send keeps the answers and is retried once, Skip sends nothing, a sent survey is not offered again, play data off sends no ids,
// the extra "Send feedback" link is not added to this dialog (but still is to other briefings), and the layout fits a phone.
// Run: node QA/final-thanks-browser.cjs   (set SHOTS=/some/dir to also save screenshots)
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'../dist');
const tag=fs.readFileSync(path.join(root,'telemetry.js'),'utf8').match(/feedback-config\.js\?v=([\w.-]+)/)[1];
const PAGE=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/battle.css"><link rel="stylesheet" href="/evacuation-briefing.css"><body><div class="viewer" style="height:400px">game</div>
<script type="module">
 window.keyHits=0;window.exits=0;window.opens=0;window.done=0;
 window.addEventListener('keydown',()=>{window.keyHits++;});
 document.exitPointerLock=()=>{window.exits++;};
 const {telemetry}=await import('/telemetry.js?v=${tag}');window.telemetry=telemetry;
 telemetry.setContext(()=>({scene:'mission-3',level:'Mission 3 — Inferno',hero:{id:'volt',name:'Volt Rush'},roster:['volt'],
  loadout:{hero:'volt',basics:['lightning-beam','welding-beam'],ultimate:'sky-strike',variants:{},passives:[]},difficulty:'frontline',
  stats:{kills:41,damageDealt:9000,damageTaken:70},missionSeconds:512,points:8100,unlockAll:false}));
 telemetry.setHooks({onOpen(){window.opens++;}});
 const ft=await import('/final-thanks.js?v=${tag}');window.ft=ft;
 window.openThanks=()=>{window.done=0;window.thanks=ft.showFinalThanks({host:document.body,heroes:[{id:'volt',name:'Volt Rush'},{id:'ninja',name:'Kage'},{id:'lux',name:'Luxmancer'}],
  snapshot:telemetry.snapshot(),missionName:'Mission 3 — Inferno',onDone:()=>{window.done++;}});};
 const {initFeedback}=await import('/feedback.js?v=${tag}');window.started=initFeedback();
 window.ready=true;
</script>`;
// withEndpoint=false serves the repo's real (empty) feedback-config.js; true points it at this server's own /__collect.
function serve(withEndpoint){
 const hits=[],state={fail:false};
 const server=http.createServer((q,r)=>{
  const url=q.url.split('?')[0];
  if(url==='/__collect'){if(state.fail){q.socket.destroy();return;}let b='';q.on('data',c=>b+=c);q.on('end',()=>{hits.push({type:q.headers['content-type']||'',body:b});r.end('ok');});return;}
  if(url==='/__t'){r.setHeader('content-type','text/html');return r.end(PAGE);}
  if(url==='/feedback-config.js'&&withEndpoint){r.setHeader('content-type','text/javascript');return r.end(`export const FEEDBACK_ENDPOINT='http://localhost:${server.address().port}/__collect';`);}
  fs.readFile(path.join(root,decodeURIComponent(url)),(e,d)=>{if(e){r.statusCode=404;return r.end();}
   r.setHeader('content-type',url.endsWith('.js')?'text/javascript':url.endsWith('.css')?'text/css':'application/octet-stream');r.end(d);});
 });
 return new Promise(res=>server.listen(0,()=>res({server,hits,state,port:server.address().port})));
}
const surveys=hits=>hits.map(h=>JSON.parse(h.body)).filter(b=>b.type==='survey');
const until=async(fn,ms=5000)=>{const t=Date.now();while(Date.now()-t<ms){if(await fn())return true;await new Promise(r=>setTimeout(r,25));}throw new Error('timed out waiting for '+fn);};
const labels=p=>p.$$eval('.ft-form .ft-q',els=>els.map(e=>e.querySelector('legend,.ft-label').textContent.trim()));

(async()=>{
 const br=await chromium.launch(),shots=process.env.SHOTS;
 // ------------------------------------------------ 1. public main: no endpoint, so only the congratulations
 {const s=await serve(false);const p=await br.newPage({viewport:{width:1100,height:760}});const errs=[],reqs=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>reqs.push(r.url()));
  await p.goto(`http://localhost:${s.port}/__t`);await p.waitForFunction(()=>window.ready);
  await p.evaluate(()=>window.openThanks());await p.waitForSelector('dialog.final-thanks[open]');
  const text=await p.locator('dialog.final-thanks').innerText();
  assert(/Congratulations, you won!/.test(text)&&/Thanks for playing my game!/.test(text),'it congratulates the player');
  assert(/Mission 3 — Inferno/.test(text),'it names the mission');
  assert.equal(await p.locator('.ft-form,textarea').count(),0,'no questions without an endpoint');
  assert.deepEqual(await p.$$eval('dialog.final-thanks footer button',b=>b.map(x=>x.textContent)),['Back to missions']);
  assert.deepEqual(await p.evaluate(()=>[window.opens,window.exits]),[1,1],'the game was paused and the pointer released');
  await p.click('[data-skip]');await p.waitForFunction(()=>window.done===1);assert.equal(await p.locator('dialog.final-thanks').count(),0,'the dialog is removed');
  await p.waitForTimeout(250);assert.equal(s.hits.length,0,'nothing is posted');assert(!reqs.some(u=>/__collect/.test(u)));assert.deepEqual(errs,[]);
  await p.close();s.server.close();}

 // ------------------------------------------------ 2. configured: the survey
 const s=await serve(true),{hits,port}=s;
 const errs=[];const p=await br.newPage({viewport:{width:1100,height:760}});p.on('pageerror',e=>errs.push(e.message));
 await p.goto(`http://localhost:${port}/__t`);await p.waitForFunction(()=>window.ready);
 await p.evaluate(()=>window.openThanks());await p.waitForSelector('dialog.final-thanks[open]');
 const L=await labels(p);
 assert.equal(L[0],'If you could change one thing, what would it be?','the one thing they would change is at the very top');
 assert.deepEqual(L.slice(1),['How fun was it overall?','How was the difficulty?','Favorite mission?','Favorite hero?','Did you always know what to do?','How did it run on your device?','Would you play more?','What was the best moment?']);
 assert.deepEqual(await p.$$eval('[data-q="favoriteHero"]',b=>b.map(x=>x.textContent)),['Volt Rush','Kage','Luxmancer'],'favorite heroes come from the game');
 assert.equal(await p.evaluate(()=>document.activeElement.tagName),'H2','focus starts on the heading');
 assert.equal(await p.locator('dialog.final-thanks [data-feedback-open]').count(),0,'no extra Send feedback link inside this dialog');
 if(shots)await p.screenshot({path:path.join(shots,'final-thanks-desktop.png')});
 // nothing answered
 await p.click('[data-send]');assert.match(await p.locator('.ft-status').innerText(),/Answer at least one question/);assert.equal(hits.length,0);
 // other briefings still get the link
 await p.evaluate(()=>{const d=document.createElement('dialog');d.className='evac-briefing other';d.innerHTML='<div class="evac-briefing-inner">x</div>';document.body.append(d);});
 await p.waitForFunction(()=>document.querySelector('dialog.other [data-feedback-open]'));
 // keys stay in the dialog
 await p.evaluate(()=>{window.keyHits=0;});
 await p.click('[data-text="change"]');await p.keyboard.type('wasd e shorter dash cooldown',{delay:3});
 assert.equal(await p.evaluate(()=>window.keyHits),0,"typing in the survey never reaches the game's key listeners");
 await p.keyboard.press('Shift+Enter');await p.keyboard.type('and more health');
 assert.equal(await p.inputValue('[data-text="change"]'),'wasd e shorter dash cooldown\nand more health','Shift+Enter adds a line');
 // choices toggle on and off
 await p.click('[data-q="fun"][data-v="5"]');assert.equal(await p.getAttribute('[data-q="fun"][data-v="5"]','aria-pressed'),'true');
 await p.click('[data-q="fun"][data-v="3"]');assert.equal(await p.getAttribute('[data-q="fun"][data-v="5"]','aria-pressed'),'false','choosing another answer unselects the first');
 await p.click('[data-q="fun"][data-v="3"]');assert.equal(await p.getAttribute('[data-q="fun"][data-v="3"]','aria-pressed'),'false','tapping again clears it');
 await p.click('[data-q="fun"][data-v="5"]');
 await p.click('[data-q="difficulty"][data-v="too-hard"]');await p.click('[data-q="favoriteHero"][data-v="ninja"]');await p.click('[data-q="replay"][data-v="definitely"]');
 // Enter in the first box moves to the next text box instead of sending
 await p.click('[data-text="change"]');await p.keyboard.press('Enter');
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.text),'best','Enter moves on to the next text box');assert.equal(hits.length,0,'and does not send');
 await p.keyboard.type('The volcano');
 // a failed send keeps everything
 s.state.fail=true;await p.keyboard.press('Enter');
 await p.waitForFunction(()=>/Couldn.t send/.test(document.querySelector('.ft-status').textContent));
 assert.equal(await p.locator('dialog.final-thanks[open]').count(),1,'the dialog stays open');
 assert.equal(await p.getAttribute('[data-q="difficulty"][data-v="too-hard"]','aria-pressed'),'true','answers are kept');
 assert.equal(await p.inputValue('[data-text="best"]'),'The volcano');
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('crossfire.feedbackQueue')||'[]').length),1,'the failed survey is queued for later');
 assert.equal(await p.evaluate(()=>localStorage.getItem('crossfire.surveyDone')),null,'not marked as done');
 // retry succeeds from the same dialog, once
 s.state.fail=false;await p.click('[data-send]');
 await until(()=>surveys(hits).length===1);await p.waitForFunction(()=>window.done===1);
 assert.equal(surveys(hits).length,1,'exactly one survey is recorded');assert(hits.find(h=>h.body.includes('"survey"')).type.startsWith('text/plain'),'posted as text/plain, so there is no CORS preflight');
 const sv=surveys(hits)[0];
 assert.deepEqual(sv.answers,{change:'wasd e shorter dash cooldown\nand more health',fun:5,difficulty:'too-hard',favoriteHero:'ninja',replay:'definitely',best:'The volcano'});
 assert.equal(sv.heroId,'volt');assert.equal(sv.difficulty,'frontline');assert.equal(sv.scene,'mission-3');assert.equal(sv.kills,41);assert.equal(sv.missionSeconds,512);
 assert.match(sv.loadoutText,/lightning-beam/);assert.match(sv.playerId,/^[a-z0-9]{16}$/);assert.equal(sv.contact,'');assert(!JSON.stringify(sv).includes('<'),'no markup in the payload');
 assert.equal(await p.locator('dialog.final-thanks').count(),0,'the screen closes after sending');
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('crossfire.feedbackQueue')||'[]').length),0,'the queue is empty again');
 assert.equal(await p.evaluate(()=>localStorage.getItem('crossfire.surveyDone')),'1');
 // a second win: congratulations only
 const before=hits.length;await p.evaluate(()=>window.openThanks());await p.waitForSelector('dialog.final-thanks[open]');
 assert.equal(await p.locator('.ft-form').count(),0,'a tester who already answered is not asked again');
 assert.deepEqual(await p.$$eval('dialog.final-thanks footer button',b=>b.map(x=>x.textContent)),['Back to missions']);
 await p.click('[data-skip]');await p.waitForFunction(()=>window.done===1);assert.equal(hits.length,before,'nothing more is sent');

 // ------------------------------------------------ 3. Skip, contact, play data off (fresh storage)
 await p.evaluate(()=>localStorage.removeItem('crossfire.surveyDone'));
 await p.evaluate(()=>window.openThanks());await p.waitForSelector('dialog.final-thanks[open]');
 await p.click('[data-q="fun"][data-v="2"]');await p.click('[data-skip]');await p.waitForFunction(()=>window.done===1);
 await p.waitForTimeout(250);assert.equal(surveys(hits).length,1,'Skip sends nothing, even with an answer picked');
 assert.equal(await p.evaluate(()=>localStorage.getItem('crossfire.surveyDone')),null,'and does not mark it done');
 await p.evaluate(()=>{telemetry.setPlayData(false);window.openThanks();});await p.waitForSelector('dialog.final-thanks[open]');
 await p.click('[data-q="clarity"][data-v="mostly"]');
 await p.click('dialog.final-thanks [data-contact-toggle]');assert.equal(await p.evaluate(()=>document.activeElement.className),'ft-contact','the contact box takes focus when opened');
 await p.keyboard.type('me@example.test');await p.keyboard.press('Enter');
 await until(()=>surveys(hits).length===2);
 const sv2=surveys(hits)[1];assert.equal(sv2.contact,'me@example.test');assert.deepEqual(sv2.answers,{clarity:'mostly'});assert.equal(sv2.playerId,'','no ids while play data is off');assert.equal(sv2.sessionId,'');
 await p.waitForFunction(()=>window.done===1);
 assert.deepEqual(errs,[],'no page errors');

 // ------------------------------------------------ 4. phone-sized screen
 const m=await br.newPage({viewport:{width:390,height:700},hasTouch:true,isMobile:true});await m.goto(`http://localhost:${port}/__t`);await m.waitForFunction(()=>window.ready);
 await m.evaluate(()=>{localStorage.removeItem('crossfire.surveyDone');window.openThanks();});await m.waitForSelector('dialog.final-thanks[open]');
 const box=await m.locator('dialog.final-thanks').boundingBox();assert(box.x>=0&&box.x+box.width<=390.5,'the dialog fits a phone screen');
 assert(await m.evaluate(()=>{const d=document.querySelector('dialog.final-thanks');return d.scrollWidth<=d.clientWidth+1;}),'nothing overflows sideways');
 await m.locator('[data-send]').scrollIntoViewIfNeeded();const sb=await m.locator('[data-send]').boundingBox();assert(sb.x>=0&&sb.x+sb.width<=390&&sb.y+sb.height<=700,'Send answers can be reached by scrolling');
 await m.tap('[data-q="fun"][data-v="4"]');assert.equal(await m.getAttribute('[data-q="fun"][data-v="4"]','aria-pressed'),'true');
 if(shots){await m.locator('dialog.final-thanks').evaluate(d=>{d.scrollTop=0;});await m.screenshot({path:path.join(shots,'final-thanks-phone.png')});}

 console.log('PASS Final screen: congratulations always; survey only with an endpoint; the one thing to change is first; keys stay inside; answers post once as text/plain; failures keep answers and retry; Skip sends nothing; not asked twice; no ids with play data off; fits a phone');
 await br.close();s.server.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
