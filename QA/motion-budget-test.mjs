import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import fs from 'node:fs';
import * as T from '../dist/vendor/three.module.js';
import {Juice} from '../dist/juice.js';
import {HumanoidCharacter} from '../dist/humanoid-character.js';
import {BattleParticles} from '../dist/particle-batch.js';
import {DreadnoughtFX} from '../dist/dreadnought-fx.js';
registerHooks({resolve(name,ctx,next){
 return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);
}});
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {InfantryCrowd}=await import('../dist/infantry.js');
const asset=name=>new URL('../dist/city-assets/'+name,import.meta.url);
async function model(name){
 const b=fs.readFileSync(asset(name));
 return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
}
const soldier=await model('soldier.glb');
soldier.scene.userData.character={preserveMaterials:true};
const a=new HumanoidCharacter(soldier,{variant:'volt'}),v=new T.Vector3();
const mesh=a.meshes[0];assert.ok(mesh.isSkinnedMesh);
assert.equal(mesh.material.clone().onBeforeCompile,mesh.material.onBeforeCompile);
const vertex=i=>{a.root.updateMatrixWorld(true);mesh.skeleton.update();return mesh.getVertexPosition(i,v).clone();};
const rest=vertex(0);
a.update('Run',.24);
assert.ok(vertex(0).distanceTo(rest)>.005,'the weighted body moves');
const phase=()=>a.actions[a.current].time/a.clips.get(a.current).duration;
const run=phase();a.update('Walk',0);assert.ok(Math.abs(phase()-run)<1e-6);
for(let i=0;i<90;i++){
 a.update(['Run','Idle','Walk'][i%3],.025);
 const p=vertex(0);
 a.update(['Idle','Walk','Run'][i%3],0);
 assert.ok(vertex(0).distanceTo(p)<1e-5,'no jump on an interrupted transition');
 const live=Object.values(a.actions).filter(c=>c.isScheduled());
 assert.ok(Math.abs(live.reduce((sum,c)=>sum+c.getEffectiveWeight(),0)-1)<1e-6);
}
a.update('Run',.19);assert.equal(Object.values(a.actions).filter(c=>c.isScheduled()).length,1);
a.reset();assert.ok(rest.distanceTo(vertex(0))<1e-6);

// Exercise real weighted arms and the public infantry attachment transform.
// The soldier rig names differ from the optional licensed body.
for(const side of ['L','R'])for(const [label,joint] of [['Hand','hand'],['Forearm','forearm'],['UpperArm','upperarm']]){
 a.nodes['B_'+side+'_'+label]=a.nodes[joint+'_'+side.toLowerCase()];
}
const parts=await model('soldier-parts.glb'),motion=JSON.parse(fs.readFileSync(asset('soldier-motion.json')));
const crowd=new InfantryCrowd(new T.Scene(),parts,motion,{perTeam:[5,4]});
assert.deepEqual(crowd.batches.map(b=>b.weapon.count),[5,4]);
const weapon=crowd.soldiers[0].weaponMatrix.clone(),muzzle=new T.Vector3().fromArray(motion.muzzle);
a.root.position.copy(crowd.position());a.root.rotation.y=Math.PI/2;
a.update('Aim',.22);a.rifle(weapon);
const handle=new T.Vector3(-.1,1.29,.31).applyMatrix4(weapon);
assert.ok(a.hand('R').distanceTo(handle)<.003);
assert.ok(muzzle.applyMatrix4(weapon).distanceTo(handle)>.3);
const anchor=new T.Object3D();a.nodes.B_R_Hand.add(anchor);anchor.position.set(.02,0,0);
const before=vertex(0);let moved=0;
const samples=Array.from({length:100},(_,i)=>vertex(i*40));
a.arm('R',handle.clone().add(new T.Vector3(.14,.27,.1)));
for(let i=0;i<samples.length;i++)if(vertex(i*40).distanceTo(samples[i])>.01)moved++;
assert.ok(moved>0&&Number.isFinite(before.x));
assert.ok(Math.abs(anchor.getWorldPosition(v).distanceTo(a.hand('R'))-.02)<1e-5);

const samplesAt=hz=>{
 const j=new Juice();j.recoil(2,.25);j.kick(new T.Vector3(1,0,0),.13);
 for(let i=0;i<hz/5;i++)j.update(1/hz);
 return [j.pitch.x,j.pull.x,j.kickX.x];
};
for(const hz of [20,30,60,120])samplesAt(hz).forEach((x,i)=>assert.ok(Math.abs(x-samplesAt(60)[i])<1e-7));
const scene=new T.Scene(),particles=new BattleParticles(scene);
const list=Array.from({length:200},()=>({kind:'spark',v:new T.Vector3(1,2,3),p:new T.Vector3(),size:1,life:.5,max:.5,scale:1}));
particles.update(list,.1);assert.equal(particles.spark.mesh.geometry.instanceCount,140);
particles.update(list,.5);assert.equal(list.length,0);assert.equal(particles.spark.mesh.visible,false);
const ship=new DreadnoughtFX(scene);
for(let i=0;i<230;i++)ship.smoke(new T.Vector3(),2,1,3);
ship.update(.2);const batch=ship.smokeBatch;
assert.equal(batch.mesh.geometry.instanceCount,220);assert.ok(Math.abs(batch.color.getW(0)-.56)<1e-6);
ship.clear();assert.equal(batch.mesh.visible,false);ship.update(.1);assert.equal(batch.mesh.visible,false);
console.log('PASS weighted motion, attachment, camera frame-rate parity, infantry and FX budgets');
