import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
globalThis.self??=globalThis; // GLTFLoader reaches for self.URL when it tries the browser-only textures.
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
// Guards the mission render fixes that avoid shader recompiles and per-frame program lookups: pooled
// Pyroclast/Titan/Dreadnought ground decals, effect point lights hidden by the light pool as soon as they join the scene,
// destructible shadow casters sharing the visible batch's program, and skipped zero-output Dreadnought glows.
const root=new URL('../dist/',import.meta.url).href;
const T=await import(root+'vendor/three.module.js');
const {PyroclastFX}=await import(root+'pyroclast-fx.js?v=r207x');
const {EffectLightPool}=await import(root+'effect-light-pool.js?v=r207x');
const {SpatialChunkBatch}=await import(root+'spatial-chunk-batch.js');
const {DreadnoughtModel}=await import(root+'dreadnought-model.js');
const {DREADNOUGHT}=await import(root+'dreadnought-config.js');
const {GLTFLoader}=await import(root+'vendor/GLTFLoader.js');
const fs=await import('node:fs');

{
 const scene=new T.Scene(),fx=new PyroclastFX(scene),at=new T.Vector3(3,1,4);
 const a=fx.decal('shock',at,2,.45);a.mesh.material.uniforms.opacity.value=.1;a.mesh.material.uniforms.progress.value=.7;
 const mesh=a.mesh,material=mesh.material,program=material.fragmentShader;
 fx.removeDecal(a);assert.equal(mesh.parent,null,'a removed decal leaves the scene');
 const b=fx.decal('shock',new T.Vector3(-2,5,1),3,.45);
 assert.equal(b.mesh,mesh,'the next decal of the same kind reuses the mesh');
 assert.equal(b.mesh.material,material,'and its material, so its shader program stays compiled');
 assert.equal(b.mesh.parent,fx.group);
 const u=b.mesh.material.uniforms;
 assert.deepEqual([u.progress.value,u.time.value,u.fade.value,u.opacity.value],[0,0,1,1],'uniforms start fresh');
 assert.deepEqual(b.mesh.position.toArray(),[-2,5.06,1]);assert.equal(b.mesh.scale.x,3);
 const w=fx.decal('warn',at,2,1e9);
 assert.notEqual(w.mesh.material,material,'each kind keeps its own shader');
 assert.equal(w.mesh.material.fragmentShader===program,false);
 assert.deepEqual(w.mesh.position.toArray(),[3,1.09,4]);assert.equal(w.mesh.scale.x,3);assert.equal(w.mesh.renderOrder,5);
 fx.removeDecal(b);fx.removeDecal(b);
 assert.deepEqual(fx.decals,[w],'removing a decal twice leaves the others alone');
 assert.equal(w.mesh.parent,fx.group);
 fx.decal('scorch',at,4,1);fx.update(2);assert.deepEqual(fx.decals,[w],'expired decals still go away on their own');
 fx.clear();assert.equal(fx.decals.length,0);assert.equal(fx.group.children.filter(o=>o.geometry===fx.decalGeometry).length,0);
}

{
 const scene=new T.Scene(),kept=new T.PointLight();scene.add(kept);
 const pool=new EffectLightPool(scene,{keep:[kept]});
 const light=new T.PointLight('#ff7a2a',0,60,2);scene.add(light);
 assert.equal(light.visible,false,'a point light added to the scene is hidden at once');
 assert.ok(pool.sources.includes(light));
 const group=new T.Group(),nested=new T.PointLight('#fff',0);group.add(nested);scene.add(group);
 assert.equal(nested.visible,false,'lights inside an added group are claimed too');
 scene.remove(light);scene.add(light);
 assert.equal(pool.sources.filter(l=>l===light).length,1,'re-adding a light does not register it twice');
 assert.equal(kept.visible,true,'kept lights stay real');
 assert.ok(pool.proxies.every(p=>p.visible&&p.parent===scene));
 light.intensity=5;light.position.set(1,2,3);scene.updateMatrixWorld();
 assert.equal(pool.sync(new T.PerspectiveCamera()),1);assert.equal(pool.proxies[0].intensity,5);
}
{
 // The zero-instance colour draw of the culled shadow casters must resolve to the visible batch's program.
 const scene=new T.Scene(),geometry=new T.BoxGeometry(1,1,1),material=new T.MeshStandardMaterial();
 const sections=Array.from({length:40},(_,i)=>({x:(i%8)*40,z:Math.floor(i/8)*40}));
 const batch=new SpatialChunkBatch(scene,geometry,material,sections);const m=new T.Matrix4();
 sections.forEach((p,i)=>batch.setMatrixAt(i,m.makeTranslation(p.x,0,p.z)));batch.seal();
 const sun=new T.DirectionalLight();sun.castShadow=true;sun.position.set(0,50,0);sun.target.position.set(0,0,0);Object.assign(sun.shadow.camera,{left:-30,right:30,top:30,bottom:-30});sun.shadow.camera.updateProjectionMatrix();sun.updateMatrixWorld(true);sun.target.updateMatrixWorld(true);
 SpatialChunkBatch.shadowLight=sun;const camera=new T.PerspectiveCamera();camera.position.set(0,10,40);camera.updateMatrixWorld(true);
 batch.prepare(camera);SpatialChunkBatch.shadowLight=null;
 assert.equal(batch.caster.parent,scene);assert.equal(batch.shadowMode,'culled');
 assert.ok(batch.main.instanceColor&&batch.caster.instanceColor,'both batches carry per-instance colour, so one program serves both');
 assert.equal(batch.caster.material,batch.main.material);
 batch.caster.onBeforeRender();assert.equal(batch.caster.count,0,'casters still submit no colour instances');
 batch.caster.onBeforeShadow();assert.ok(batch.caster.count>0&&batch.caster.count<batch.count);
}

{
 // Closed VLS hatches and hangar bay: their additive glow is exactly zero, so the draw is skipped.
 const quiet=console.error;console.error=(...a)=>{if(!/Couldn't load texture/.test(String(a[0])))quiet(...a);};
 const file=fs.readFileSync(new URL('../dist/city-assets/quaternius/imperial-dreadnought.glb',import.meta.url));
 const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');console.error=quiet;
 const ship=new DreadnoughtModel(gltf,DREADNOUGHT);
 const cells=()=>ship.vls.map(v=>v.cells.material.visible);
 assert.ok(ship.vls.length>0);assert.ok(cells().every(v=>!v),'closed hatches draw no cell glow');assert.equal(ship.hangar.bay.material.visible,false);
 ship.setHatches(.3);assert.ok(cells().every(v=>v));assert.ok(ship.vls.every(v=>v.cells.material.uniforms.level.value===.3&&v.cells.visible));
 ship.setBay(.5);assert.equal(ship.hangar.bay.material.visible,true);assert.equal(ship.hangar.bay.material.uniforms.level.value,.5);
 ship.killVLS(ship.vls[0]);ship.setHatches(1);assert.equal(ship.vls[0].cells.visible,false,'a destroyed cell stays hidden');
 ship.setHatches(0);ship.setBay(0);assert.ok(cells().every(v=>!v));assert.equal(ship.hangar.bay.material.visible,false);
 ship.reviveVLS(ship.vls[0]);assert.equal(ship.vls[0].cells.visible,true);
}
console.log('shader churn test passed');
