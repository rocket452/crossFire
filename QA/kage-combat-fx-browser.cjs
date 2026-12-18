// Serve dist/ at BASE_URL with the private character models installed.
const {chromium}=require('playwright-core'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1152,height:740}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text().slice(0,500));});
  await page.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('dist/battle.js','utf8')+`
   window.__suspendRender=true;
   window.kfx={
    ready:()=>loaded,
    equip:async ultimate=>{
     const {TestingLoadout}=await import('./testing-loadout.js?v=merge-4');
     testingLoadout??=new TestingLoadout({enemies:testingEnemies,damage:unitDamage,applyHit:(hit,power,kind)=>damageRobotHit(hit,power,kind,true)});
     testingLoadout.start('ninja',ninja,{basics:['kunai','shadow-strike','slash'],ultimate,variants:{},passives:[]});
    },
    mark:()=>{ninja.ultimate.cooldown=0;return ninja.ultimate.debugMarkAll(3)},
    tick:n=>{
     for(let i=0;i<n;i++){simTime+=1/60;updateCombat(1/60);ninja.updateCamera(1/60)}
     const h=ninja,g=h.artFX.mesh?.geometry;
     return {cuts:h.ultimate.diagnostics(),legion:h.legion.diagnostics(),casting:h.legion.cast,blade:h.blade.visible,
      path:h.artFX.paths.size,visible:h.artFX.mesh?.visible,indices:g?.drawRange.count,
      finite:!g||g.attributes.position.array.every(Number.isFinite),dash:h.motion.active,
      models:h.legion.clones.every(k=>k.character?.body&&k.blade?.parent===k.character.nodes.B_L_Hand),
      attached:h.blade.parent===h.character.nodes.B_L_Hand};
    },
    shot:(distance)=>{
     const c=camera.clone(),p=ninja.root.position.clone();p.y+=1.35;
     const target=ninja.ultimate.run?.sequence[ninja.ultimate.run.index-1]?.unit?.shapes[0]?.center;
     if(target)p.lerp(target,.68);
     c.aspect=16/9;c.fov=46;c.updateProjectionMatrix();c.position.copy(p);c.position.x+=distance*.86;c.position.z+=distance*.56;c.position.y+=distance*.28;c.lookAt(p);
     ninja.artFX.update(0,ninja,c);
     renderer.setPixelRatio(1);renderer.setSize(800,450,false);renderer.render(scene,c);
     return renderer.domElement.toDataURL('image/jpeg',.93).split(',')[1];
    },
    clear:()=>{ninja.reset();return !ninja.artFX.mesh.visible&&!ninja.artFX.paths.size&&!ninja.artFX.events.length}
   };`}));
  await page.goto((process.env.BASE_URL||'http://127.0.0.1:8772/')+'?scene=testing&hero=ninja');
  await page.waitForFunction(()=>window.kfx?.ready(),null,{timeout:90000});
  await page.locator('#test-play').click();
  await page.waitForFunction(()=>document.pointerLockElement);
  const tick=async n=>{const s=await page.evaluate(n=>kfx.tick(n),n);assert(s.finite&&s.attached);return s;};
  const shot=async(name,d)=>{const jpg=await page.evaluate(d=>kfx.shot(d),d);if(process.env.QA_SHOTS)fs.writeFileSync(process.env.QA_SHOTS+'/'+name+'.jpg',Buffer.from(jpg,'base64'));};
  await page.evaluate(()=>kfx.equip('thousand-cuts'));
  await tick(2);
  assert.ok(await page.evaluate(()=>kfx.mark()));
  await page.keyboard.press('c');
  let s=await tick(16);
  assert(s.cuts.active&&s.blade&&s.visible&&s.indices>0);
  await shot('cuts',8);
  for(let i=0;i<120&&!s.cuts.detonations;i++)s=await tick(4);
  assert.equal(s.cuts.detonations,1);await tick(5);await shot('detonation',12);
  assert(!(await tick(65)).visible);
  await page.evaluate(()=>kfx.equip('shadow-legion'));
  await page.keyboard.down('c');s=await tick(40);assert(s.casting>0&&s.visible);
  await shot('charge',6);
  s=await tick(28);await page.keyboard.up('c');assert(s.models&&s.legion.active&&s.legion.clones.length===2);
  await shot('legion',10);
  await page.keyboard.press('Shift');s=await tick(5);
  assert(s.dash&&s.path===3);
  await shot('strike',12);
  assert(await page.evaluate(()=>kfx.clear()));
  assert.deepEqual(errors,[]);console.log('PASS Kage equipped abilities, weighted rigs, clone blades, dash trails, detonation and cleanup');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
