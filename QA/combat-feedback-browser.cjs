// With dist served on 127.0.0.1:8765, render the real skinned TITAN with all four damage stages.
const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
const hook=`
window.testFeedback=()=>{
 window.stopFeedback=true;
 const e=testingArena.titan;
 e.spawn({x:0,z:0},0);
 const u=e.combatUnit;
 const hero={root:new THREE.Group()};
 hero.root.position.set(0,0,24);
 camera.position.set(6,12,29);camera.lookAt(0,10,0);camera.updateMatrixWorld();
 const stages=[];
 const shape=u.shapes.find(s=>s.bone==='chest'&&s.part!=='lens');
 const point=shape.center.clone().add(new THREE.Vector3(1,0,shape.half.z));
 for(const fraction of [.74,.49,.24,.09]){
  const hit={unit:u,point,part:shape.part};
  enemyDamageFlash.beginFrame();
  damageRobotHit(hit,u.health-u.maxHealth*fraction,'thunder-punch',true);
  armorWear.update(.016,unitDamage.units,simTime);
  const before=e.bones.chest.quaternion.clone();
  hitReact.begin(.08);armorWear.begin(camera);
  const wear=armorWear.states.get(u);
  const changed=before.angleTo(e.bones.chest.quaternion);
  const borrowed=armorWear.saved.slice();
  renderer.render(scene,camera);
  if(window.qaFrames)window.qaFrames.push(renderer.domElement.toDataURL());
  armorWear.end();hitReact.end();
  stages.push([wear?.stage,changed,borrowed.length,borrowed.every(([mesh,source])=>mesh.material===source),before.equals(e.bones.chest.quaternion)]);
 }
 e.target={entity:hero};e.beginAttack('chestBeam');
 e.current.time=e.config.chestBeam.beamStart-.4;
 combatAlerts.damaged(new THREE.Vector3(10,1,24),hero);
 combatAlerts.update(.016,camera,hero,[u],null,null);
 const label=combatAlerts.threats[0]?.label,shown=!combatAlerts.canvas.hidden;
 const weak=!!combatAlerts.threats[0]?.weak,visible=getComputedStyle(combatAlerts.canvas).display!=='none';
 e.endAttack();
 combatAlerts.update(.6,camera,hero,[u],null,null);
 const cancelled=combatAlerts.canvas.hidden&&getComputedStyle(combatAlerts.canvas).display==='none';
 combatAlerts.update(.016,camera,null,[],null,null);
 armorWear.clear();
 return {stages,label,shown,weak,visible,cancelled,hidden:combatAlerts.canvas.hidden,cleared:armorWear.states.size};
};`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1080,height:680}}),errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource')){console.error(m.text().slice(0,600));errors.push(m.text())}});
  await page.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('dist/battle.js','utf8').replace('function animate(now){requestAnimationFrame(animate);','function animate(now){requestAnimationFrame(animate);if(window.stopFeedback)return;')+hook}));
  await page.goto('http://127.0.0.1:8765/?scene=testing&enemy=titan-06');
  await page.waitForFunction(()=>window.battleDiagnostics?.().loaded&&!!window.testFeedback,null,{timeout:70000});
  if(process.env.QA_SHOTS)await page.evaluate(()=>{window.qaFrames=[];});
  const result=await page.evaluate(()=>testFeedback());
  if(process.env.QA_SHOTS){
   const frames=await page.evaluate(()=>window.qaFrames);
   frames.forEach((frame,i)=>fs.writeFileSync(process.env.QA_SHOTS+'/armor-'+i+'.png',Buffer.from(frame.split(',')[1],'base64')));
  }
  console.log(result);
  assert.deepEqual(result.stages.map(s=>s[0]),[1,2,3,4]);
  assert.ok(result.stages.every(([,kick,count,restored,exact])=>kick>.01&&count>0&&restored&&exact));
  assert.equal(result.label,'CHEST BEAM');assert.ok(result.shown&&result.weak&&result.visible&&result.cancelled&&result.hidden&&!result.cleared);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
