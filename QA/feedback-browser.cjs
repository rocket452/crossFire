// Feedback box in a real browser (Playwright + Chromium), against a stub endpoint. It uses a small synthetic page, not the game, so it
// runs without the private character assets. Checks: an empty endpoint (public main) shows and sends nothing; the button and notice;
// typing never reaches the game's key handlers; Escape cancels; a failed send is kept and retried without duplicates; Enter sends the
// right JSON (hero, level, loadout, difficulty) with the optional extras; cooldown; the links injected into dialogs; the play-data switch.
// Run: node QA/feedback-browser.cjs   (set SHOTS=/some/dir to also save screenshots)
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'../dist');
const tag=fs.readFileSync(path.join(root,'telemetry.js'),'utf8').match(/feedback-config\.js\?v=([\w.-]+)/)[1];
const PAGE=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/battle.css"><body><div class="viewer" style="height:400px">game</div>
<script type="module">
 window.keyHits=0;window.exits=0;window.opens=0;window.closes=0;
 window.addEventListener('keydown',()=>{window.keyHits++;});
 document.exitPointerLock=()=>{window.exits++;};
 const {telemetry}=await import('/telemetry.js?v=${tag}');window.telemetry=telemetry;
 telemetry.setContext(()=>({scene:'mission-2',level:'Mission 2 — Dreadnought Fleet',hero:{id:'volt',name:'Volt Rush'},roster:['volt','violet','rift'],
  loadout:{hero:'volt',basics:['lightning-beam','welding-beam'],ultimate:'sky-strike',variants:{'lightning-beam':'crescendo'},passives:[]},difficulty:'overrun',
  health:{hp:80,max:120,shield:0},stats:{kills:12,damageDealt:3400,damageTaken:90},missionSeconds:145,points:8000,unlocked:{variants:5,passives:1},unlockAll:true}));
 telemetry.setHooks({onOpen(){window.opens++;},onClose(){window.closes++;}});
 const {initFeedback}=await import('/feedback.js?v=${tag}');window.started=initFeedback();window.ready=true;
