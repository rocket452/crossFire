// Repeatable performance benchmark for the Combat Testing arena: one enemy (or hero) at a time against Volt.
//
// Headless Chromium here renders in software (no GPU), so wall-clock FPS means nothing. This measures what does not depend
// on the GPU: JavaScript time per frame (median and p95), and deterministic per-frame work (draw calls, triangles, live
// meshes, materials, geometries). Runs are interleaved (A B C A B C) so slow drift in the machine hits every entity equally,
// and each entity's score is the median of its per-run medians, reported with its spread. Compare against a saved baseline
// to see whether a change helped: counts must not rise, and JS time only counts as changed beyond the measured spread.
//
// Run:     node QA/perf-benchmark.cjs [--entities empty,dreadnought] [--repeats 3] [--secs 20] [--out run.json]
// Other build: --dist PATH benchmarks a different dist/ folder (e.g. a git worktree of an older commit).
// Compare: node QA/perf-benchmark.cjs --compare QA/perf-baseline.json [--entities ...]
// Entities: empty bruiser aegis scythe mireguard ronin sentinel skitter drone pyroclast titan dreadnought bastion walker
//           hero-ninja hero-volt hero-lux hero-violet hero-rift hero-mochi hero-prism hero-ember
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1];};
const ENTITIES={
 empty:{hero:'volt',preset:'basic',drones:0},bruiser:{hero:'volt',preset:'basic',drones:1},aegis:{preset:'aegis-1'},scythe:{preset:'scythe-1'},
 mireguard:{preset:'mireguard-1'},ronin:{preset:'ronin'},sentinel:{preset:'sentinel-1'},skitter:{preset:'skitter-1'},drone:{preset:'drone'},
 pyroclast:{preset:'pyroclast'},titan:{preset:'titan-06'},dreadnought:{preset:'dreadnought'},bastion:{preset:'bastion'},walker:{preset:'basic',drones:0,walker:true},
 ...Object.fromEntries(['ninja','volt','lux','violet','rift','mochi','prism','ember'].map(h=>['hero-'+h,{hero:h,preset:'basic',drones:1}]))};
