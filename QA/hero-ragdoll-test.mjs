// Ragdoll knockdown on the real weighted Explosive humanoid rig (needs the private licensed character runtime).
// Checks:
// - a launch flings the body high and far, tumbling (head and feet trade places), and it settles on the ground;
// - the joints keep their bone lengths, no joint passes under the ground, and the skinned rig stays finite;
// - it lies still, blends into the GetUp clip and ends standing at the body's resting place;
// - walls stop and bounce it back; a roof holds it until it slides off the edge, then it falls to the street;
// - a short grace period after getting up, and immunity for HERO_RAGDOLL.immunity (10) s after each knockdown;
// - the Astra Ronin's sword hit calls knockdown with a launch away from it (and shoves heroes without a ragdoll).
// Run: node QA/hero-ragdoll-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
globalThis.self??=globalThis;
const THREE=await import('../dist/vendor/three.module.js');const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {HumanoidCharacter}=await import('../dist/humanoid-character.js');const {HeroRagdoll,HERO_RAGDOLL}=await import('../dist/hero-ragdoll.js');
const load=f=>{const b=fs.readFileSync(new URL('../dist/city-assets/licensed-characters/'+f,import.meta.url));return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const gltf=await load('volt-armored.glb');
function make(height=2.59){const root=new THREE.Group(),ch=new HumanoidCharacter(gltf,{variant:'volt',height});root.add(ch.root);ch.update('Run',.5);root.updateMatrixWorld(true);return{root,ch,rag:new HeroRagdoll(ch,root)};}
const world=(over={})=>{HeroRagdoll.world={ground:()=>0,trace:()=>null,...over};};
const LIMBS=[['B_L_UpperArm','B_L_Forearm'],['B_L_Forearm','B_L_Hand'],['B_R_Thigh','B_R_Calf'],['B_R_Calf','B_R_Foot'],['B_Pelvis','B_Neck'],['B_L_UpperArm','B_R_UpperArm']];
function run(r,{seconds=9,each=()=>{}}={}){const phases=[];let f=0;for(;f<seconds*60;f++){const s=r.rag.update(1/60);const ph=r.rag.phase;if(phases.at(-1)!==ph)phases.push(ph);each(s,f);if(s?.done)break;}return{phases,frames:f};}
// 1. Open ground: flung, tumbles, settles, gets up.
{world();const r=make(),n=r.ch.nodes,len={};for(const [a,b] of LIMBS)len[a+b]=r.ch.world(a).distanceTo(r.ch.world(b));
 assert(r.rag.start(V(0,10,20)),'knockdown starts');assert(!r.rag.start(V(0,10,20)),'no second launch while down');
 let flipped=false,lowest=Infinity,stretch=0,finite=true;
 const result=run(r,{each:(s,f)=>{if(r.rag.phase==='tumble'||r.rag.phase==='rest'){r.root.updateMatrixWorld(true);const head=r.ch.world('B_Head'),feet=r.ch.world('B_L_Foot');if(head.y<feet.y-.2)flipped=true;
   for(const [a,b] of LIMBS)stretch=Math.max(stretch,Math.abs(r.ch.world(a).distanceTo(r.ch.world(b))/len[a+b]-1));
   for(const q of r.rag.points.values())lowest=Math.min(lowest,q.p.y);}
  for(const b of r.ch.bones){b.updateMatrixWorld(true);if(!b.matrixWorld.elements.every(Number.isFinite))finite=false;}}});
 const d=r.rag.diagnostics();
 assert.deepEqual(result.phases,['tumble','rest','getup',null],'tumble → rest → get up: '+result.phases);
 assert(d.peak>3,'flung high: pelvis peak '+d.peak);assert(d.travel>8,'flung far: '+d.travel+' m');assert(flipped,'tumbles head over heels');
 assert(stretch<.06,'bones keep their lengths (max stretch '+(stretch*100).toFixed(1)+'%)');assert(lowest>-.02,'no joint under the ground ('+lowest.toFixed(3)+')');assert(finite,'finite skinned rig');
 const seconds=result.frames/60;assert(seconds>1.8&&seconds<6,'back up after '+seconds.toFixed(2)+' s');
 r.root.updateMatrixWorld(true);const pelvis=r.ch.world('B_Pelvis');assert(pelvis.y>.6*.85*2.59/1.86,'standing again (pelvis '+pelvis.y.toFixed(2)+' m)');
 assert(Math.hypot(pelvis.x-r.root.position.x,pelvis.z-r.root.position.z)<.6,'root under the body');assert(r.root.position.z>8,'gets up where he landed ('+r.root.position.z.toFixed(1)+')');
 assert(!r.rag.start(V(0,10,20))&&r.rag.grace>0&&r.rag.immune,'grace period after getting up');
 // Immunity: no new knockdown until HERO_RAGDOLL.immunity seconds after the first one, then it works again.
 const since=seconds;let t=since;for(;t<HERO_RAGDOLL.immunity-.05;t+=1/60){r.rag.update(1/60);assert(!r.rag.start(V(0,5,5)),'immune '+t.toFixed(2)+' s after the knockdown');}
 for(let i=0;i<12;i++)r.rag.update(1/60);assert(!r.rag.immune&&r.rag.start(V(0,5,5)),'can be knocked down again once the '+HERO_RAGDOLL.immunity+' s immunity ends');
 assert(Math.abs(r.rag.immunity-HERO_RAGDOLL.immunity)<1e-9,'a new knockdown restarts the immunity');r.rag.cancel();assert(!r.rag.immune,'cancel (reset) clears it');
 console.log('open ground',JSON.stringify({...d,seconds:+seconds.toFixed(2)}));}
// 2. A wall 6 m away stops the body and throws it back.
{world({trace:(a,b)=>a.z<6&&b.z>=6?{kind:'building',point:{x:a.x+(b.x-a.x)*(6-a.z)/(b.z-a.z),y:a.y,z:6}}:null});const r=make();r.rag.start(V(0,6,24));let maxZ=-Infinity;
 run(r,{each:()=>{maxZ=Math.max(maxZ,r.rag.points.get('B_Pelvis').p.z);}});const d=r.rag.diagnostics();
 assert(d.bounces>=1&&maxZ<6.05,'stops at the wall (max z '+maxZ.toFixed(2)+', bounces '+d.bounces+')');console.log('wall',JSON.stringify({maxZ:+maxZ.toFixed(2),bounces:d.bounces}));}
// 3. A roof (10 m up, 8 m square) holds the body until it slides off; then it lands on the street.
{const roof=(a,b)=>Math.abs(a.x)<4&&Math.abs(a.z)<4&&a.y>=10&&b.y<10?{kind:'building',point:{x:a.x,y:10,z:a.z}}:null;world({trace:roof});
 const r=make();r.root.position.set(0,10,0);r.root.updateMatrixWorld(true);r.rag.start(V(0,4,3),{spin:2});let onRoof=0;
 run(r,{seconds:10,each:()=>{if(r.rag.groundY===10)onRoof++;}});const d=r.rag.diagnostics();
 assert(onRoof>10,'lands on the roof first');console.log('roof',JSON.stringify({onRoof,ground:d.ground,pelvis:d.pelvis}));
 const r2=make();r2.root.position.set(0,10,3);r2.root.updateMatrixWorld(true);r2.rag.start(V(0,6,18));run(r2,{seconds:10});
 assert(r2.rag.groundY===0&&r2.root.position.y<.05,'flung off the roof edge onto the street');}
// 3b. Full-strength sword launches (the Ronin's knockdown config): the hero really flies; the playfield edge bounces
// him back; a long fall never starts the get-up in mid-air.
{const {RONIN}=await import('../dist/astra-ronin.js');const K=RONIN.knockdown;world();
 for(const kind of ['sweep','overhead','dash']){const r=make(),k=K[kind];r.rag.start(V(0,k.lift,k.speed));const res=run(r,{seconds:12});const d=r.rag.diagnostics();
  assert.deepEqual(res.phases,['tumble','rest','getup',null],kind+' phases '+res.phases);
  const want={sweep:[30,5],overhead:[20,12],dash:[35,4]}[kind];
  assert(d.travel>want[0]&&d.peak>want[1],kind+' flies: '+d.travel.toFixed(1)+' m far, '+d.peak.toFixed(1)+' m high');
  console.log(kind,JSON.stringify({travel:+d.travel.toFixed(1),peak:+d.peak.toFixed(1),seconds:+(res.frames/60).toFixed(2)}));}
 world({bounds:()=>({minX:-50,maxX:50,minZ:-50,maxZ:12})});const r=make();r.rag.start(V(0,K.sweep.lift,K.sweep.speed));let maxZ=-Infinity;
 run(r,{seconds:12,each:()=>{maxZ=Math.max(maxZ,r.rag.points.get('B_Pelvis').p.z);}});
 assert(maxZ<12.05&&r.rag.diagnostics().bounces>=1&&r.root.position.z<12.05,'stays inside the playfield (max z '+maxZ.toFixed(2)+')');
 world();const high=make();high.root.position.set(0,60,0);high.root.updateMatrixWorld(true);high.rag.start(V(0,K.overhead.lift,4));let airGetUp=false;
 run(high,{seconds:14,each:()=>{if(high.rag.phase==='getup'&&high.root.position.y>.5)airGetUp=true;}});
 assert(!airGetUp&&high.root.position.y<.05,'a long fall lands before getting up');}
// 4. The Ronin's sword hit: knockdown away from him, a shove for heroes without a ragdoll.
{const {AstraRonin}=await import('../dist/astra-ronin.js');const {UnitDamage}=await import('../dist/combat-collision.js');
 const calls=[],shoves=[],hero={root:new THREE.Group(),motion:{velocity:V()},knockdown:(v,o)=>{calls.push({v:v.clone(),source:o.source});return true;}};
 const plain={root:new THREE.Group(),motion:{velocity:V(),applyKnockback:v=>shoves.push(v.clone())}};
 const unit=(e,id,z)=>({id,kind:'hero',alive:true,entity:e,shapes:[{center:V(0,1.4,z),half:{x:.5,y:1,z:.5}}]});
 const units=[unit(hero,'a',8),unit(plain,'b',9)];
 const r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{getTargets:()=>units,visible:()=>true,isPathClear:()=>true,onEvent(){},spawnPosition:{x:0,y:0,z:0}});r.reset();r.spawn();
 r.overhead=false;r.struck=new Set();r.strike({ignoreBuildings:true,damage:10});
 assert.equal(calls.length,1,'knockdown called once');const v=calls[0].v,k=r.config.knockdown.sweep;
 assert(v.z>k.speed*.9&&Math.abs(v.y-k.lift)<1e-6&&calls[0].source==='astra-ronin','launched away from the Ronin and up '+v.toArray().map(x=>+x.toFixed(1)));
 assert(shoves.length===1&&shoves[0].z>0,'hero without a ragdoll is shoved');assert.equal(r.diagnostics().knockdowns,1);
 // A hero inside its knockdown immunity answers 'immune': no knockdown counted, no shove.
 {const immune={root:new THREE.Group(),motion:{velocity:V(),applyKnockback:v=>shoves.push(v.clone())},knockdown:()=>'immune'},count=r.diagnostics().knockdowns,n=shoves.length;
  units.length=0;units.push(unit(immune,'c',8));r.struck=new Set();r.strike({ignoreBuildings:true,damage:10});
  assert(r.diagnostics().knockdowns===count&&shoves.length===n,'an immune hero is neither knocked down nor shoved');}
 console.log('ronin',JSON.stringify({launch:v.toArray().map(x=>+x.toFixed(1)),shove:shoves[0].toArray().map(x=>+x.toFixed(1))}));}
