// Serve dist/ on localhost:8766, then run node QA/ferro-browser.cjs from the repo root.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Advance the real actor deterministically, including its camera and city collision queries.
  await page.route('**/battle.js?*',r=>r.fulfill({contentType:'text/javascript',body:readFileSync('dist/battle.js','utf8')+`
   window.__suspendRender=true;
   window.ready=()=>loaded;
   window.riding=()=>controlledHero()===ferro&&ferro.active&&ferro.player.available();
   window.tickFerro=n=>{
    for(let i=0;i<n;i++)ferro.update(1/60);
    ferro.player.frame();
    const {mode,speed,y,notice}=ferro.sim;
    return {mode,speed,y,notice,track:ferro.view.track.count,shot:ferro.tracer.visible};
   };
   window.painterCheck=()=>{
    const {model,tip,track,sparks}=ferro.view;
    const {mesh,brush}=model;
    mesh.updateWorldMatrix(true,false);
    const p=tip.clone();
    for(let i=0;i<mesh.geometry.attributes.position.count;i+=173){
     if(!Number.isFinite(mesh.getVertexPosition(i,p).length()))throw Error('Invalid skin');
    }
    return {skinned:mesh.isSkinnedMesh,hand:brush.parent.name,triangles:mesh.geometry.index.count/3,
     stream:track.geometry.drawRange.count/6-track.count,sparks:sparks.count,
     bend:model.chest.rotation.x,offset:p.fromBufferAttribute(ferro.tracer.geometry.attributes.position,0).distanceTo(tip)};
   };
   window.painterShot=()=>{renderer.render(scene,camera);return renderer.domElement.toDataURL('image/jpeg',.94).split(',')[1];};
   window.resetFerro=()=>ferro.reset();
   window.testCityWall=()=>{
    const p=ferro.player,s=ferro.sim;
    // Scan across a street at torso height for a real facade.
    for(let z=80;z>=-80;z-=4){
     const a=ferro.root.position.clone().set(0,1.08,z),b=a.clone().setX(80);
     const hit=p.blocked(a,b,.4);
     if(!hit||hit.point.x<6)continue;
     Object.assign(s,{x:hit.point.x-4,z,yaw:Math.PI/2});
     for(let i=0;i<90;i++)s.update(1/60,{push:true,rail:true});
     return s.x<=hit.point.x&&s.notice==='Blocked';
    }
    return false;
   };
  `}));
  const tick=n=>page.evaluate(n=>window.tickFerro(n),n);
  for(const scene of ['practice','mission-1&select=1&hero=ferro']){
   await page.goto((process.env.BASE_URL||'http://127.0.0.1:8766/')+'?scene='+scene);
   await page.waitForFunction(()=>window.ready?.(),null,{timeout:60000});
   if(scene==='practice')await page.locator('[data-hero="ferro"]').click();
   else await page.locator('[data-start]').click();
   await page.waitForFunction(()=>window.riding());
   const ground=await tick(1);
   const check=()=>page.evaluate(()=>window.painterCheck());
   const idle=await check();
   assert.ok(idle.skinned&&idle.hand==='HandR'&&idle.triangles===49918);
   await page.keyboard.down('Shift');
   await page.keyboard.down('w');
   const grind=await tick(160);
   assert.equal(grind.mode,'rail');
   assert.ok(grind.speed>15&&grind.track>40);
   const ride=await check();
   assert.ok(ride.bend>idle.bend+.2&&ride.stream>0&&ride.sparks>0);
   if(process.env.QA_SHOTS)require('node:fs').writeFileSync(process.env.QA_SHOTS+'/'+scene.split('&')[0]+'.jpg',Buffer.from(await page.evaluate(()=>window.painterShot()),'base64'));
   await page.keyboard.down('f');
   assert.ok((await tick(1)).shot);
   assert.ok((await check()).offset<.0001);
   await page.keyboard.up('f');
   await page.keyboard.down('ArrowUp');
   assert.ok((await tick(58)).y>ground.y+4);
   await page.keyboard.up('ArrowUp');
   await page.keyboard.up('Shift');
   await page.keyboard.down('Space');
   assert.equal((await tick(42)).mode,'air');
   await page.keyboard.up('Space');
   await page.keyboard.down('Shift');
   const landing=await tick(42);
   assert.equal(landing.mode,'rail');
   assert.match(landing.notice,/catch/);
   await page.keyboard.up('Shift');
   await page.keyboard.up('w');
   await page.evaluate(()=>window.resetFerro());
   assert.deepEqual(await tick(1),ground);
   assert.equal((await check()).sparks,0);
   if(scene!=='practice')assert.ok(await page.evaluate(()=>window.testCityWall()),'city facade stops rail');
   assert.deepEqual(errors,[]);
   console.log('PASS',scene);
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
