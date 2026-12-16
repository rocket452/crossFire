// Serve only local build files. The event test runs without a private build.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dist=path.resolve(__dirname,'../dist');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
  args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const file=new URL(route.request().url()).pathname;
   if(file==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html>
    <script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>
    <button id="outside">Jump</button><dialog><button id="go"><span>Play</span></button>
    <button data-back>Back</button><div class="loadout-screen"><button data-deploy>Deploy</button></div></dialog>`});
   if(file.startsWith('/audio/')||!fs.existsSync(path.join(dist,file)))return route.fulfill({status:404,body:''});
   return route.fulfill({path:path.join(dist,file)});
  });
  await page.goto('http://audio.test/');
  await page.evaluate(async()=>{
   const {installMenuFeedback}=await import('/feedback-sounds.js');
   const {sfx}=await import('/sfx.js?v=feedback2');
   sfx.unlock();await sfx.ctx.resume();
   for(const name of ['helicopterRotor','dreadnoughtEngine','droneEngine']){
    const buf=await sfx.clip(name,0);
    if(!buf||!buf.duration)throw Error('Missing engine fallback '+name);
   }
   sfx.setWorldMuted(true);
   if(sfx.play('footstep')||!sfx.play('uiConfirm',{ui:true}))throw Error('World mute');
   sfx.setMuted(true);
   if(sfx.play('uiBack',{ui:true}))throw Error('Global mute');
   window.calls=[];
   sfx.play=(name,opts)=>calls.push({name,...opts});
   installMenuFeedback(document,sfx);
   document.querySelector('dialog').showModal();
  });
  await page.locator('#go span').hover();
  await page.locator('#go span').hover({position:{x:1,y:1}});
  await page.locator('#go').click();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await page.locator('#outside').click();
  const actions=await page.evaluate(()=>calls);
  assert.deepEqual(actions.map(x=>x.name),['uiFocus','uiConfirm','uiFocus','uiBack','uiFocus','uiBack']);
  assert.ok(actions.every(x=>x.ui&&!x.at));
  const results=await page.evaluate(async()=>{
   const {MissionReport,scoreMission}=await import('/mission-report.js');
   const {MissionHeroHealth}=await import('/mission-hero-health.js');
   calls.length=0;
   const report=new MissionReport(),r=scoreMission({seconds:45,kills:2,damageDealt:100,damageTaken:0});
   report.show(r);report.hide();
   report.show({...r,defeat:{penalty:.75,kept:1,lost:3}});report.hide();
   const screen=document.createElement('div');screen.hidden=true;screen.innerHTML='<h2></h2><p></p>';
   for(let i=0;i<2;i++)MissionHeroHealth.prototype.showScreen.call({screen});
   return calls;
  });
  assert.deepEqual(results.map(x=>x.name),['missionVictory','missionDefeat','missionDefeat']);
  assert.ok(results.every(x=>x.priority&&!x.at));
  const held=await page.evaluate(async()=>{
   const {HoldSound}=await import('/hold-sound.js?v=feedback2');
   calls.length=0;
   const charge=new HoldSound('/audio/missing.wav',{fallback:'heldCharge',at:{x:1,y:2,z:3}});
   charge.hold(true);
   await new Promise(resolve=>charge.audio.addEventListener('error',resolve,{once:true}));
   charge.hold(true);charge.hold(false);charge.hold(true);charge.hold(false);
   const released=new HoldSound('/audio/late.wav',{fallback:'heldCharge'});
   released.hold(true);released.hold(false);
   await new Promise(resolve=>released.audio.addEventListener('error',resolve,{once:true}));
   return calls;
  });
  assert.deepEqual(held.map(c=>c.name),['heldCharge','heldCharge']);
  assert.ok(held.every(c=>c.at.x===1));
  assert.deepEqual(errors,[]);
  console.log('PASS menu interactions, mute policies, engine decoding and report transitions');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