</script>`;
// withEndpoint=false serves the repo's real (empty) feedback-config.js; true points it at this server's own /__collect.
function serve(withEndpoint){
 const hits=[];
 const server=http.createServer((q,r)=>{
  const url=q.url.split('?')[0];
  if(url==='/__collect'){let b='';q.on('data',c=>b+=c);q.on('end',()=>{hits.push({type:q.headers['content-type']||'',body:b});r.end('ok');});return;}
  if(url==='/__t'){r.setHeader('content-type','text/html');return r.end(PAGE);}
  if(url==='/feedback-config.js'&&withEndpoint){r.setHeader('content-type','text/javascript');return r.end(`export const FEEDBACK_ENDPOINT='http://localhost:${server.address().port}/__collect';`);}
  fs.readFile(path.join(root,decodeURIComponent(url)),(e,d)=>{if(e){r.statusCode=404;return r.end();}
   r.setHeader('content-type',url.endsWith('.js')?'text/javascript':url.endsWith('.css')?'text/css':'application/octet-stream');r.end(d);});
 });
 return new Promise(res=>server.listen(0,()=>res({server,hits,port:server.address().port})));
}
const posts=(hits,type)=>hits.map(h=>JSON.parse(h.body)).filter(b=>!type||b.type===type);
const until=async(fn,ms=4000)=>{const t=Date.now();while(Date.now()-t<ms){if(await fn())return true;await new Promise(r=>setTimeout(r,25));}throw new Error('timed out waiting for '+fn);};

(async()=>{
 const br=await chromium.launch(),shots=process.env.SHOTS;
 // ------------------------------------------------ 1. public main: an empty endpoint shows and sends nothing
 {const s=await serve(false);const p=await br.newPage();const errs=[],reqs=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>reqs.push(r.url()));
  await p.goto(`http://localhost:${s.port}/__t`);await p.waitForFunction(()=>window.ready);
  assert.equal(await p.evaluate(()=>window.started),false,'initFeedback does nothing without an endpoint');
  assert.equal(await p.locator('.feedback-button,.feedback-notice,.feedback-dialog').count(),0,'no button, notice or dialog');
  assert.equal(await p.locator('link[href*="feedback.css"]').count(),0,'no stylesheet is added');
  assert.equal(await p.evaluate(()=>telemetry.track('roster_set',{heroes:['volt']})),false);
  await p.waitForTimeout(300);assert.equal(s.hits.length,0,'nothing is posted');assert.deepEqual(errs,[]);
  assert(!reqs.some(u=>/feedback\.css|__collect/.test(u)),'no stylesheet or endpoint requests');
  await p.close();s.server.close();}

 // ------------------------------------------------ 2. a configured endpoint
 const {server,hits,port}=await serve(true);
 const errs=[];const p=await br.newPage({viewport:{width:1100,height:760}});p.on('pageerror',e=>errs.push(e.message));
 await p.goto(`http://localhost:${port}/__t`);await p.waitForFunction(()=>window.ready);
 assert.equal(await p.evaluate(()=>window.started),true);
 await p.waitForSelector('.feedback-button');await p.waitForSelector('.feedback-notice');
 const noticeText=await p.locator('.feedback-notice').innerText();assert(/Anonymous play data/.test(noticeText)&&/No names or personal details/.test(noticeText),'the notice says what is collected');
 await p.click('[data-notice-ok]');assert.equal(await p.locator('.feedback-notice').count(),0,'OK dismisses the notice');
 await p.reload();await p.waitForFunction(()=>window.ready);assert.equal(await p.locator('.feedback-notice').count(),0,'and it stays dismissed');
 await p.evaluate(()=>telemetry.flush());await until(()=>posts(hits,'events').length);
 const first=posts(hits,'events')[0];assert.equal(first.events[0].e,'session_start');assert(first.events[0].d.viewport.includes('x'));assert.match(first.playerId,/^[a-z0-9]{16}$/);
 assert(hits[0].type.startsWith('text/plain'),'posted as text/plain, so there is no CORS preflight');

 // ------------------------------------------------ typing never reaches the game; Escape cancels
 await p.click('.feedback-button');await p.waitForSelector('dialog.feedback-dialog[open]');
 assert.equal(await p.evaluate(()=>document.activeElement.className),'feedback-text','focus lands in the text box');
 assert.deepEqual(await p.evaluate(()=>[window.opens,window.exits]),[1,1],'the pause hook ran and the pointer was released');
 await p.evaluate(()=>{window.keyHits=0;});
 await p.keyboard.type('wasdqerf 1234',{delay:5});await p.keyboard.press('Space');await p.keyboard.press('ArrowUp');
 assert.equal(await p.evaluate(()=>window.keyHits),0,"no key typed in the box reaches the game's window listeners");
 assert.equal(await p.inputValue('.feedback-text'),'wasdqerf 1234 ','and the text is typed normally');
 const beforeEsc=hits.length;await p.keyboard.press('Escape');
 await p.waitForFunction(()=>!document.querySelector('dialog.feedback-dialog[open]'));
 await p.waitForFunction(()=>window.closes===1);assert.equal(await p.evaluate(()=>window.closes),1,'the close hook ran once');assert.equal(hits.length,beforeEsc,'Escape sends nothing');
 assert.equal(await p.evaluate(()=>document.activeElement.className.includes('feedback-button')),true,'focus returns to the button');
 assert.equal(await p.evaluate(()=>window.keyHits),0,'the Escape key did not reach the game either');

 // ------------------------------------------------ a failed send is kept, then Enter retries it without a duplicate
 await p.click('.feedback-button');assert.equal(await p.inputValue('.feedback-text'),'','the box opens empty');
 await p.route('**/__collect',r=>r.abort());
 await p.fill('.feedback-text','Volt feels great but the boss beam is too long.');
 await p.click('[data-rate="up"]');await p.click('[data-category="balance"]');
 await p.click('[data-contact-toggle]');assert.equal(await p.locator('.feedback-contact').isVisible(),true);await p.fill('.feedback-contact','tester@example.com');
 if(shots)await p.screenshot({path:path.join(shots,'feedback-desktop.png')});
 await p.focus('.feedback-text');await p.keyboard.press('Enter');
 await p.waitForFunction(()=>document.querySelector('.feedback-status').textContent==="Couldn't send. Try again.");
 assert.equal(await p.inputValue('.feedback-text'),'Volt feels great but the boss beam is too long.','the text is kept after a failure');
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('crossfire.feedbackQueue')||'[]').length),1,'and the note waits in the retry queue');
 await p.unroute('**/__collect');const sentBefore=posts(hits,'feedback').length;
 await p.keyboard.press('Enter');await p.waitForFunction(()=>document.querySelector('.feedback-status').textContent==='Thanks!');
 await until(()=>posts(hits,'feedback').length>sentBefore);await p.waitForTimeout(150);
 assert.equal(posts(hits,'feedback').length,sentBefore+1,'one copy arrives, not two');
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('crossfire.feedbackQueue')||'[]').length),0,'and the queue is empty again');
 const note=posts(hits,'feedback').at(-1);
 assert.equal(note.note,'Volt feels great but the boss beam is too long.');assert.equal(note.rating,'up');assert.equal(note.category,'balance');assert.equal(note.contact,'tester@example.com');
 assert.equal(note.heroId,'volt');assert.equal(note.heroName,'Volt Rush');assert.equal(note.difficulty,'overrun');assert.equal(note.scene,'mission-2');assert.match(note.level,/Dreadnought/);
 assert.match(note.loadoutText,/lightning-beam \(crescendo\)/);assert.equal(note.loadout.ultimate,'sky-strike');
 assert.equal(note.hp,80);assert.equal(note.kills,12);assert.equal(note.points,8000);assert.equal(note.unlockAll,true);assert.equal(note.missionSeconds,145);
 assert.match(note.userAgent,/Chrome/);assert.match(note.viewport,/^\d+x\d+$/);assert.match(note.playerId,/^[a-z0-9]{16}$/);assert('fpsAvg' in note&&Array.isArray(note.errors)&&'build' in note);
 await p.waitForFunction(()=>!document.querySelector('dialog.feedback-dialog[open]'));
 await p.waitForFunction(()=>window.closes===2);assert.equal(await p.evaluate(()=>window.closes),2,'the box closes itself after a send');

 // ------------------------------------------------ cooldown, empty note, honeypot
 await p.click('.feedback-button');await p.fill('.feedback-text','second note right away');await p.keyboard.press('Enter');
 await p.waitForFunction(()=>/Please wait \d+ seconds/.test(document.querySelector('.feedback-status').textContent));
 assert.equal(posts(hits,'feedback').length,sentBefore+1,'a second note inside ten seconds is held back');
 await p.fill('.feedback-text','   ');await p.keyboard.press('Enter');assert.equal(await p.locator('.feedback-status').innerText(),'Type a note first.');
 await p.evaluate(()=>{document.querySelector('.feedback-hp').value='http://spam.example';});await p.fill('.feedback-text','buy things');await p.keyboard.press('Enter');
 await p.waitForTimeout(150);assert.equal(posts(hits,'feedback').length,sentBefore+1,'a filled honeypot is dropped silently');
 await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('dialog.feedback-dialog[open]'));

 // ------------------------------------------------ links injected into other dialogs; the box opens on top of a modal dialog
 await p.evaluate(()=>{
  const d=document.createElement('dialog');d.className='pause-menu';document.body.append(d);
  window.pauseHtml='<div class="pause-card"><h2>Mission paused</h2><div class="audio-options"><label class="audio-row"><span>Music</span><input type="range"></label></div><div class="pause-actions"><button data-pause="resume">Resume</button><button data-pause="quit">Quit</button></div></div>';
  d.innerHTML=window.pauseHtml;
  const b=document.createElement('dialog');b.className='evac-briefing';document.body.append(b);
  b.innerHTML='<div class="evac-briefing-inner"><h2>Briefing</h2><footer><a href="#">Exit</a><button data-next>Choose hero</button></footer></div>';
 });
 await p.waitForSelector('dialog.pause-menu [data-feedback-open]',{state:'attached'});
 assert.equal(await p.locator('dialog.pause-menu .pause-actions [data-feedback-open]').count(),1,'Send feedback is added to the pause menu');
 assert.equal(await p.locator('dialog.pause-menu .audio-options [data-play-data]').count(),1,'with a Play data switch');
 assert.equal(await p.locator('dialog.evac-briefing .evac-briefing-inner [data-feedback-open]').count(),1,'and to briefing and report dialogs');
 assert.equal(await p.locator('dialog.evac-briefing footer [data-next]').count(),1,'without touching their own buttons');
 await p.evaluate(()=>{document.querySelector('dialog.pause-menu').innerHTML=window.pauseHtml;});await p.waitForTimeout(80);   // the pause menu re-renders from its template each time it opens
 assert.equal(await p.locator('dialog.pause-menu [data-feedback-open]').count(),1,'re-rendered content gets one link, not two');
 assert.equal(await p.locator('dialog.pause-menu [data-play-data]').count(),1,'and one Play data switch');
 await p.evaluate(()=>document.querySelector('dialog.pause-menu').showModal());
 if(shots)await p.screenshot({path:path.join(shots,'pause-with-link.png')});
 await p.click('dialog.pause-menu [data-feedback-open]');await p.waitForSelector('dialog.feedback-dialog[open]');
 assert.equal(await p.evaluate(()=>document.querySelector('dialog.pause-menu').open),true,'the pause menu stays open underneath');
 await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('dialog.feedback-dialog[open]'));
 assert.equal(await p.evaluate(()=>document.querySelector('dialog.pause-menu').open),true,'closing the box returns to the pause menu');

 // ------------------------------------------------ the play-data switch
 const eventsBefore=posts(hits,'events').length;
 await p.uncheck('dialog.pause-menu [data-play-data]');
 assert.equal(await p.evaluate(()=>telemetry.enabled),false,'the switch turns play data off at once');
 assert.equal(await p.evaluate(()=>localStorage.getItem('crossfire.playerId')),null,'and removes the stored id');
 assert.equal(await p.evaluate(()=>telemetry.track('mission_start',{hero:'volt'})),false);
 await p.evaluate(()=>telemetry.flush());await p.waitForTimeout(150);assert.equal(posts(hits,'events').length,eventsBefore,'no more events are sent');
 await p.evaluate(()=>document.querySelector('dialog.pause-menu').close());
 await p.reload();await p.waitForFunction(()=>window.ready);
 assert.equal(await p.locator('.feedback-notice').count(),0,'the notice stays gone');assert.equal(await p.evaluate(()=>telemetry.enabled),false,'and the choice survives a reload');
 assert.equal(await p.locator('.feedback-button').count(),1,'feedback itself still works with play data off');

 // ------------------------------------------------ phone-sized screen
 const m=await br.newPage({viewport:{width:390,height:700},hasTouch:true,isMobile:true});await m.goto(`http://localhost:${port}/__t`);await m.waitForFunction(()=>window.ready);
 await m.tap('.feedback-button');await m.waitForSelector('dialog.feedback-dialog[open]');
 const box=await m.locator('.feedback-card').boundingBox();assert(box.x>=0&&box.x+box.width<=390,'the box fits a phone screen');
 assert(await m.locator('[data-feedback-send]').isVisible(),'there is a Send button for touch keyboards');
 if(shots)await m.screenshot({path:path.join(shots,'feedback-phone.png')});

 assert.deepEqual(errs,[],'no page errors');
 console.log('PASS Feedback box: empty endpoint is inert; keys stay in the box; Enter sends hero, level, loadout and difficulty; Escape cancels; extras, cooldown, retry, dialog links and the play-data switch work');
 await br.close();server.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
