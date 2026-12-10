// Mission performance profile: plays Mission 1 / Mission 2 headless and reports where frame time goes.
//
// Headless Chromium renders in software (SwiftShader), so FPS and GPU time mean nothing here. This measures what does not
// depend on the GPU: JS time per top-level frame stage (combat/AI, physics, effects, camera/UI, render submission), a V8
// CPU profile of the hottest functions, and the deterministic render load (draw calls, triangles, shadow-casting lights,
// lights, programs, geometries, textures, scene object counts). Without the private city kit the stand-in city is used.
//
// Run: node QA/mission-perf-profile.cjs [--scenes mission-1,mission-2] [--hero volt] [--warm 20] [--secs 30] [--out file.json]
// More: --perf all|<ids> (performance trade-off switches), --gfx on|off|<ids> (graphics upgrades), --viewport 640x360, --dist <dir> (profile another build, e.g. an export of HEAD), --raw <dir> (save .cpuprofile),
// --shots <dir> (screenshots), --eval <file> / --evalstart <file> (page-side probe run after measuring / right after deploy).
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1];};
const scenes=arg('scenes','mission-1,mission-2').split(','),hero=arg('hero','volt'),warm=+arg('warm',20),secs=+arg('secs',30),outFile=arg('out',null);
const dist=path.resolve(arg('dist',path.join(__dirname,'..','dist')));
let standin=null;
if(!fs.existsSync(path.join(dist,'city-assets/licensed-city/city-test.glb'))){
 standin=fs.mkdtempSync(path.join(os.tmpdir(),'standin-'));
 cp.execFileSync('python3',[path.join(__dirname,'make-standin-city.py'),standin],{stdio:'ignore'});
}
const MIME={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.mjs':'text/javascript'};
// Appended to battle.js (module scope): time each top-level stage of animate() by rebinding the module's functions.
const HOOK=`
;(()=>{const st=window.__stage={},acc=(k,ms)=>{st[k]=(st[k]||0)+ms;};
 const wrapFn=(get,set,label)=>{const f=get();if(typeof f!=='function')return;set(function(...a){const t=performance.now();try{return f.apply(this,a);}finally{acc(label,performance.now()-t);}});};
 const wrapM=(o,k,label)=>{if(!o||typeof o[k]!=='function')return;const f=o[k];o[k]=function(...a){const t=performance.now();try{return f.apply(this,a);}finally{acc(label,performance.now()-t);}};};
 wrapFn(()=>updateCombat,v=>updateCombat=v,'combat');wrapFn(()=>updateEffects,v=>updateEffects=v,'effects');wrapFn(()=>refreshUnitShapes,v=>refreshUnitShapes=v,'unitShapes');
 wrapFn(()=>updateCamera,v=>updateCamera=v,'camera');wrapFn(()=>updateHeroMinimap,v=>updateHeroMinimap=v,'minimap');wrapFn(()=>updateActorSilhouettes,v=>updateActorSilhouettes=v,'silhouettes');
 wrapFn(()=>updateStats,v=>updateStats=v,'stats');wrapFn(()=>syncChunk,v=>syncChunk=v,'syncChunk');
 wrapM(sfx,'update','sfx');
 window.__g={renderer,scene,camera,get physics(){return physics;},get cityLighting(){return cityLighting;},get effectLights(){return effectLights;},get shadowFocus(){return shadowFocus;},get unitDamage(){return unitDamage;},controlledHero:()=>controlledHero(),
  wrapLate(){wrapM(physics,'step','physics');wrapM(cityLighting,'render','render');if(!cityLighting)wrapM(renderer,'render','render');wrapM(shadowFocus,'update','shadowFocus');wrapM(effectLights,'sync','effectLights');
   wrapM(robot,'update','walkerAI');wrapM(missionRaiders,'update','missionRaiders');wrapM(activeRaiders?.(),'update','raiders');
   for(const [o,l] of [[runner,'hero:volt'],[ninja,'hero:ninja'],[lux,'hero:lux'],[vampire,'hero:vampire']])wrapM(o,'update',l);}};
})();`;
let res0=null;
async function profile(browser,sceneName){res0=null;
 const log=m=>process.stderr.write(`[${sceneName} ${((Date.now()-T0)/1000).toFixed(0)}s] ${m}\n`),T0=Date.now();
 const vp=arg('viewport','640x360').split('x').map(Number);const page=await browser.newPage({viewport:{width:vp[0],height:vp[1]}});const errors=[];
 page.on('pageerror',e=>{errors.push(e.message.slice(0,200));process.stderr.write('PAGEERROR '+e.message.slice(0,300)+'\n');});page.on('console',m=>{if(m.type()==='error')process.stderr.write('CONSOLE '+m.text().slice(0,200)+'\n');});page.setDefaultTimeout(180000);
 await page.addInitScript(()=>{try{localStorage.setItem('crossfire.debug',JSON.stringify({unlockAll:true,invincible:true}));}catch{}});
 // --perf all | --perf shadows,bloom,... turns on performance trade-off switches (dist/perf-tradeoffs.js) before the page loads.
 const perf=arg('perf',''),perfIds=['shadows','bloom','signLights','unitLod','debris','dreadnoughtFx','pixelRatio','fewerUnits','viewDistance'];
 await page.addInitScript(on=>{try{localStorage.setItem('crossfire.perfTradeoffs',JSON.stringify(on));}catch{}},Object.fromEntries(perfIds.map(id=>[id,perf==='all'||perf.split(',').includes(id)])));
 // --gfx on|off|<ids> sets the graphics upgrade switches (dist/graphics-upgrades.js); default leaves them as saved (on).
 const gfx=arg('gfx',null),gfxIds=['antialias','reflections','sharpShadows'];
 if(gfx)await page.addInitScript(on=>{try{localStorage.setItem('crossfire.graphics',JSON.stringify(on));}catch{}},Object.fromEntries(gfxIds.map(id=>[id,gfx==='on'||gfx.split(',').includes(id)])));
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());let f=path.join(dist,u.pathname==='/'?'index.html':decodeURIComponent(u.pathname));
  if(standin&&u.pathname.includes('licensed-city/city-test'))f=path.join(standin,path.basename(u.pathname));
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.fulfill({status:404,body:''});
  let body=fs.readFileSync(f);if(u.pathname.endsWith('/battle.js'))body=body.toString()+HOOK;
  r.fulfill({body,contentType:MIME[path.extname(f)]||'application/octet-stream'});});
 log('goto');await page.goto('http://perf.test/?scene='+sceneName,{waitUntil:'domcontentloaded'});log('loading');
 await page.waitForFunction(()=>window.battleDiagnostics?.().loaded,null,{timeout:180000});
 log('loaded');
 // Title → mission list → mission → hero → (loadout deploy | tutorial start).
 const click=async sel=>{const l=page.locator(sel).first();if(await l.count()&&await l.isVisible().catch(()=>false)){await l.click();return true;}return false;};
 await page.locator('dialog.defense-title[open] [data-title-start]').waitFor({state:'visible',timeout:20000}).catch(()=>{});
 await click('dialog.defense-title[open] [data-title-start]');await page.waitForTimeout(500);
 const missionId=sceneName==='mission-2'?'dreadnought-fleet':sceneName==='mission-3'?'inferno':'city-battle';
 await click(`dialog.evac-briefing[open] [data-mission="${missionId}"]`);await page.waitForTimeout(300);
 await click('dialog.evac-briefing[open] [data-next]');await page.waitForTimeout(300);
 await click(`dialog.evac-briefing[open] [data-hero="${hero}"]`);await page.waitForTimeout(800);
 if(!await click('dialog.evac-briefing[open] [data-start]')){
  // Loadout builder: fill and advance until Deploy is enabled.
  for(let i=0;i<30;i++){
   if(await click('dialog.loadout-screen[open] [data-deploy]:not([disabled])'))break;
   if(await click('dialog.loadout-screen[open] [data-next]:not([disabled])')){await page.waitForTimeout(250);continue;}
   for(const sel of ['[data-basic]:not(.is-selected):not([disabled])','[data-ultimate]:not(.is-selected):not([disabled])','[data-passive]:not(.is-selected):not([disabled])','[data-random-passive]:not([disabled])'])
    if(await click('dialog.loadout-screen[open] '+sel)){await page.waitForTimeout(150);break;}
  }
 }
 await page.waitForTimeout(1000);
 const started=await page.evaluate(()=>!document.querySelector('dialog[open]'));
 log('started='+started+' dialogs='+await page.evaluate(()=>[...document.querySelectorAll('dialog[open]')].map(d=>d.className).join(',')));
 await page.evaluate(()=>window.__g.wrapLate());
 if(arg('evalstart'))res0=await page.evaluate(fs.readFileSync(arg('evalstart'),'utf8'));
 // Warm up (loading spikes, first shader compiles), then measure.
 await page.waitForTimeout(warm*1000);
 const cdp=await page.context().newCDPSession(page);await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:200});
 const programsBefore=await page.evaluate(()=>window.__g.renderer.info.programs.length);
 await page.evaluate(()=>{for(const k in window.__stage)delete window.__stage[k];});
 await cdp.send('Profiler.start');log('measuring');
 const res=await page.evaluate(secs=>new Promise(done=>{
  const g=window.__g,R=g.renderer,raf=window.requestAnimationFrame.bind(window),frame=[];let frames=0,peak={calls:0,tris:0};const t0=performance.now();
  const origRaf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>raf(t=>{const a=performance.now();fn(t);frame.push(performance.now()-a);});
  function tick(now){frames++;const i=R.info.render;peak.calls=Math.max(peak.calls,i.calls);peak.tris=Math.max(peak.tris,i.triangles);
   if(now-t0<secs*1000)return raf(tick);
   window.requestAnimationFrame=origRaf;
   const s=[...frame].sort((a,b)=>a-b),st={};for(const [k,v] of Object.entries(window.__stage))st[k]=+(v/frame.length).toFixed(2);
   let meshes=0,visibleMeshes=0,instanced=0,instances=0,skinned=0,lights=0,shadowLights=0,points=0,sprites=0,lines=0,transparent=0,objects=0,matSet=new Set(),shadowCasters=0,pointLights=0,spotLights=0;const shadowMaps=[];
   g.scene.traverse(o=>{objects++;if(o.isMesh){meshes++;if(o.visible)visibleMeshes++;if(o.isInstancedMesh){instanced++;instances+=o.count;}if(o.isSkinnedMesh)skinned++;if(o.castShadow)shadowCasters++;
     for(const m of [].concat(o.material||[])){matSet.add(m);if(m.transparent)transparent++;}}
    if(o.isPoints)points++;if(o.isSprite)sprites++;if(o.isLine)lines++;
    if(o.isLight){lights++;if(o.isPointLight&&o.visible)pointLights++;if(o.isSpotLight&&o.visible)spotLights++;if(o.castShadow&&o.visible){shadowLights++;shadowMaps.push(o.type+' '+o.shadow.mapSize.x+'x'+o.shadow.mapSize.y);}}});
   done({frames,fps:+(frames/secs).toFixed(1),jsMedian:+s[s.length>>1].toFixed(2),jsMean:+(s.reduce((a,b)=>a+b,0)/s.length).toFixed(2),jsP95:+s[Math.floor(s.length*.95)].toFixed(2),
    stages:st,calls:peak.calls,tris:peak.tris,lastCalls:R.info.render.calls,programs:R.info.programs.length,geometries:R.info.memory.geometries,textures:R.info.memory.textures,
    pixelRatio:R.getPixelRatio(),size:[R.domElement.width,R.domElement.height],shadowMap:{enabled:R.shadowMap.enabled,type:R.shadowMap.type,autoUpdate:R.shadowMap.autoUpdate},
    scene:{objects,meshes,visibleMeshes,instanced,instances,skinned,materials:matSet.size,transparent,points,sprites,lines,lights,pointLights,spotLights,shadowLights,shadowMaps,shadowCasters},
    physics:{bodies:g.physics?.world?.bodies?.length,dynamic:g.physics?.dynamic?.length??g.physics?.dynamic?.size,chunks:g.physics?.chunks?.length},units:g.unitDamage?.units?.length,
    diag:(()=>{try{const d=window.battleDiagnostics();return{phase:d.mission?.phase??d.phase,stage:d.mission?.stage};}catch{return null;}})()});}
  raf(tick);}),secs);
 log('measured '+res.frames+' frames');const {profile:prof}=await cdp.send('Profiler.stop');
 // Aggregate self time by function+file.
 const byId=new Map(prof.nodes.map(n=>[n.id,n]));const self=new Map();const dt=prof.timeDeltas;let total=0;
 for(let i=0;i<prof.samples.length;i++){const n=byId.get(prof.samples[i]);const d=(dt[i]||0)/1000;total+=d;const cf=n.callFrame;
  const key=(cf.functionName||'(anon)')+' '+(cf.url?path.basename(new URL(cf.url,'http://x').pathname)+':'+(cf.lineNumber+1):'('+cf.functionName+')');self.set(key,(self.get(key)||0)+d);}
 const byFile=new Map();for(const [k,v] of self){const f=k.split(' ').pop().split(':')[0];byFile.set(f,(byFile.get(f)||0)+v);}
 res.profile={totalMs:+total.toFixed(0),topFunctions:[...self].sort((a,b)=>b[1]-a[1]).slice(0,40).map(([k,v])=>[k,+(100*v/total).toFixed(1)]),
  topFiles:[...byFile].sort((a,b)=>b[1]-a[1]).slice(0,25).map(([k,v])=>[k,+(100*v/total).toFixed(1)])};
 res.programsBefore=programsBefore;
 if(arg('eval'))res.probe=await page.evaluate(fs.readFileSync(arg('eval'),'utf8'));
 // One frame with every draw call attributed to its top-level scene object (shadow-pass draws counted apart).
 res.drawCalls=await page.evaluate(()=>new Promise(done=>{const g=window.__g,R=g.renderer,orig=R.renderBufferDirect,tally=new Map();
  const root=o=>{let p=o;while(p.parent&&p.parent!==g.scene)p=p.parent;return p.parent?(p.name||p.type):'(pass)';};
  R.renderBufferDirect=function(cam,scene,geo,mat,obj,group){const sh=mat.isMeshDepthMaterial||mat.isMeshDistanceMaterial;const k=(sh?'shadow · ':'')+root(obj)+(obj.isInstancedMesh?' [inst]':'');tally.set(k,(tally.get(k)||0)+1);return orig.apply(this,arguments);};
  requestAnimationFrame(()=>requestAnimationFrame(()=>{R.renderBufferDirect=orig;done([...tally].sort((a,b)=>b[1]-a[1]).slice(0,40));}));}));
 if(arg('raw'))fs.writeFileSync(path.join(arg('raw'),sceneName+'.cpuprofile'),JSON.stringify(prof));
 res.breakdown=await page.evaluate(()=>{const g=window.__g,top=new Map(),spr=new Map(),mat=new Map(),tr=new Map();
  const root=o=>{let p=o;while(p.parent&&p.parent!==g.scene)p=p.parent;return (p.name||p.type)+'';};
  g.scene.traverse(o=>{if(o===g.scene)return;const r=root(o);const e=top.get(r)||{objects:0,meshes:0,visible:0};e.objects++;if(o.isMesh){e.meshes++;let v=o.visible;for(let q=o.parent;q&&v;q=q.parent)v=q.visible;if(v)e.visible++;}top.set(r,e);
   if(o.isSprite)spr.set(r,(spr.get(r)||0)+1);if(o.isMesh)for(const m of [].concat(o.material||[])){const k=m.type;const x=mat.get(k)||new Set();x.add(m);mat.set(k,x);if(m.transparent)tr.set(r,(tr.get(r)||0)+1);}});
  const sort=m=>[...m].sort((a,b)=>(b[1].objects??b[1])-(a[1].objects??a[1])).slice(0,15);
  return{byRoot:sort(top),sprites:sort(spr),transparentByRoot:sort(tr),materialTypes:[...mat].map(([k,v])=>[k,v.size]),programs:g.renderer.info.programs.map(p=>p.name+'|'+p.cacheKey.slice(0,40)).slice(0,0)};});
 res.startProbe=res0;res.started=started;res.errors=errors;
 await page.screenshot({path:path.join(arg('shots',os.tmpdir()),'perf-'+sceneName+(gfx?'-gfx-'+gfx:'')+'.png')}).catch(()=>{});
 await page.close();return res;
}
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const out={when:new Date().toISOString(),hero,warm,secs,standinCity:!!standin,scenes:{}};
 try{for(const s of scenes){process.stderr.write('profiling '+s+'…\n');out.scenes[s]=await profile(browser,s);}}
 finally{await browser.close();if(standin)fs.rmSync(standin,{recursive:true,force:true});}
 const txt=JSON.stringify(out,null,1);if(outFile)fs.writeFileSync(outFile,txt);console.log(txt);
})().catch(e=>{console.error(e);process.exit(2);});
