// Run with dist served on port 8765.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:810}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/quick.html',r=>r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset=utf-8><link rel=stylesheet href="battle.css"><link rel=stylesheet href="loadout.css">
   <script type="module">
   import {LoadoutStore,setDebug} from './loadout-store.js';
   import {LoadoutScreen} from './loadout-ui.js';
   setDebug('unlockAll',false);
   window.deploys=[];window.lo=new LoadoutScreen({store:new LoadoutStore(),mission:2,inputMode:{desktop:true},onDeploy:(hero,d)=>deploys.push([hero,d])});
   window.openKit=(id,n,points)=>{
    lo.close();const s=new LoadoutStore();s.data=LoadoutStore.empty();s.completeMission(n);s.awardPoints(points);s.save();
    lo.mission=n%4+1;lo.open(id);
   };
   openKit('volt',1,8000);
   </script>`}));
  await p.goto('http://127.0.0.1:8765/quick.html');await p.waitForSelector('[data-choice]');
  const click=sel=>p.locator(sel).first().click();
  const open=(h,n,pts=4000)=>p.evaluate(a=>openKit(...a),[h,n,pts]);
  const shot=async name=>{await p.waitForTimeout(220);await p.screenshot({path:'/tmp/loadout-'+name+'.png'});};
  const title=()=>p.locator('#loadout-title').innerText();
  await shot('volt');assert.equal(await title(),'Lightning Bolts');
  await click('[data-move="1"]');assert(await p.locator('[data-choice=magazine]').isVisible());
  await click('[data-choice=magazine]');await click('[data-quick-skip]');
  assert.equal(await p.evaluate(()=>lo.store.points),8000);
  assert.equal(await p.evaluate(()=>deploys[0][1].variants['lightning-beam']),'focused-conduction');
  await p.evaluate(()=>lo.open('volt'));
  await click('[data-choice=chain-conduction]');await click('[data-choice=chain-conduction]');
  assert.equal(await p.evaluate(()=>lo.store.points),4000);
  await click('[data-deploy]');assert.equal(await p.evaluate(()=>deploys[1][1].variants['lightning-beam']),'chain-conduction');
  await p.evaluate(()=>lo.open('volt'));assert.equal(await p.locator('[aria-pressed=true]').getAttribute('data-choice'),'chain-conduction');
  await open('ninja',2);assert.equal(await title(),'Shadow Strike');await shot('kage');
  await click('[data-full]');assert.equal(await p.locator('[data-tab]').count(),4);
  await click('[data-back]');assert.equal(await title(),'Shadow Strike');
  await open('ninja',3);assert.equal(await title(),'Slash');
  await open('lux',3);assert.equal(await title(),'Sunfall');await shot('lux');
  await open('lux',4);assert.equal(await title(),'Choose a passive');
  await click('[data-choice]');await click('[data-choice]');await click('[data-deploy]');
  assert.equal(await p.evaluate(()=>deploys[2][1].passives.length),1);
  await p.evaluate(()=>lo.open('lux'));assert.equal(await title(),'Ready to deploy');await shot('ready');
  await click('[data-full]');await click('[data-tab=passive]');await click('[data-deploy]');
  assert.equal(await p.evaluate(()=>deploys.length),4);
  await p.setViewportSize({width:390,height:844});await open('volt',1);await shot('phone');
  for(const selector of ['[data-full]','[data-deploy]','[data-quick-skip]','.ql-note']){
   const b=await p.locator(selector).boundingBox();assert(b&&b.x>=0&&b.x+b.width<=391&&b.y>=0&&b.y+b.height<=845,selector);
  }
  assert.deepEqual(errors,[]);console.log('PASS quick picks, pagination, no-spend skip, auto-equip, passive, persistence, full builder, ready state, mobile');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
