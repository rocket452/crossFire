// Serve dist on 8765. Step the real transport and camera without waiting for two enemy waves.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const hook=`
window.checkRescue=(skip)=>{
 const tr=evacuationReinforcement,c=evacuationCinematic,h=controlledHero();
 const original=h.root.position.clone(),check=(ok,label)=>{if(!ok)throw Error(label);};
 robot.dead=true;robot.root.visible=false;missionRaiders.bastionReleased=true;
 const dt=1/30;
 for(let i=0;i<500&&tr.phase!=='hover';i++)tr.update(dt);
 check(tr.phase==='hover','transport reached hover');
 tr.elapsed=tr.config.hoverSeconds-dt*.5;
 updateCombat(dt);
 check(c.active&&tr.phase==='drop'&&tr.combatPaused,'camera takes over during drop');
 if(skip)c.finish();
 const beats=[];
 for(let i=0;i<650&&c.active;i++){
  const prev=c.impacts;
  c.update(dt);tr.update(dt);
  if(!c.active)break;
  updateCamera(dt);
  const beat=(condition,name)=>{if(condition&&!beats.includes(name))beats.push(name);};
  beat(c.subject.root.visible,'advance');
  beat(c.shots>0,'fire');
  beat(c.violet.root.visible,'swoop');
  beat(c.shield.visible,'shield');
  beat(c.impacts>0,'impact');
  beat(c.portal.visible,'portal');
  beat(c.rift.root.visible,'rift');
  beat(c.line.textContent.includes('got your back'),'dialogue');
  if(c.impacts>prev)check(c.shield.visible&&c.shield.scale.x>.7,'interception on full shield');
  if(c.portal.visible)check(!c.shield.visible&&!c.bolts.length,'no overlap with portal');
  if(c.elapsed>2&&c.elapsed<3)check(camera.position.distanceTo(h.root.position)<10,'hero approach camera');
 }
 check(!c.active&&!tr.combatPaused&&tr.adapter.enabled,'restored live encounter');
 check(h.root.position.distanceTo(original)<.01,'restored selected hero');
 check(!c.group.visible&&!c.dialog.open&&!c.bolts.length,'cleaned up');
 check(c.violet.enabled&&c.rift.enabled,'reinforcements joined');
 return {beats,shots:c.shots,impacts:c.impacts};
};`;
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  for(const [id,skip] of [['lux',false],['volt',true]]){
   const page=await browser.newPage();
   await page.addInitScript(id=>{
    window.__suspendRender=true;
    sessionStorage.setItem('crossfire.restart',JSON.stringify({href:location.href,id}));
   },id);
   await page.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('dist/battle.js','utf8')+hook}));
   await page.goto('http://127.0.0.1:8765/?scene=mission-1&fpsTest=1',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.battleDiagnostics?.().loaded,null,{timeout:90000});
   const result=await page.evaluate(skip=>window.checkRescue(skip),skip);
   assert.deepEqual(result.beats,skip?[]:['advance','fire','swoop','shield','impact','portal','rift','dialogue']);
   assert.equal(result.shots,result.impacts);
   console.log('PASS',id,result);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
