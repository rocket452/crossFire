// Serve dist on port 8765. Exercise the same scene, assets and WebGL renderer as the game.
const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const hook=`
window.checkCity=async()=>{
 window.__suspendRender=true;
 const life=cityLife,id=cityMission;
 const [section,items]=life.mounts.entries().next().value;
 const {batch,i,original}=items[0],m=new THREE.Matrix4();
 section.hasDetached=true;syncChunkColor(section);batch.getMatrixAt(i,m);
 const gone=m.elements[0]===0&&m.elements[5]===0;
 section.hasDetached=false;life.reset();batch.getMatrixAt(i,m);
 const restored=m.elements.every((x,j)=>Math.abs(x-original.elements[j])<.0001);
 life.deploy(0);
 const pos=[[0],[0,6,100],[98,63,-132],[12,20,116],[-48,54,153]][id];
 camera.position.set(...pos);camera.lookAt(...[[0],[0,14,55],[166,38,-225],[0,22,22],[-48,33,48]][id]);camera.updateMatrixWorld();
 const update=t=>life.update(t,camera,missionRaiders?.dreadnoughts,true);
 update(1);
 const craft=life.root.getObjectByName('Air corridor'),start=craft.instanceMatrix.array[12];
 update(10);
 const caption=!life.pa.node.hidden;
 const shadows=life.root.getObjectByName('Fleet shadows');
 if(id===2){
  life.shadows([{root:new THREE.Group()}]);
  if(shadows.count!==1)throw Error('Missing ship shadow');
  life.shadows([{root:new THREE.Group(),dead:true}]);
  if(shadows.count)throw Error('Stale ship shadow');
 }
 life.update(11,camera,null,false);const stopped=life.pa.node.hidden;
 update(18);
 cityLighting.sky.position.copy(camera.position);renderer.setRenderTarget(null);renderer.render(scene,camera);
 const shot=renderer.domElement.toDataURL('image/jpeg',.88);
 const result={id,cars:life.cars.length,fixtures:batch.count,panels:life.root.getObjectByName('Holographic notices')?.count,
  batches:life.root.children.length,caption,stopped,gone,restored,moved:start!==craft.instanceMatrix.array[12],shot};
 life.reset();return result;
};`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const id of [1,2,3,4]){
   const page=await browser.newPage({viewport:{width:1080,height:690}}),errors=[];
   page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
   page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|program/i.test(m.text())){errors.push(m.text());console.error(m.text().slice(0,650))}});
   await page.route('**/battle.js?*',r=>r.fulfill({body:fs.readFileSync('dist/battle.js','utf8')+hook,contentType:'text/javascript'}));
   await page.goto('http://127.0.0.1:8765/?scene=mission-'+id);
   await page.waitForFunction(()=>window.battleDiagnostics?.().loaded&&window.checkCity,null,{timeout:95000});
   const {shot,...r}=await page.evaluate(()=>checkCity());console.log(r);
   if(process.env.QA_SHOTS)fs.writeFileSync(process.env.QA_SHOTS+'/city-'+id+'.jpg',Buffer.from(shot.split(',')[1],'base64'));
   await page.close();
   assert.deepEqual(errors,[]);assert.equal(r.id,id);assert.ok(r.fixtures&&r.panels&&r.cars&&r.batches<=5);
   assert.ok(r.gone&&r.restored&&r.caption&&r.stopped&&r.moved);
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
