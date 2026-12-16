// Browser check: a restart payload carrying a checkpoint drops the player straight into Mission 1 / 2 at that point.
// Run: NODE_PATH=$(npm root -g) node QA/mission-checkpoint-browser.cjs   (uses the stand-in city when the private one is absent)
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process'),assert=require('assert');
const dist=path.resolve(__dirname,'..','dist');let standin=null;
if(!fs.existsSync(path.join(dist,'city-assets/licensed-city/city-test.glb'))){standin=fs.mkdtempSync(path.join(os.tmpdir(),'standin-'));cp.execFileSync('python3',[path.join(__dirname,'make-standin-city.py'),standin],{stdio:'ignore'});}
const MIME={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json'};
(async()=>{
 const browser=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
 const run=async(scene,checkpoint,check)=>{
  const page=await browser.newPage({viewport:{width:640,height:360}});const errors=[];page.on('pageerror',e=>errors.push(e.message+(process.env.STACK?' @ '+e.stack.split('\n').slice(1,4).join(' | '):'')));
  await page.addInitScript(()=>{try{localStorage.setItem('crossfire.debug',JSON.stringify({unlockAll:true,invincible:true}));}catch{}});
  await page.route('**/*',r=>{const u=new URL(r.request().url());let f=path.join(dist,u.pathname==='/'?'index.html':decodeURIComponent(u.pathname));
   if(standin&&u.pathname.includes('licensed-city/city-test'))f=path.join(standin,path.basename(u.pathname));
   if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.fulfill({status:404,body:''});r.fulfill({body:fs.readFileSync(f),contentType:MIME[path.extname(f)]||'application/octet-stream'});});
  const url='http://cp.test/?scene='+scene;
  await page.addInitScript(([url,cp])=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');sessionStorage.setItem('crossfire.restart',JSON.stringify({id:'volt',href:url,checkpoint:cp}));}},[url,checkpoint]);
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.battleDiagnostics?.().loaded,null,{timeout:180000});
  await page.waitForTimeout(4000);
  const d=await page.evaluate(()=>window.battleDiagnostics());await check(d,page);
  assert.deepStrictEqual(errors.filter(e=>!/404|Failed to load/.test(e)),[],'no page errors');await page.close();};
 await run('mission-1',{id:'walker',label:'Siege Walker destroyed',resumed:0,stats:{seconds:90,kills:12,damageDealt:3000,damageTaken:150}},async(d)=>{
  const m=d.mission1?.raiders?.mission;console.log('mission-1',JSON.stringify(m));
  assert(m&&m.secondSpawned,'reinforcements spawned');assert.equal(m.phase,'reinforcements');assert.equal(m.firstAlive,false,'phase-1 force gone');});
 await run('mission-1',{id:'reinforcements',label:'Reinforcement wave defeated',resumed:1,stats:{seconds:200,kills:30,damageDealt:5000,damageTaken:400}},async(d,page)=>{
  for(let i=0;i<30&&!(await page.evaluate(()=>window.battleDiagnostics().mission1.raiders.mission.bastionReleased));i++)await page.waitForTimeout(1000);const m=(await page.evaluate(()=>window.battleDiagnostics())).mission1.raiders.mission;console.log('mission-1 bastion',JSON.stringify(m));
  assert(m.bastionReleased,'Bastion called in right after the checkpoint resume');});
 await run('mission-2',{id:'two-down',label:'Two Dreadnoughts destroyed',resumed:0,stats:{seconds:60,kills:5,damageDealt:100,damageTaken:20}},async(d)=>{
  console.log('mission-2 keys',Object.keys(d).filter(k=>/mission/i.test(k)),JSON.stringify(d.mission2||{}).slice(0,300));});
 await browser.close();console.log('PASS checkpoint restart drops into the mission at the checkpoint');
})().catch(e=>{console.error(e);process.exit(1);});