// Facing after the get-up: heroes copy the returned yaw into rotation.y only, so the root must be left as a pure yaw
// (a quaternion turn past ±90° decomposes to x=z=π and flipped the hero to face backwards while running).
{world();const yaws=[];
 for(const dir of [[0,20],[20,0],[0,-20],[-20,0],[14,-14],[-14,14]]){const r=make();r.rag.start(V(dir[0],10,dir[1]));let out=null;run(r,{seconds:14,each:s=>{if(s?.done)out=s;}});
  assert(out,'gets up');assert(Math.abs(r.root.rotation.x)<1e-6&&Math.abs(r.root.rotation.z)<1e-6,'pure yaw root after get-up ('+r.root.rotation.x.toFixed(2)+','+r.root.rotation.z.toFixed(2)+')');
  r.root.rotation.y=out.yaw;const fwd=V(0,0,1).applyQuaternion(r.root.quaternion);assert(Math.abs(Math.atan2(fwd.x,fwd.z)-Math.atan2(Math.sin(out.yaw),Math.cos(out.yaw)))<1e-4,'faces the returned yaw');yaws.push(out.yaw);}
 assert(yaws.some(y=>Math.abs(y)>Math.PI/2),'covers headings past ±90°: '+yaws.map(y=>y.toFixed(2)));}
console.log('PASS hero ragdoll knockdown: flung, tumbling, bone lengths kept, ground/wall/roof contact, get-up, grace, Ronin sword launch');
