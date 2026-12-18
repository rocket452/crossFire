// Serve dist on localhost:8781 with private assets. Fixed 60 Hz game steps,
// no GPU submission or RAF scheduling. PROFILE=1 enables V8 sampling.
// Run from repo root with node QA/demo-cpu.cjs. MISSIONS=23 runs only
// missions 2 and 3. BASELINE_DIR can point to a prior dist directory.
// Timings exclude the first 100 ticks. Query counters include warmup.
const {chromium}=require('playwright-core');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
 for(const mission of process.env.MISSIONS||'1234'){
  const id=['','volt','ninja','lux','volt'][mission];
  const p=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await p.addInitScript(id=>{
   let seed=718;
   Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   Element.prototype.requestPointerLock=()=>Promise.resolve();
   sessionStorage.setItem('crossfire.restart',JSON.stringify({href:location.href,id}));
   localStorage.setItem('crossfire.debug',JSON.stringify({unlockAll:true,invincible:true}));
  },id);
  if(process.env.BASELINE_DIR)await p.route(/\/[^/]+\.js(\?.*)?$/,route=>{
   const file=process.env.BASELINE_DIR+'/'+new URL(route.request().url()).pathname.split('/').pop();
   return fs.existsSync(file)?route.fulfill({path:file,contentType:'text/javascript'}):route.continue();
  });
  const source=fs.readFileSync((process.env.BASELINE_DIR||'dist')+'/battle.js','utf8')
   .replaceAll('requestAnimationFrame(animate);','')
   .replace(/if\(cityLighting\)cityLighting.render\(scene,camera,now.*?else renderer.render\(scene,camera\);/,'scene.updateMatrixWorld();');
  assert.ok(source.includes('armorWear.begin(camera);\n  scene.updateMatrixWorld();'));
  await p.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:source+`
   window.ready=()=>loaded&&controlledHero()&&lastMissionStart?.id;
   window.run=n=>{
    const times=[],start=simTime;
    for(let i=0;i<n;i++){
     const t=performance.now();animate(previous+1000/60);times.push(Math.round((performance.now()-t)*100)/100);
    }
    times.sort((a,b)=>a-b);
    return {queries:physics.queryGrid.queries,candidates:physics.queryGrid.candidates,mean:Math.round(times.reduce((a,b)=>a+b)*100/n)/100,p50:times[n>>1],p95:times[Math.floor(.95*n)],units:unitDamage.units.length,seconds:Math.round((simTime-start)*100)/100,hero:controlledHero()?.root.position.toArray()};
   };`}));
  await p.goto((process.env.BASE_URL||'http://127.0.0.1:8781/')+'?scene=mission-'+mission);
  await p.waitForFunction(id=>window.ready?.()===id,id,{timeout:60000});
  if(mission!=='1')await p.keyboard.press('Enter');
  // Let outstanding startup shader and asset work drain before sampling.
  await p.waitForTimeout(2000);
  await p.keyboard.down('w');
  await p.evaluate(()=>run(100));
  await p.keyboard.up('w');
  const c=await p.context().newCDPSession(p);
  if(process.env.PROFILE){await c.send('Profiler.enable');await c.send('Profiler.start');}
  const result=await p.evaluate(()=>run(480));
  console.log(mission,id,JSON.stringify(result));
  if(process.env.PROFILE){
   const {profile}=await c.send('Profiler.stop');
   console.log(profile.nodes.sort((a,b)=>b.hitCount-a.hitCount).slice(0,18).map(({hitCount,callFrame:f})=>hitCount+' '+f.functionName+' '+f.url.split('/').pop().split('?')[0]+':'+(f.lineNumber+1)).join('\n'));
  }
  assert.deepEqual(errors,[]);
  assert.ok(result.seconds>6);
  await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
