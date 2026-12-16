// Run against dist on port 8765. The arena holds the camera while QA advances time.
const {chromium}=require('playwright-core'),fs=require('node:fs'),assert=require('node:assert/strict');
const hook=`
window.__suspendRender=true;
window.walkerQA=()=>{
 const panel=physics.chunks.find(c=>!c.indestructible&&c.type==='wall'&&c.floor===0);
 if(!panel)throw Error('No destructible facade in the arena');
 robot.spawnOrigin={x:panel.x,z:panel.z-21};
 robot.applyWalkPose(robot.walkPose);
 unitDamage.hurt(robot.combatUnit,1e6,robot.nodes.chest.getWorldPosition(new THREE.Vector3()),'chest');
 const dead=robot.dead;
 for(let i=0;i<240;i++){
  robot.update(1/60,i/60,[]);physics.step(1/60);robot.syncWrecks();
 }
 return {dead,fallen:robot.broken,visible:robot.root.visible,crushed:panel.collisionDisabled,
  attached:robot.meshes.chest.parent===robot.nodes.chest,collapses:physics.collapses};
};
window.walkerRestored=()=>!robot.dead&&!robot.fall&&robot.root.visible&&physics.collapses===0;
`;
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('dist/battle.js','utf8')+hook}));
  await p.goto('http://127.0.0.1:8765/?scene=testing');
  await p.waitForFunction(()=>window.battleDiagnostics?.().loaded,null,{timeout:65000});
  await p.locator('#test-enemy-preset').selectOption('basic');
  await p.locator('#test-walker').check();await p.locator('#test-spawn').click();
  const d=await p.evaluate(()=>walkerQA());
  assert(d.dead&&d.fallen&&d.visible&&d.crushed&&d.attached&&d.collapses>0,JSON.stringify(d));
  await p.locator('#test-spawn').click();assert(await p.evaluate(()=>walkerRestored()));
  assert.deepEqual(errors,[]);console.log('PASS Arena Walker death, real building collapse, intact chassis and city rebuild');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
