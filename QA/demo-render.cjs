// Serve private dist on port 8781. BASELINE_DIR selects an earlier dist.
// Measure renderer work, independent of software GPU frame timings.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core'),fs=require('fs');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{for(const i of process.env.MISSIONS||'23'){
 const p=await b.newPage({viewport:{width:880,height:540}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{window.__suspendRender=true;let seed=112;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)});
 const base=process.env.BASELINE_DIR;
 if(base)await p.route(/\/[^/]+\.js(\?.*)?$/,r=>{
 const file=base+'/'+new URL(r.request().url()).pathname.split('/').pop();
 return fs.existsSync(file)?r.fulfill({path:file,contentType:'text/javascript'}):r.continue()});
 await p.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync((base||'dist')+'/battle.js','utf8')+`
 window.ready=()=>loaded;
 window.sample=()=>{
 const count=()=>renderer.info.programs.length;
 const compiled=count();
 if(!effectLights)effectLights=new EffectLightPool(scene,{keep:cityLighting?.lights||[]});
 const nodes=[];scene.traverseVisible(o=>nodes.push(o));
 const bunker=scene.getObjectByName('Mission 2 evacuation bunker'),rubble=scene.getObjectByName('Mission 3 burning rubble');
 if(bunker){
  bunker.visible=true;
  camera.position.copy(bunker.position).add(new THREE.Vector3(18,13,26));
  camera.lookAt(bunker.position);
 }else{
  camera.position.set(35,46,90);camera.lookAt(0,0,0);
 }
 camera.updateMatrixWorld();shadowFocus?.update(camera);effectLights.sync(camera);
 renderer.setSize(480,300,false);
 const draw=()=>{renderer.info.reset();cityLighting?cityLighting.render(scene,camera,1,assetCity?.signLights):renderer.render(scene,camera);};
 draw();const first=count();
 let updates=0,shadows=0;
 const orig=THREE.Object3D.prototype.updateMatrix,update=sun.shadow.updateMatrices;
 THREE.Object3D.prototype.updateMatrix=function(){updates++;return orig.call(this)};
 sun.shadow.updateMatrices=function(...a){shadows++;return update.apply(this,a)};
 draw();
 return {compiled,first,programs:count(),calls:renderer.info.render.calls,tris:renderer.info.render.triangles,nodes:nodes.length,updates,shadows,bunker:bunker?.children.length,rubble:rubble?.children.length};
 };`}));
 await p.goto('http://127.0.0.1:8781/?scene=mission-'+i);
 await p.waitForFunction(()=>window.ready?.(),null,{timeout:90000});
 const result=await p.evaluate(()=>sample());
 console.log(i,result);
 assert.deepEqual(errors,[]);
 assert.ok(result.calls>0&&result.tris>0);
 if(!base){
  assert.ok(result.shadows<=2);
  if(i==='2')assert.equal(result.bunker,7);
  assert.equal(result.programs,result.first,'stable second-frame program count');
 }
 await p.close();
 }}finally{await b.close()}
})()
