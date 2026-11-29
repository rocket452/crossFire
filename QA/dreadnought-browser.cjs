// DREADNOUGHT battleship in Combat Testing: spawns from the enemy preset with its HUD, descends, runs every main
// attack in the live game (screenshots of each) with its turrets firing throughout, launches its drones, trades hits
// with CPU heroes, and is defeated (crash) and respawned, with no browser errors.
// Needs a static server for dist/ on 127.0.0.1:$PORT (default 8765).
// Run: node QA/dreadnought-browser.cjs   (screenshots in $QA_SHOTS, default /tmp)
const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
const shots=process.env.QA_SHOTS||'/tmp',port=process.env.PORT||8765;
const hook=`window.shipQA={d:()=>testingArena.dreadnought.diagnostics(),force:n=>testingArena.dreadnought.force(n),target:()=>testingArena.getTarget()?.type,
 hud:()=>({hidden:document.querySelector('.boss-health-hud').hidden,name:document.querySelector('.boss-health-hud b').textContent}),
 carriers:()=>testingArena.carrierDrones.filter(d=>d.spawned&&d.combatUnit?.alive).length,
 cam:(p,l)=>{window.__qaCam=p?{p:new THREE.Vector3(...p),l:new THREE.Vector3(...l)}:null;},
 frame:(dx=46,dy=-20,dz=40)=>{const c=testingArena.dreadnought.root.position;window.__qaCam={p:new THREE.Vector3(c.x+dx,Math.max(4,c.y+dy),c.z+dz),l:new THREE.Vector3(c.x,c.y-6,c.z)};},
 ready:()=>{testingArena.dreadnought.droneCooldown=0;},
 land:()=>{const s=testingArena.dreadnought;s.root.position.y=s.introTo+1;s.state.t=s.state.duration;},
 volt:()=>{const m=runner.motion;return{mode:m.mode,y:+m.position.y.toFixed(2),onDeck:testingArena.dreadnought.decks.includes(m.support),pos:[m.position.x,m.position.z].map(v=>+v.toFixed(1))};},
 dropVolt:()=>{runner.enter();const d=testingArena.dreadnought,p=d.ship.point([1,1.25,5]);Object.assign(runner.motion.position,{x:p.x,y:p.y+1.2,z:p.z});runner.motion.velocity={x:0,y:0,z:0};runner.motion.mode='air';runner.motion.support=null;},
 deckGun:()=>testingArena.dreadnought.stats.gatlingShots,
 kill:()=>{const t=testingArena.dreadnought;unitDamage.hurt(t.combatUnit,1e7,t.aimPoint(),'bridge');}};`;
