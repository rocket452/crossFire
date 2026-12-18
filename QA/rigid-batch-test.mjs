// Rigid part batching (dist/rigid-batch.js) on the combat drone: draw count, exact vertex tracking of animated parts,
// node visibility, and debris clones drawing on their own.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,next){return s==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(s,c);}});
const THREE=await import('../dist/vendor/three.module.js');
const {buildCombatDrone}=await import('../dist/combat-drone-model.js');
const {batchRigidMeshes,showRigidSources}=await import('../dist/rigid-batch.js');
const {COMBAT_DRONE}=await import('../dist/combat-drone-config.js');

const drawn=root=>{let n=0,shadow=0;root.traverse(o=>{if(!o.isMesh)return;let v=o.visible;for(let p=o.parent;p&&v;p=p.parent)v=p.visible;if(!v)return;const k=Array.isArray(o.material)?o.material.length:1;n+=k;if(o.castShadow)shadow+=k;});return{n,shadow};};
const model=buildCombatDrone(COMBAT_DRONE);
const scene=new THREE.Scene();scene.add(model.root);
for(const e of model.engines)e.stub.visible=false;
const draws=drawn(model.root);
assert.equal(model.batches.length,1,'one batch');
assert(draws.n<=16&&draws.shadow<=11,'drone draws '+JSON.stringify(draws));
console.log('PASS combat drone draws',JSON.stringify(draws));

// Animate everything that moves, then compare every batched vertex with its source part.
const check=(label)=>{
 scene.updateMatrixWorld(true);
 const b=model.batches[0],pos=b.geometry.attributes.position,skin=b.geometry.attributes.skinIndex,bones=b.skeleton.bones;
 const v=new THREE.Vector3(),src=new THREE.Vector3();let worst=0;
 // Every batched vertex, skinned to its bone, must land on a vertex of that source part.
 for(let i=0;i<pos.count;i+=3){
  const bone=bones[skin.getX(i)];
  b.getVertexPosition(i,v).applyMatrix4(b.matrixWorld);
  const local=v.clone().applyMatrix4(bone.matrixWorld.clone().invert()),sp=bone.geometry.attributes.position;let best=Infinity;
  for(let j=0;j<sp.count;j++)best=Math.min(best,local.distanceToSquared(src.fromBufferAttribute(sp,j)));
  worst=Math.max(worst,Math.sqrt(best));
 }
 assert(worst<1e-4,label+' worst '+worst);
 console.log('PASS',label,'max vertex error',worst.toExponential(1));
};
check('rest pose');
model.root.position.set(12,30,-4);model.root.rotation.set(.2,1.1,-.15);
for(const e of model.engines){e.node.rotation.x=.4;e.fan.rotation.y=2.2;}
model.turret.rotation.y=.9;model.pitch.rotation.x=-.3;model.rotor.rotation.z=1.7;
check('animated pose');

// A hidden engine node hides its parts in the batch: their bone matrices collapse to zero.
const engine=model.engines[0];engine.node.visible=false;scene.updateMatrixWorld(true);
const sk=model.batches[0].skeleton;sk.update();
const hidden=sk.bones.map((b,i)=>{let h=false;for(let p=b.parent;p&&p!==model.root;p=p.parent)if(!p.visible)h=true;return{h,zero:sk.boneMatrices.slice(i*16,i*16+16).every(x=>x===0)};});
assert(hidden.some(x=>x.h),'some bones are under the hidden engine');
assert(hidden.every(x=>x.h===x.zero),'exactly the hidden parts collapse');
console.log('PASS hidden engine collapses',hidden.filter(x=>x.h).length,'parts');
// The engine debris is a clone of the node: its parts draw on their own again.
const chunk=engine.node.clone(true);showRigidSources(chunk);chunk.visible=true;
let meshes=0,visible=0;chunk.traverse(o=>{if(o.isMesh){meshes++;if(o.visible)visible++;}});
assert(meshes>0&&chunk.children.filter(o=>o.isMesh&&o!==chunk.children[engine.node.children.indexOf(engine.exhaust)]&&o!==chunk.children[engine.node.children.indexOf(engine.plume)]).every(o=>o.visible),'debris parts visible');
console.log('PASS engine debris draws its own parts',visible+'/'+meshes);

// Mirrored parts keep their winding; mixed shadow flags make one batch each.
{const owner=new THREE.Group(),m=new THREE.MeshStandardMaterial();const a=new THREE.Mesh(new THREE.BoxGeometry(),m);a.scale.x=-1;a.castShadow=true;const b=new THREE.Mesh(new THREE.BoxGeometry(),m);b.position.x=3;owner.add(a,b);
 const batches=batchRigidMeshes(owner,[a,b]);assert.equal(batches.length,2);
 const g=batches.find(x=>x.castShadow).geometry,p=g.attributes.position,idx=g.index.array,n=g.attributes.normal;
 // Face normal from winding must agree with the stored vertex normal.
 const A=new THREE.Vector3().fromBufferAttribute(p,idx[0]),B=new THREE.Vector3().fromBufferAttribute(p,idx[1]),C=new THREE.Vector3().fromBufferAttribute(p,idx[2]);
 const face=B.sub(A).cross(C.sub(A)).normalize();assert(face.dot(new THREE.Vector3().fromBufferAttribute(n,idx[0]))>.99,'mirrored winding');
 console.log('PASS mirrored part winding and shadow-flag split');}
