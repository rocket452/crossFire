// Serve dist on loopback. Exercises the real skinned Ronin and cyber Walker.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:720,height:440}});
  await page.route('**/falls.html',r=>r.fulfill({contentType:'text/html',body:'<style>body{margin:0}</style><script type="importmap">{"imports":{"three":"./vendor/three.module.js"}}</script>'}));
  await page.goto('http://127.0.0.1:8765/falls.html');
  await page.evaluate(async()=>{
   const T=await import('./vendor/three.module.js'),{GLTFLoader}=await import('./vendor/GLTFLoader.js');
   const {AstraRonin}=await import('./astra-ronin.js'),{SiegeWalker}=await import('./siege-walker.js');
   const {UnitDamage}=await import('./combat-collision.js'),{DestructionWorld}=await import('./destruction.js');
   const physics=new DestructionWorld(),scene=new T.Scene(),renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
   renderer.setSize(720,440);document.body.append(renderer.domElement);
   const camera=new T.PerspectiveCamera(45,720/440,.1,140);
   scene.background=new T.Color(0x34445b);scene.add(new T.HemisphereLight(0xffffff,0x8995ab,2));
   const sun=new T.DirectionalLight(0xffffff,2.3);sun.position.set(5,10,6);scene.add(sun);
   scene.add(new T.GridHelper(120,60));
   const loader=new GLTFLoader(),options={onDebris:s=>physics.addWreck(s),onRemoveDebris:b=>physics.removeWreck(b),onDeath(){},
    onWreck:w=>physics.trackRobotWreck(w.body,()=>{}),getTargets:()=>[],trace:()=>null,visible:()=>true};
   const r=new AstraRonin(scene,new UnitDamage(),{...options,roninLook:'textured',texturedModel:await loader.loadAsync('city-assets/licensed-characters/ronin-model.glb')});
   const w=new SiegeWalker(scene,await loader.loadAsync('city-assets/siege-walker-cyber.glb'),await (await fetch('city-assets/siege-walker-cyber.json')).json(),options);
   r.spawnPosition={x:0,y:.1,z:0};r.reset();r.spawn();w.root.visible=false;
   for(let i=0;i<60;i++)r.model.animate(1/60,i/60,r);
   const grip=r.model.sword.parent;
   window.sample=(walker,frames)=>{
    const actor=walker?w:r;
    if(!frames){
     if(walker){r.reset();w.root.visible=true;camera.position.set(32,17,24);camera.lookAt(0,8,10);}
     else{camera.position.set(17,11,17);camera.lookAt(0,6,1);}
     actor.destroy();
    }
    for(let i=0;i<frames;i++){actor.update(1/60,i/60,[]);physics.step(1/60);actor.syncWrecks();}
    renderer.render(scene,camera);
    const sword=r.model.sword,body=r.model.textured.body;
    return {skinned:body.isSkinnedMesh&&body.visible,finite:body.skeleton.boneMatrices.every(Number.isFinite),
     grip:sword.parent===grip,blade:sword.getWorldPosition(new T.Vector3()).y,tip:r.model.tip.getWorldPosition(new T.Vector3()).y,
     visible:actor.root.visible,broken:w.broken,chest:(walker?w.nodes.chest:r.parts.torso).getWorldPosition(new T.Vector3()).y};
   };
  });
  for(const walker of [false,true]){
   let i=0;
   for(const frames of walker?[0,50,116,56]:[0,14,6,38,210]){
    const d=await page.evaluate(([w,f])=>sample(w,f),[walker,frames]);
    console.log(walker?'Walker':'Ronin',i,JSON.stringify(d));
    assert(d.visible&&Number.isFinite(d.chest));
    if(!walker){assert(d.skinned&&d.finite);assert.equal(d.grip,i<2);}
    if(walker&&i===3)assert(d.broken&&d.chest<4);
    if(!walker&&i===4)assert(d.chest<5&&d.blade<2);
    await page.screenshot({path:'/tmp/fall-'+(walker?'walker':'ronin')+(i++)+'.png'});
   }
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