const patch=src=>src.replace('effectLights?.sync(camera);','if(window.__qaCam){camera.position.copy(window.__qaCam.p);camera.lookAt(window.__qaCam.l);camera.updateMatrixWorld();}effectLights?.sync(camera);')+'\n'+hook;
async function open(browser,query){
 const p=await browser.newPage({viewport:{width:960,height:620}});p.setDefaultTimeout(150000);const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/404|Failed to load resource/.test(m.text()))errors.push(m.text());});
 await p.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:patch(fs.readFileSync('dist/battle.js','utf8'))}));
 await p.goto('http://127.0.0.1:'+port+'/?scene=testing&enemy=dreadnought'+query);await p.waitForFunction(()=>window.battleDiagnostics?.().loaded&&window.shipQA);
 return{p,errors};
}
const d=p=>p.evaluate(()=>shipQA.d());
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const summary={};
 try{
  // 1. Descent, then each main attack against Violet (a flying CPU hero), with screenshots mid-attack.
  {const {p,errors}=await open(browser,'');
   await p.selectOption('#test-hero','violet');await p.locator('#test-spawn').click();
   await p.waitForFunction(()=>shipQA.d().state==='intro');
   const hud=await p.evaluate(()=>shipQA.hud());assert(!hud.hidden&&hud.name==='DREADNOUGHT','boss HUD shows DREADNOUGHT');
   assert.equal(await p.evaluate(()=>shipQA.target()),'dreadnought','heroes target the battleship');
   const high=(await d(p)).altitude;assert(high>100,'descends from high in the sky ('+high+' m)');
   await p.evaluate(()=>shipQA.frame(60,-30,60));await p.waitForTimeout(400);await p.locator('#viewport').screenshot({path:`${shots}/dreadnought-descent.png`});
   await p.waitForFunction(()=>shipQA.d().state!=='intro',null,{timeout:150000});
   const moments={missiles:'d.missiles>=3',cannon:'d.phase==="fire"',drones:'d.bay>.9'};
   for(const [name,when] of Object.entries(moments)){
    await p.waitForFunction(()=>['idle','opening'].includes(shipQA.d().state),null,{timeout:120000});
    await p.evaluate(n=>{if(n==='drones')shipQA.ready();shipQA.force(n);},name);
    await p.waitForFunction(new Function('return (d=>'+when+')(shipQA.d())'),null,{timeout:120000});
    await p.evaluate(()=>shipQA.frame());await p.waitForTimeout(150);
    await p.locator('#viewport').screenshot({path:`${shots}/dreadnought-${name}.png`});
    await p.waitForFunction(()=>shipQA.d().state!=='attack',null,{timeout:120000});
   }
   const s=await d(p);
   for(const [n,k] of [['missiles','missileVolleys'],['cannon','cannon'],['drones','launches']])assert(s.stats[k]>=1,n+' performed');
   assert(s.stats.turretShots>=3,'turrets fire throughout: '+s.stats.turretShots);
   assert(s.stats.dronesLaunched>=1&&await p.evaluate(()=>shipQA.carriers())>=1,'drones launched from the hangar');
   summary.attacks={missiles:s.stats.missiles,cannon:s.stats.cannon,drones:s.stats.dronesLaunched,turretShots:s.stats.turretShots,heroHits:s.stats.heroHits,health:s.health};
   // 2. Defeat (it falls and crashes) and respawn.
   await p.evaluate(()=>{shipQA.frame(80,-10,80);shipQA.kill();});
   assert.equal((await d(p)).mode,'dying');
   await p.waitForFunction(()=>shipQA.d().mode==='dead',null,{timeout:90000});
   await p.evaluate(()=>shipQA.frame(70,10,70));await p.waitForTimeout(200);await p.locator('#viewport').screenshot({path:`${shots}/dreadnought-crashed.png`});
   await p.locator('#test-spawn').click();await p.waitForFunction(()=>shipQA.d().state==='intro');
   assert.equal((await d(p)).health,(await d(p)).maxHealth,'respawned at full health');
   assert.deepEqual(errors,[]);await p.close();}
  // 3. Volt (player-controlled) dropped onto the foredeck lands on it, rides it, and the deck guns knock him off.
  {const {p,errors}=await open(browser,'&hero=volt');
   await p.locator('#test-spawn').click();await p.waitForFunction(()=>shipQA.d().state==='intro');await p.evaluate(()=>shipQA.land());
   await p.waitForFunction(()=>shipQA.d().state!=='intro');await p.evaluate(()=>shipQA.dropVolt());
   await p.waitForFunction(()=>shipQA.volt().onDeck,null,{timeout:60000});const landed=await p.evaluate(()=>shipQA.volt());
   assert(landed.mode==='ground'&&landed.y>40,'Volt stands on the deck at '+landed.y+' m');
   await p.evaluate(()=>shipQA.frame(30,12,30));await p.waitForTimeout(300);await p.locator('#viewport').screenshot({path:`${shots}/dreadnought-deck.png`});
   await p.waitForFunction(()=>shipQA.deckGun()>3,null,{timeout:60000});
   await p.waitForFunction(()=>!shipQA.volt().onDeck,null,{timeout:60000});
   summary.deck={landedAt:landed.y,gatlingRounds:await p.evaluate(()=>shipQA.deckGun()),after:await p.evaluate(()=>shipQA.volt())};
   assert.deepEqual(errors,[]);await p.close();}
  // 4. Timed fights against CPU heroes: each trades hits with the battleship.
  summary.fights={};
  for(const [id,query] of [['volt','&hero=volt'],['ninja','&hero=ninja'],['violet','']]){
   const {p,errors}=await open(browser,query);
   if(!query)await p.selectOption('#test-hero',id);
   await p.locator('#test-spawn').click();await p.waitForFunction(()=>shipQA.d().state==='intro');
   await p.evaluate(()=>shipQA.land());
   await p.waitForFunction(()=>{const d=shipQA.d();return d.stats.attacks>=2&&d.stats.turretShots>=6||d.mode!=='active';},null,{timeout:180000}).catch(()=>{});
   const s=await d(p),hits=Object.values(s.stats.heroHits).reduce((a,b)=>a+b,0);
   summary.fights[id]={attacks:s.stats.attacks,turretShots:s.stats.turretShots,heroHits:hits,health:+(s.health/s.maxHealth).toFixed(3)};
   assert(s.stats.attacks>=2,id+': the battleship keeps attacking');
   assert(s.health<s.maxHealth||hits>=1,id+' and the battleship trade hits');
   assert.deepEqual(errors,[]);await p.close();
  }
  console.log('PASS DREADNOUGHT browser:',JSON.stringify(summary));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
