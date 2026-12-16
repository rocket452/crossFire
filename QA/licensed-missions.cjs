// Private-build integration check. Load through the game's restart path,
// render real frames and drive each controller through its victory path.
// Accelerate mission timers and simulate enemy defeats to isolate triggers.
// No code is injected into the shipped build.
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const dist=path.resolve(__dirname,'../dist');

function progressMission(){
 const m=missionRaiders, phases=[];
 let time=simTime;
 const note=()=>{let p=m.result||(m.ended?m.phase:m.stage)||m.phase;if(p!==phases.at(-1))phases.push(p)};
 function until(goal,limit=45){
  note();
  for(let n=0;n<limit*20&&!goal();n++){time+=.05;m.update(.05,time);note()}
  if(!goal())throw Error('Did not reach '+goal+' after '+phases.join(', '));
 }
 const disable=o=>{if(o.combatUnit){o.combatUnit.alive=false;o.combatUnit.health=0;}};
 if(mission4Mode){
  until(()=>m.stage==='defend');m.nextPack=m.nextSkitter=0;
  until(()=>m.packs>0&&m.skitterSpawns>0);m.defendLeft=.15;
  until(()=>m.stage==='fight');if(m.titans.length!==4)throw Error('Titan count');
  for(const titan of m.titans)titan.destroy();
  until(()=>m.ended);
 }else if(mission3Mode){
  if(!m.pyro.model.textured?.body.visible)throw Error('Mission 3 fell back to procedural Pyroclast');
  until(()=>m.phase==='battle');
  m.pyro.combatUnit.health=m.pyro.combatUnit.maxHealth*.47;
  until(()=>m.phase==='eruption');
  until(()=>m.phase==='battle');
  m.pyro.destroy();until(()=>m.result);
 }else if(mission2Mode){
  until(()=>m.ships.every(s=>s.engaged));
  if(m.ships.length!==4)throw Error('Fleet size');
  until(()=>m.phase==='battle',70);
  for(const s of m.ships)s.ship.destroy();
  for(const d of m.carrierDrones)disable(d);
  until(()=>m.result);
 }else{
  for(const a of [m.options.walker,...m.bruisers.members,...m.flightDrones])disable(a);
  until(()=>m.secondSpawned);
  for(const a of [m.ronin,...m.reinforcements.members,...m.reinforcementDrones,...m.skitters])disable(a);
  until(()=>m.bastionReleased);
  const a=evacuationReinforcement.adapter;
  a.reset(true);a.boss.defeat();until(()=>m.result);
 }
 return {phases,won:m.result==='victory'||m.phase==='won'};
};

const hook=`
window.testVictory=${progressMission.toString()};
window.enterDesktop=()=>setGameFullscreen(true);
// Read the WebGL canvas before the compositor discards the drawing buffer.
// The HUD can still be visible when a late resize has erased the scene.
window.checkCanvas=()=>{
 const probe=document.createElement('canvas');
 probe.width=48;probe.height=27;
 const ctx=probe.getContext('2d');
 ctx.drawImage(renderer.domElement,0,0,probe.width,probe.height);
 return new Set(new Uint32Array(ctx.getImageData(0,0,probe.width,probe.height).data.buffer)).size;
};
window.missionState=()=>({
 loaded,hero:lastMissionStart?.id,simTime,units:unitDamage?.units?.length,
 city:!!assetCity,player:!!controlledHero(),calls:renderer.info.render.calls,
 desktop:inputMode.desktop,width:renderer.domElement.width,height:renderer.domElement.height,
 triangles:renderer.info.render.triangles
});`;

async function run(browser,id,hero){
 const page=await browser.newPage({viewport:{width:1920,height:1080}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{
  if(m.type()==='error'&&!m.text().startsWith('Failed to load resource'))errors.push(m.text().slice(0,300));
 });
 await page.addInitScript(hero=>{
  window.__suspendRender=true;
  sessionStorage.setItem('crossfire.restart',JSON.stringify({href:location.href,id:hero}));
 },hero);
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!=='http://mission.test')return r.fulfill({status:204,body:''});
  const f=path.join(dist,u.pathname==='/'?'index.html':u.pathname);
  if(!fs.existsSync(f)){
   if(f.endsWith('.glb')||f.endsWith('.js')||f.endsWith('.webp'))errors.push('Missing '+u.pathname);
   return r.fulfill({status:404,body:''});
  }
  if(f.endsWith('/battle.js'))return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(f,'utf8')+hook});
  return r.fulfill({path:f});
 });
 try{
  await page.goto('http://mission.test/?fpsTest=1&scene=mission-'+id,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.missionState?.().loaded||document.body.innerText.includes('could not load'),null,{timeout:90000});
  const start=await page.evaluate(()=>window.missionState());
  assert.equal(start.hero,hero,errors.join(' '));
  assert.ok(start.city&&start.player&&start.desktop);
  await page.evaluate(()=>window.enterDesktop());
  await page.waitForFunction(()=>document.querySelector('.viewer').classList.contains('game-viewport-expanded')&&document.querySelector('canvas').width>0);
  await page.evaluate(()=>{window.__suspendRender=false;});
  await page.waitForFunction(()=>{
   if(window.missionState().simTime<.28)return false;
   window.sceneColors=window.checkCanvas();
   window.__suspendRender=true;
   return true;
  },null,{timeout:240000});
  assert.ok(await page.evaluate(()=>window.sceneColors>16),'Empty or flat WebGL frame');
  const scene=await page.evaluate(()=>window.missionState());
  assert.ok(scene.calls>0&&scene.triangles>0&&scene.units>0);
  if(process.env.MISSION_SHOTS)await page.screenshot({path:path.join(process.env.MISSION_SHOTS,'mission-'+id+'.png')});
  const result=await page.evaluate(()=>window.testVictory());
  assert.ok(result.won);
  assert.deepEqual(errors,[]);
  console.log('PASS',id,hero,scene.units,'units',scene.width+'x'+scene.height,scene.calls,'calls',scene.triangles,'triangles',result.phases.join(' > '));
 }finally{await page.close();}
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const [id,hero] of [[1,'volt'],[2,'ninja'],[3,'lux'],[4,'vampire']])if(!process.argv[2]||process.argv.slice(2).includes(String(id)))await run(browser,id,hero);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
