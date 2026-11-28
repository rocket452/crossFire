// TITAN-06 boss in Combat Testing: spawns from the enemy preset with its HUD, performs each attack in the live game
// (screenshots of each), trades hits with every Combat Testing hero,
// and is defeated and respawned, with no browser errors. Needs a static server for dist/ on 127.0.0.1:8765.
// Run: node QA/titan-boss-browser.cjs   (screenshots in $QA_SHOTS, default /tmp)
const {chromium}=require('/opt/codex/cua_node/lib/node_modules/playwright-core'),fs=require('fs'),assert=require('assert/strict');
const shots=process.env.QA_SHOTS||'/tmp';
const hook=`window.titanQA={d:()=>testingArena.titan.diagnostics(),force:n=>testingArena.titan.force(n),target:()=>testingArena.getTarget()?.type,
 hud:()=>({hidden:document.querySelector('.boss-health-hud').hidden,name:document.querySelector('.boss-health-hud b').textContent,width:$('robot-health').style.width}),
 cam:(p,l)=>{window.__qaCam=p?{p:new THREE.Vector3(...p),l:new THREE.Vector3(...l)}:null;},
 frame:(side=1,dist=42,height=16)=>{const t=testingArena.titan,c=t.root.position,y=t.root.rotation.y+side*.9;window.__qaCam={p:new THREE.Vector3(c.x+Math.sin(y)*dist,c.y+height,c.z+Math.cos(y)*dist),l:new THREE.Vector3(c.x+Math.sin(t.root.rotation.y)*12,c.y+9,c.z+Math.cos(t.root.rotation.y)*12)};},
 kill:()=>{const t=testingArena.titan;unitDamage.hurt(t.combatUnit,1e6,t.aimPoint(),'chest');}};`;
const patch=src=>src.replace('effectLights?.sync(camera);','if(window.__qaCam){camera.position.copy(window.__qaCam.p);camera.lookAt(window.__qaCam.l);camera.updateMatrixWorld();}effectLights?.sync(camera);')+'\n'+hook;
async function open(browser,query){
 const p=await browser.newPage({viewport:{width:960,height:620}});p.setDefaultTimeout(120000);const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/404|Failed to load resource/.test(m.text()))errors.push(m.text());});
 await p.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:patch(fs.readFileSync('dist/battle.js','utf8'))}));
 await p.goto('http://127.0.0.1:8765/?scene=testing&enemy=titan-06'+query);await p.waitForFunction(()=>window.battleDiagnostics?.().loaded&&window.titanQA);
 return{p,errors};
}
const d=p=>p.evaluate(()=>titanQA.d());
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const summary={};
 try{
  // 1. Each attack in the live game against Violet (a flying CPU hero), with screenshots mid-attack.
  {const {p,errors}=await open(browser,'');
   await p.selectOption('#test-hero','violet');await p.locator('#test-spawn').click();
   await p.waitForFunction(()=>titanQA.d().mode==='active');
   const hud=await p.evaluate(()=>titanQA.hud());assert(!hud.hidden&&hud.name==='TITAN-06','boss HUD shows TITAN-06');
   assert.equal(await p.evaluate(()=>titanQA.target()),'titan','heroes target the Titan');
   const moments={rocketPunch:'d.fist.state==="out"',chestBeam:'d.attack==="chestBeam"&&d.clipTime>1.7',kneelFire:'d.rounds>1',backflip:'d.attack==="backflip"&&d.clipTime>1.5'};
   for(const [name,when] of Object.entries(moments)){
    await p.waitForFunction(()=>['idle','opening'].includes(titanQA.d().state),null,{timeout:90000});
    await p.evaluate(n=>titanQA.force(n),name);await p.evaluate(()=>titanQA.frame(1,46,18));
    await p.waitForFunction(new Function('return (d=>'+when+')(titanQA.d())'),null,{timeout:90000});
    await p.evaluate(()=>titanQA.frame(1,46,18));await p.waitForTimeout(150);
    await p.locator('#viewport').screenshot({path:`${shots}/titan-boss-${name}.png`});
    await p.waitForFunction(n=>titanQA.d().stats[n]>=1&&titanQA.d().state!=='attack',name,{timeout:90000});
   }
   const s=await d(p);for(const n of Object.keys(moments))assert(s.stats[n]>=1,n+' performed');
   summary.attacks={...Object.fromEntries(Object.keys(moments).map(n=>[n,s.stats[n]])),rounds:s.stats.rounds,heroHits:s.stats.heroHits,health:s.health};
   // 2. Defeat and respawn.
   await p.evaluate(()=>{titanQA.cam(null);titanQA.kill();});await p.waitForFunction(()=>titanQA.d().mode==='dead',null,{timeout:60000});
   await p.evaluate(()=>titanQA.frame(1,50,20));await p.waitForTimeout(200);await p.locator('#viewport').screenshot({path:`${shots}/titan-boss-defeated.png`});
   await p.locator('#test-spawn').click();await p.waitForFunction(()=>titanQA.d().mode==='active');
   assert.equal((await d(p)).health,(await d(p)).maxHealth,'respawned at full health');
   assert.deepEqual(errors,[]);await p.close();}
  // 3. A timed fight against every Combat Testing hero (CPU-driven unless a player takes control).
  const heroes=[['volt','&hero=volt'],['ninja','&hero=ninja'],['violet',''],['rift',''],['mochi',''],['prism',''],['ember','']];
  summary.fights={};
  for(const [id,query] of heroes){
   const {p,errors}=await open(browser,query);
   if(!query)await p.selectOption('#test-hero',id);
   await p.locator('#test-spawn').click();await p.waitForFunction(()=>titanQA.d().mode==='active');
   const start=Date.now();await p.waitForFunction(()=>{const d=titanQA.d();return d.stats.attacks>=3||d.mode!=='active';},null,{timeout:150000}).catch(()=>{});
   const s=await d(p);const hits=Object.values(s.stats.heroHits).reduce((a,b)=>a+b,0);
   summary.fights[id]={seconds:Math.round((Date.now()-start)/1000),attacks:s.stats.attacks,heroHits:hits,titanHealth:+(s.health/s.maxHealth).toFixed(3)};
   // Without a player at the controls every hero runs its CPU behaviour: each must trade with the Titan.
   assert(s.stats.attacks>=3,id+': the Titan keeps attacking');
   assert(s.health<s.maxHealth||hits>=1,id+' and the Titan trade hits');
   assert.deepEqual(errors,[],id+': no browser errors');await p.close();
  }
  console.log('PASS TITAN-06 boss in Combat Testing:',JSON.stringify(summary));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
