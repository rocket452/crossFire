// Isolated public-asset render workloads. Run with node QA/graphics-profile.cjs [dist directory] [screenshot prefix].
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dist=path.resolve(process.argv[2]||'dist');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:800,height:450}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('**/*',route=>{
   const name=new URL(route.request().url()).pathname;
   if(name==='/')return route.fulfill({contentType:'text/html',body:'<style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>'});
   return route.fulfill({path:path.join(dist,name)});
  });
  await page.goto('http://graphics.test/');
  const result=await page.evaluate(async hasBatch=>{
   const T=await import('three'),{GLTFLoader}=await import('/vendor/GLTFLoader.js');
   const {DreadnoughtFX}=await import('/dreadnought-fx.js'),{CriticalHitFx}=await import('/critical-hit-fx.js');
   const {HumanoidCharacter}=await import('/humanoid-character.js'),{AssetCityLighting}=await import('/asset-city-lighting.js');
   const r=new T.WebGLRenderer({stencil:true,preserveDrawingBuffer:true}),c=new T.PerspectiveCamera(42,800/450,.1,300);
   r.setSize(800,450);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.15;document.body.append(r.domElement);
   c.position.set(0,1.5,4);c.lookAt(0,1,0);
   const out={},V=T.Vector3;
   function measure(name,scene){
    r.info.reset();r.render(scene,c);
    out[name]={calls:r.info.render.calls,triangles:r.info.render.triangles};
   }
   let seed=5;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
   const shipScene=new T.Scene(),fx=new DreadnoughtFX(shipScene);fx.setEnabled(true);
   for(let i=0;i<160;i++)fx.smoke(new V(i%16*.26-2,Math.floor(i/16)*.16,.2),.46);
   fx.update(.31);measure('smoke',shipScene);
   const hits=new T.Scene(),crit=new CriticalHitFx(hits);
   for(let i=0;i<10;i++)crit.burst(new V(i%5-2,Math.floor(i/5)+.5,0),1.4,{boss:i%2===0});
   crit.update(.12,c);measure('critical',hits);
   const scene=new T.Scene(),sky=new T.HemisphereLight(),sun=new T.DirectionalLight();
   scene.add(sky,sun);const lighting=new AssetCityLighting(scene,r,sky,sun);
   const asset=await new GLTFLoader().loadAsync('/city-assets/soldier.glb');
   asset.scene.userData.character={preserveMaterials:true};
   const actor=new HumanoidCharacter(asset,{variant:'volt'});scene.add(actor.root);
   actor.update('Run',.22);measure('weighted',scene);
   const samples=[];
   for(let i=0;i<11;i++){
    const start=performance.now();
    for(let j=0;j<500;j++)actor.update('Run',1/60);
    samples.push(performance.now()-start);
   }
   out.animationMsPer500=samples.slice(2).sort((a,b)=>a-b)[4];
   for(const side of ['L','R'])for(const [label,joint] of [['Hand','hand'],['Forearm','forearm'],['UpperArm','upperarm']]){
    actor.nodes['B_'+side+'_'+label]=actor.nodes[joint+'_'+side.toLowerCase()];
   }
   const target=new V(.2,1.23,.54),arms=[];
   let updates=0;
   const updateMatrix=T.Object3D.prototype.updateMatrix;
   T.Object3D.prototype.updateMatrix=function(){updates++;return updateMatrix.call(this);};
   actor.arm('R',target);out.armMatrixUpdates=updates;
   T.Object3D.prototype.updateMatrix=updateMatrix;
   for(let i=0;i<13;i++){
    const start=performance.now();
    for(let j=0;j<1000;j++){
     target.y=1.23+.12*Math.sin(j*.02);
     actor.arm('R',target);
    }
    arms.push(performance.now()-start);
   }
   out.armMsPer1000=arms.slice(4).sort((a,b)=>a-b)[4];
   out.hand=actor.hand().toArray();
   if(hasBatch){
    const {BattleParticles}=await import('/particle-batch.js');
    const effects=new T.Scene(),batch=new BattleParticles(effects),instances=[];
    for(const kind of ['smoke','buildingSmoke','flash','spark']){
     for(let j=0;j<20;j++)instances.push({kind,size:.2,scale:1,p:new V(j/10,0,0),v:new V(1,1,0),life:.4,max:.4});
    }
    batch.update(instances,.05);measure('particles',effects);
    if(out.particles.calls!==4||out.particles.triangles!==160)throw Error('Unexpected particle budget');
    batch.update(instances,1);measure('expired',effects);
    if(out.expired.calls)throw Error('Empty particles still drawing');
   }
   actor.reset();actor.update('Run',.22);
   const burst=new CriticalHitFx(scene);burst.burst(new V(1.68,.93,-.6),1.2);burst.update(.11,c);
   actor.root.position.x=-.72;actor.root.rotation.y=.48;
   lighting.render(scene,c,0,[]);
   window.draw=(bloom)=>{r.info.reset();if(bloom)lighting.render(scene,c,1,[]);else r.render(scene,c);return r.info.render.calls;};
   return out;
  },fs.existsSync(path.join(dist,'particle-batch.js')));
  for(const bloom of [true,false]){
   assert.ok(await page.evaluate(b=>window.draw(b),bloom)>0);
   const shot=await page.screenshot();
   if(process.argv[3])fs.writeFileSync(process.argv[3]+(bloom?'-bloom':'-direct')+'.png',shot);
  }
  assert.deepEqual(errors,[]);console.log(result);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
