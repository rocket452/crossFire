// Repeatable CPU stress profile for the missions (no GPU timing).
//
// Serves dist itself, seeds Math.random, starts the mission through the restart path, then drives animate() with
// fixed 1/60 s steps. Rendering is replaced by scene.updateMatrixWorld() during the timed ticks, so the numbers are
// game-update CPU cost (AI, combat, physics, effects, animation, matrices). After the timed ticks it renders a few real
// frames to sample draw calls, triangles and renderer JS time. Headless Chromium renders with SwiftShader, so GPU time
// and FPS are not measured.
//
//   node QA/perf-stress.cjs [--mission 1] [--warm 2700] [--ticks 900] [--stress 0|1] [--dist dir] [--out file.json]
//
// --warm  game ticks before measuring (2700 = 45 s, Mission 1's first force is fully engaged).
// --stress 1  also spawns Mission 1's reinforcement force at the start of the timed window, so both forces fight at once.
// --dist  serve another build (e.g. a copy of the previous dist) for before/after comparisons. Private assets are read
//         from this checkout's dist when the other build lacks them.
// --warmRender N  renders every Nth warm-up tick and lists ticks where new shader programs were compiled (`compiles`).
// --eval file  evaluates a page-side probe after the render sample and adds its result as `probe`.
// ALLOC=1 samples allocations (including garbage) during the timed ticks: KB per tick by function and by 3-frame stack.
// RAW=file.cpuprofile (with PROFILE=1) saves the raw V8 profile.
// PROFILE=1 adds a V8 sampling profile (self time per function).
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http');
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1];};
const mission=arg('mission','1'),warm=+arg('warm',2700),ticks=+arg('ticks',900),stress=arg('stress','0')==='1';
const root=path.join(__dirname,'..','dist'),dist=path.resolve(arg('dist',root));
const id=['','volt','ninja','lux','volt'][+mission];
const MIME={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.wasm':'application/wasm'};
const HOOK=`
;(()=>{const st=window.__stage={},acc=(k,ms)=>{st[k]=(st[k]||0)+ms;};
 const wrapFn=(get,set,label)=>{const f=get();if(typeof f!=='function')return;set(function(...a){const t=performance.now();try{return f.apply(this,a);}finally{acc(label,performance.now()-t);}});};
 const wrapM=(o,k,label)=>{if(!o||typeof o[k]!=='function'||o[k].__wrapped)return;const f=o[k];o[k]=function(...a){const t=performance.now();try{return f.apply(this,a);}finally{acc(label,performance.now()-t);}};o[k].__wrapped=1;};
 wrapFn(()=>updateCombat,v=>updateCombat=v,'combat');wrapFn(()=>updateEffects,v=>updateEffects=v,'effects');wrapFn(()=>refreshUnitShapes,v=>refreshUnitShapes=v,'unitShapes');
 wrapFn(()=>updateCamera,v=>updateCamera=v,'camera');wrapFn(()=>updateHeroMinimap,v=>updateHeroMinimap=v,'minimap');wrapFn(()=>updateActorSilhouettes,v=>updateActorSilhouettes=v,'silhouettes');
 wrapFn(()=>updateStats,v=>updateStats=v,'stats');
 window.__perf={
  ready:()=>loaded&&controlledHero()&&lastMissionStart?.id,
  late(){wrapM(physics,'step','physics');wrapM(robot,'update','walker');wrapM(missionRaiders,'update','missionRaiders');
   for(const [o,l] of [[runner,'hero'],[ninja,'hero'],[lux,'hero'],[vampire,'hero']])if(o?.active)wrapM(o,'update',l);
   wrapM(scene,'updateMatrixWorld','matrices');wrapM(sfx,'update','sfx');},
  counts(){let objects=0,meshes=0,visible=0;scene.traverse(o=>{objects++;if(o.isMesh){meshes++;if(o.visible)visible++;}});
   return{objects,meshes,visible,units:unitDamage?.units?.length||0,bodies:physics?.world?.bodies?.length||0,dynamic:physics?.dynamic?.length||0,
    geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs?.length||0,
    heap:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576*10)/10:null};},
  ev(src){return eval(src);},
  compileTick(n){this.run(n-1,false);const before=renderer.info.programs.length,t=performance.now();this.run(1,true);return{programs:renderer.info.programs.length,added:renderer.info.programs.length-before,ms:+(performance.now()-t).toFixed(1)};},
  stress(){missionRaiders?.spawnReinforcements?.();},
  run(n,render){
   for(const k in window.__stage)delete window.__stage[k];
   const times=[];let drops=0,last=performance.memory?.usedJSHeapSize||0,minHeap=Infinity,maxHeap=0;
   window.__noRender=!render;
   let worst=null;const snap=()=>Object.assign({},window.__stage);
   for(let i=0;i<n;i++){const before=snap(),t=performance.now();animate(previous+1000/60);const dt=performance.now()-t;times.push(dt);
    if(!worst||dt>worst.ms){const d={};for(const [k,v] of Object.entries(window.__stage)){const x=v-(before[k]||0);if(x>.05)d[k]=+x.toFixed(2);}worst={tick:i,ms:+dt.toFixed(2),stages:d};}
    const h=performance.memory?.usedJSHeapSize||0;if(h<last-262144)drops++;last=h;minHeap=Math.min(minHeap,h);maxHeap=Math.max(maxHeap,h);}
   window.__noRender=false;
   const s=[...times].sort((a,b)=>a-b),q=p=>+s[Math.min(s.length-1,Math.floor(p*s.length))].toFixed(2);
   const stages={};for(const [k,v] of Object.entries(window.__stage))stages[k]=+(v/n).toFixed(3);
   return{mean:+(times.reduce((a,b)=>a+b,0)/n).toFixed(3),p50:q(.5),p95:q(.95),p99:q(.99),max:+s[s.length-1].toFixed(2),
    worst,over8:times.filter(t=>t>8).length,over16:times.filter(t=>t>16.7).length,heapDrops:drops,heapMinMB:+(minHeap/1048576).toFixed(1),heapMaxMB:+(maxHeap/1048576).toFixed(1),stages};},
  render(n){const t=[];let calls=0,tris=0;for(let i=0;i<n;i++){const a=performance.now();animate(previous+1000/60);renderer.getContext().finish();t.push(performance.now()-a);calls=renderer.info.render.calls;tris=renderer.info.render.triangles;}
   t.sort((a,b)=>a-b);return{medianFrameMs:+t[t.length>>1].toFixed(2),calls,tris};}
 };
})();`;
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://x');let rel=decodeURIComponent(u.pathname);if(rel==='/')rel='/index.html';
 let f=path.join(dist,rel);if(!fs.existsSync(f))f=path.join(root,rel);
 if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}
 let body=fs.readFileSync(f);
 if(rel==='/battle.js'){
  let s=body.toString().replace('function animate(now){requestAnimationFrame(animate);','function animate(now){if(!window.__drive)requestAnimationFrame(animate);');
  s=s.replace('if(cityLighting)cityLighting.render(scene,camera,now/1000,assetCity?.signLights);else renderer.render(scene,camera);',
   'if(window.__noRender)scene.updateMatrixWorld();else if(cityLighting)cityLighting.render(scene,camera,now/1000,assetCity?.signLights);else renderer.render(scene,camera);');
  if(!s.includes('window.__noRender'))throw new Error('render hook did not apply');
  body=s+HOOK;
 }
 res.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});res.end(body);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/opt/pw-browsers/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info','--js-flags=--expose-gc']});
 try{
  const p=await browser.newPage({viewport:{width:1280,height:720}});const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.error('PAGEERROR',e.message);});
  await p.addInitScript(id=>{let seed=718;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   Element.prototype.requestPointerLock=()=>Promise.resolve();
   sessionStorage.setItem('crossfire.restart',JSON.stringify({href:location.href,id}));
   localStorage.setItem('crossfire.debug',JSON.stringify({unlockAll:true,invincible:true}));},id);
  await p.goto(`http://127.0.0.1:${port}/?scene=mission-${mission}`);
  await p.waitForFunction(id=>window.__perf?.ready?.()===id,id,{timeout:120000});
  if(mission!=='1')await p.keyboard.press('Enter');
  await p.waitForTimeout(3000);
  // Stop the page's own RAF loop, then drive it.
  await p.evaluate(()=>{window.__drive=true;});await p.waitForTimeout(200);
  await p.evaluate(()=>window.__perf.late());
  const start=await p.evaluate(()=>window.__perf.counts());
  // Warm up while moving forward, in chunks so the page stays responsive.
  await p.keyboard.down('w');
  const compiles=[],warmRender=+arg('warmRender',0);
  if(warmRender){
   // Render one frame every warmRender ticks from the start, recording when shader programs are first compiled.
   for(let done=0;done<warm;done+=warmRender){const r=await p.evaluate(n=>window.__perf.compileTick(n),warmRender);
    if(r.added)compiles.push({tick:done+warmRender,...r});}
  }else for(let done=0;done<warm;done+=300)await p.evaluate(n=>window.__perf.run(n,false),Math.min(300,warm-done));
  await p.keyboard.up('w');
  if(stress)await p.evaluate(()=>window.__perf.stress());
  await p.evaluate(()=>window.__perf.run(60,false));
  const before=await p.evaluate(()=>window.__perf.counts());
  const c=await p.context().newCDPSession(p);
  if(process.env.PROFILE){await c.send('Profiler.enable');await c.send('Profiler.setSamplingInterval',{interval:100});await c.send('Profiler.start');}
  if(process.env.ALLOC){await c.send('HeapProfiler.enable');await c.send('HeapProfiler.startSampling',{samplingInterval:16384,includeObjectsCollectedByMajorGC:true,includeObjectsCollectedByMinorGC:true});}
  const sim=await p.evaluate(n=>window.__perf.run(n,false),ticks);
  let alloc=null;
  if(process.env.ALLOC){const {profile:hp}=await c.send('HeapProfiler.stopSampling'),by=new Map(),stack=new Map();let total=0;
   const walk=(n,trail)=>{const f=n.callFrame,key=(f.functionName||'(anon)')+' '+(f.url?path.basename(new URL(f.url,'http://x').pathname)+':'+(f.lineNumber+1):'');
    const t=[...trail,key].slice(-3);total+=n.selfSize;by.set(key,(by.get(key)||0)+n.selfSize);const sk=t.join(' < ');if(n.selfSize)stack.set(sk,(stack.get(sk)||0)+n.selfSize);for(const c of n.children)walk(c,t);};
   walk(hp.head,[]);
   alloc={totalMBPerTick:+(total/ticks/1048576).toFixed(3),top:[...by].sort((a,b)=>b[1]-a[1]).slice(0,25).map(([k,v])=>(v/ticks/1024).toFixed(1)+' KB/tick '+k),
    stacks:[...stack].sort((a,b)=>b[1]-a[1]).slice(0,25).map(([k,v])=>(v/ticks/1024).toFixed(1)+' KB/tick '+k)};}
  let profile=null;
  if(process.env.PROFILE){
   const {profile:prof}=await c.send('Profiler.stop');const byId=new Map(prof.nodes.map(n=>[n.id,n])),self=new Map();let total=0;
   for(let i=0;i<prof.samples.length;i++){const n=byId.get(prof.samples[i]),d=(prof.timeDeltas[i]||0)/1000,f=n.callFrame;total+=d;
    const key=(f.functionName||'(anon)')+' '+(f.url?path.basename(new URL(f.url,'http://x').pathname)+':'+(f.lineNumber+1):'');self.set(key,(self.get(key)||0)+d);}
   if(process.env.CALLERS){const parent=new Map();for(const n of prof.nodes)for(const c of n.children||[])parent.set(c,n);const name=n=>(n.callFrame.functionName||'(anon)')+' '+(n.callFrame.url?path.basename(new URL(n.callFrame.url,'http://x').pathname)+':'+(n.callFrame.lineNumber+1):'');
    const want=process.env.CALLERS.split(','),depth=+(process.env.CALLER_DEPTH||1),by=new Map();
    for(let i=0;i<prof.samples.length;i++){let n=byId.get(prof.samples[i]);const d=(prof.timeDeltas[i]||0)/1000;
     // Inclusive: a sample whose stack contains a wanted frame is charged to the outermost such frame's callers.
     let top=null;for(let q=n;q;q=parent.get(q.id))if(want.some(w=>name(q).startsWith(w)))top=q;if(top){let c=top,label=name(top);for(let k=0;k<depth;k++){c=parent.get(c.id);if(!c)break;label=name(c)+' > '+label;}by.set(label,(by.get(label)||0)+d);}}
    console.error('CALLERS');for(const [k,v] of [...by].sort((a,b)=>b[1]-a[1]).slice(0,30))console.error((100*v/total).toFixed(1)+'% '+k);}
   if(process.env.RAW)fs.writeFileSync(process.env.RAW,JSON.stringify(prof));
   profile=[...self].sort((a,b)=>b[1]-a[1]).slice(0,+(process.env.PROFILE_TOP||40)).map(([k,v])=>k+' '+(100*v/total).toFixed(1)+'%');
  }
  const after=await p.evaluate(()=>window.__perf.counts());
  const render=await p.evaluate(()=>window.__perf.render(6));
  const probe=arg('eval')?await p.evaluate(src=>window.__perf.ev(src),fs.readFileSync(arg('eval'),'utf8')):undefined;
  const out={mission,warm,ticks,stress,dist:path.relative(process.cwd(),dist)||'.',sim,render,countsStart:start,countsBefore:before,countsAfter:after,errors,profile,probe,alloc,compiles};
  const txt=JSON.stringify(out,null,1);if(arg('out'))fs.writeFileSync(arg('out'),txt);console.log(txt);
  if(errors.length)process.exitCode=1;
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=2;server.close();});
