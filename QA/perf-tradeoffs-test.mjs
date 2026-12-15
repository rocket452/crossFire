import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Performance trade-off switches (dist/perf-tradeoffs.js): persistence, distant-unit LOD stepping, shadow trimming,
// the Dreadnought spark scale and the debris limits. The browser wiring is checked by QA/mission-perf-profile.cjs --perf all.
const store=new Map([['crossfire.perfTradeoffs',JSON.stringify({debris:true,bogus:true})]]);
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
const root=new URL('../dist/',import.meta.url).href;
const T=await import(root+'vendor/three.module.js');
// Use the exact module instance the simulation imports after each cache retag.
const worldSource=readFileSync(new URL('destruction.js',root),'utf8');
const [,perfModule]=worldSource.match(/from ['"](\.\/perf-tradeoffs\.js[^'"]*)['"]/);
const {perfTradeoffs,PERF_TRADEOFFS,perfTradeoffsHtml,lodStep,lodTick,lodFocus,trimShadows}=await import(new URL(perfModule,root));
const {DestructionWorld}=await import(root+'destruction.js');
const {LightningKit}=await import(root+'lightning-kit.js');

// Saved switches load; unknown keys are ignored; changes persist and notify.
assert.equal(PERF_TRADEOFFS.length,9);
assert.equal(perfTradeoffs.debris,true);assert.equal(perfTradeoffs.shadows,false);assert.equal('bogus' in perfTradeoffs,false);
const heard=[];const off=perfTradeoffs.onChange((id,on)=>heard.push(id+':'+on));
perfTradeoffs.set('unitLod',true);perfTradeoffs.set('nope',true);off();
assert.deepEqual(heard,['unitLod:true']);assert.equal(JSON.parse(store.get('crossfire.perfTradeoffs')).unitLod,true);
assert.equal(perfTradeoffs.active(),'4,5');
assert.equal((perfTradeoffsHtml().match(/data-perf=/g)||[]).length,9);

// Distant-unit LOD: near units update every frame; far ones skip frames and get the skipped time later.
{
 lodFocus.set(0,0,0);
 const near={root:new T.Object3D()},far={root:new T.Object3D()},veryFar={root:new T.Object3D()};
 far.root.position.set(90,0,0);veryFar.root.position.set(300,0,0);for(const u of [near,far,veryFar])u.root.updateMatrixWorld(true);
 const totals=new Map([[near,[0,0]],[far,[0,0]],[veryFar,[0,0]]]);
 for(let f=0;f<40;f++){lodTick();for(const [u,t] of totals){const step=lodStep(u,1/60);if(step){t[0]++;t[1]+=step;}}}
 const [nearN,nearT]=totals.get(near),[farN,farT]=totals.get(far),[vfN,vfT]=totals.get(veryFar);
 assert.equal(nearN,40);assert.equal(farN,20);assert.equal(vfN,10);
 for(const [u,[,t]] of totals)assert.ok(Math.abs(t+(u.__lodCarry||0)-40/60)<1e-9,'no time is lost');
 perfTradeoffs.set('unitLod',false);
 const carried={root:far.root,__lodCarry:.1};assert.ok(Math.abs(lodStep(carried,1/60)-(.1+1/60))<1e-9,'switching off flushes carried time');
 assert.ok(Math.abs(lodStep({},.016)-.016)<1e-9,'units without a root are never skipped');
}

// Shadow trim: small parts and far unit meshes stop casting; everything is restored when switched off.
{
 const scene=new T.Scene(),box=new T.BoxGeometry(1,1,1);
 const big=new T.Mesh(box);big.scale.setScalar(3);big.castShadow=true;
 const tiny=new T.Mesh(box);tiny.scale.setScalar(.3);tiny.castShadow=true;
 const unit=new T.Group(),body=new T.Mesh(box);body.scale.setScalar(3);body.castShadow=true;unit.add(body);unit.position.set(100,0,0);
 const nearUnit=new T.Group(),nearBody=new T.Mesh(box);nearBody.scale.setScalar(3);nearBody.castShadow=true;nearUnit.add(nearBody);nearUnit.position.set(10,0,0);
 const noShadow=new T.Mesh(box);noShadow.scale.setScalar(3);noShadow.castShadow=false;
 const batch=new T.InstancedMesh(box,new T.MeshBasicMaterial(),2);batch.scale.setScalar(.1);batch.castShadow=true;
 scene.add(big,tiny,unit,nearUnit,noShadow,batch);scene.updateMatrixWorld(true);
 perfTradeoffs.set('shadows',true);trimShadows(scene,new T.Vector3(),[unit,nearUnit]);
 assert.deepEqual([big,tiny,body,nearBody,noShadow,batch].map(o=>o.castShadow),[true,false,false,true,false,true]);
 tiny.castShadow=true;trimShadows(scene,new T.Vector3(),[unit,nearUnit]);assert.equal(tiny.castShadow,false,'game code turning it back on is remembered, still trimmed');
 perfTradeoffs.set('shadows',false);trimShadows(scene,new T.Vector3(),[unit,nearUnit]);
 assert.deepEqual([big,tiny,body,nearBody,noShadow,batch].map(o=>o.castShadow),[true,true,true,true,false,true]);
}

// Dreadnought spark scale: half the sparks, from half the pool.
{
 const kit=new LightningKit(new T.Group(),{arcs:1,glows:2,sparks:100});let scale=.5;kit.sparkScale=()=>scale;
 kit.spark(new T.Vector3(),80,5);assert.equal(kit.sparkCursor,40);
 kit.spark(new T.Vector3(),40,5);assert.equal(kit.sparkCursor,10,'the cursor wraps inside the smaller pool');
 let live=0;for(let i=50;i<100;i++)if(kit.sparkLife.getX(i)>0)live++;assert.equal(live,0);
 scale=1;kit.spark(new T.Vector3(),60,5);assert.equal(kit.sparkCursor,70);
}

// Less debris: limits follow the switch and the quality preset.
{
 const w=new DestructionWorld({maxDynamic:160,playerReserve:28});
 perfTradeoffs.set('debris',false);assert.equal(w.maxDynamic,160);assert.equal(w.debrisSeconds,9);const iterations=w.world.solver.iterations;
 perfTradeoffs.set('debris',true);assert.equal(w.maxDynamic,60);assert.equal(w.debrisSeconds,3);assert.ok(w.maxActiveDebris<=40);assert.equal(w.world.solver.iterations,Math.min(4,iterations));
 perfTradeoffs.set('debris',false);assert.equal(w.maxDynamic,160);assert.equal(w.world.solver.iterations,iterations);
}
console.log('perf trade-offs test passed');