const names=(arg('entities','empty,bruiser,mireguard,sentinel,pyroclast,dreadnought,bastion')).split(',').filter(Boolean);
const repeats=+arg('repeats',3),secs=+arg('secs',20),warm=+arg('warm',6),outFile=arg('out',null),baseFile=arg('compare',null);
for(const n of names)if(!ENTITIES[n]){console.error('unknown entity',n);process.exit(2);}
const dist=path.resolve(arg('dist',path.join(__dirname,'..','dist')));
let standin=null;
if(!fs.existsSync(path.join(dist,'city-assets/licensed-city/city-test.glb'))){
 standin=fs.mkdtempSync(path.join(os.tmpdir(),'standin-'));
 cp.execFileSync('python3',[path.join(__dirname,'make-standin-city.py'),standin],{stdio:'inherit'});
}
const MIME={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json'};
const median=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1];};
async function run(browser,name){
 const job={hero:'volt',drones:0,...ENTITIES[name]};
 const page=await browser.newPage({viewport:{width:480,height:270}});const errors=[];
 page.on('pageerror',e=>errors.push(e.message.slice(0,160)));
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());let f=path.join(dist,u.pathname==='/'?'index.html':u.pathname);
  if(standin&&u.pathname.includes('licensed-city/city-test'))f=path.join(standin,path.basename(u.pathname));
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.fulfill({status:404,body:''});
  let body=fs.readFileSync(f);
  if(u.pathname.endsWith('/battle.js'))body=body.toString().replace('function animate(now){','function animate(now){window.__r=renderer;');
  r.fulfill({body,contentType:MIME[path.extname(f)]||'application/octet-stream'});});
 try{
  await page.goto('http://bench.test/?scene=testing');await page.waitForFunction(()=>window.battleDiagnostics?.().loaded,null,{timeout:120000});
  await page.evaluate(j=>{const set=(id,v)=>{const e=document.getElementById(id);e.value=v;e.dispatchEvent(new Event('change'));};
   set('test-hero',j.hero);set('test-enemy-preset',j.preset);document.getElementById('test-drones').value=j.drones;
   const w=document.getElementById('test-walker');w.checked=!!j.walker;},job);
  await page.evaluate(()=>document.getElementById('test-spawn').click());await page.waitForTimeout(1500);
  await page.evaluate(()=>document.getElementById('test-play').click());await page.waitForTimeout(1000);
  const res=await page.evaluate(({warm,secs})=>new Promise(done=>{
   const R=window.__r,raf=window.requestAnimationFrame.bind(window),cb=[];
   window.requestAnimationFrame=fn=>raf(t=>{const a=performance.now();fn(t);cb.push(performance.now()-a);});
   const t0=performance.now();let phase='warm',tm=0,peakCalls=0,peakTris=0,frames=0;const js=[];
   function f(now){const last=cb.length?cb[cb.length-1]:0;
    if(phase==='warm'){if(now-t0>warm*1000){phase='run';tm=now;cb.length=0;}}
    else{frames++;js.push(last);const i=R.info.render;peakCalls=Math.max(peakCalls,i.calls);peakTris=Math.max(peakTris,i.triangles);
     if(now-tm>secs*1000){const s=[...js].sort((x,y)=>x-y);return done({frames,jsMedian:s[s.length>>1],jsMean:s.reduce((x,y)=>x+y)/s.length,jsP95:s[Math.floor(s.length*.95)],
      calls:peakCalls,tris:peakTris,geometries:R.info.memory.geometries,textures:R.info.memory.textures,programs:R.info.programs.length});}}
    raf(f);}
   raf(f);}),{warm,secs});
  res.errors=errors.length;return res;
 }finally{await page.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const runs=Object.fromEntries(names.map(n=>[n,[]]));
 for(let r=0;r<repeats;r++)for(const n of names){const x=await run(browser,n);runs[n].push(x);process.stderr.write(`run ${r+1}/${repeats} ${n.padEnd(12)} jsMedian ${x.jsMedian.toFixed(2)} ms  calls ${x.calls}  tris ${x.tris}\n`);}
 await browser.close();if(standin)fs.rmSync(standin,{recursive:true,force:true});
 const result={when:new Date().toISOString(),repeats,secs,viewport:'480x270 software GL',entities:{}};
 for(const n of names){const rs=runs[n],med=rs.map(x=>x.jsMedian);
  result.entities[n]={jsMedian:+median(med).toFixed(2),jsSpread:+(Math.max(...med)-Math.min(...med)).toFixed(2),jsP95:+median(rs.map(x=>x.jsP95)).toFixed(2),
   calls:Math.max(...rs.map(x=>x.calls)),tris:Math.max(...rs.map(x=>x.tris)),geometries:Math.max(...rs.map(x=>x.geometries)),programs:Math.max(...rs.map(x=>x.programs)),errors:rs.reduce((a,x)=>a+x.errors,0)};}
 const base=baseFile?JSON.parse(fs.readFileSync(baseFile,'utf8')).entities:null;
 const empty=result.entities.empty;
 console.log('entity'.padEnd(13)+'JS ms (spread)'.padEnd(17)+'p95'.padEnd(7)+'calls'.padEnd(7)+'tris'.padEnd(9)+'geoms'.padEnd(7)+(base?'vs baseline':''));
 let regressed=false;
 for(const n of names){const e=result.entities[n];let note='';
  if(base&&base[n]){const b=base[n],dMs=e.jsMedian-b.jsMedian,noise=Math.max(1,2*Math.max(e.jsSpread,b.jsSpread));
   const parts=[];if(e.calls>b.calls*1.05)parts.push('draw calls '+b.calls+'->'+e.calls);if(e.tris>b.tris*1.05)parts.push('tris '+b.tris+'->'+e.tris);if(e.geometries>b.geometries*1.05)parts.push('geometries '+b.geometries+'->'+e.geometries);
   if(dMs>noise)parts.push('JS +'+dMs.toFixed(2)+' ms');
   const better=[];if(e.calls<b.calls*.95)better.push('calls '+b.calls+'->'+e.calls);if(e.geometries<b.geometries*.95)better.push('geoms '+b.geometries+'->'+e.geometries);if(-dMs>noise)better.push('JS '+dMs.toFixed(2)+' ms');
   if(parts.length){regressed=true;note='WORSE: '+parts.join(', ');}else if(better.length)note='better: '+better.join(', ');else note='same (within noise '+noise.toFixed(1)+' ms)';}
  console.log(n.padEnd(13)+(e.jsMedian.toFixed(2)+' ('+e.jsSpread.toFixed(2)+')').padEnd(17)+e.jsP95.toFixed(1).padEnd(7)+String(e.calls).padEnd(7)+String(e.tris).padEnd(9)+String(e.geometries).padEnd(7)+note);}
 if(empty)console.log('\nJS cost over empty arena: '+names.filter(n=>n!=='empty').map(n=>n+' '+(result.entities[n].jsMedian-empty.jsMedian>=0?'+':'')+(result.entities[n].jsMedian-empty.jsMedian).toFixed(2)).join(', '));
 if(outFile)fs.writeFileSync(outFile,JSON.stringify(result,null,1));
 process.exit(regressed?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
