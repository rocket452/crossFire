// Run after rebuilding the four private armor files. No geometry leaves this process.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import fs from 'node:fs';
import * as T from '../dist/vendor/three.module.js';
import {HumanoidCharacter} from '../dist/humanoid-character.js';
registerHooks({resolve(s,c,next){
 return s==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(s,c);
}});
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
for(const [file,previousVertices,previousDraws] of [
 ['volt-armored',6828,10],['violet-armored',6828,11],['rift-armored',7296,13],['luxmancer',6894,16]
]){
 const bytes=fs.readFileSync(new URL('../dist/city-assets/licensed-characters/'+file+'.glb',import.meta.url));
 const model=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const actor=new HumanoidCharacter(model),other=new HumanoidCharacter(model);
 assert.equal(actor.clips.size,17);
 assert.equal(actor.bones.length,53);
 assert.ok(actor.meshes.length<=previousDraws,"stay within the original draw budget");
 const rigs=new Set(actor.meshes.map(m=>m.skeleton));
 assert.equal(rigs.size,1,'one skeleton per actor');
 assert.ok(!rigs.has(other.meshes[0].skeleton));
 const idle=other.hand();
 let vertices=0;
 for(const mesh of actor.meshes){
  const g=mesh.geometry;
  assert.ok(g.index,'indexed primitive');
  vertices+=g.attributes.position.count;
  for(const index of g.index.array)assert.ok(index<g.attributes.position.count);
  for(let i=0;i<g.attributes.position.count;i++){
   const weights=new T.Vector4().fromBufferAttribute(g.attributes.skinWeight,i);
   assert.ok(Math.abs(weights.manhattanLength()-1)<1e-5);
  }
 }
 assert.ok(vertices<previousVertices);
 for(const pose of ['Run','Walk','Jump']){
  assert.ok(actor.clips.has(pose));
  actor.update(pose,.23);
  actor.arm('R',new T.Vector3(-.21,1.33,.48));
  assert.ok(other.hand().distanceTo(idle)<1e-7);
  const p=new T.Vector3();
  let nearest=Infinity;
  const hand=actor.hand();
  for(const mesh of actor.meshes){
   const g=mesh.geometry;
   for(let i=0;i<g.attributes.position.count;i++){
    mesh.localToWorld(mesh.getVertexPosition(i,p));
    assert.ok(Number.isFinite(p.lengthSq()));
    nearest=Math.min(nearest,p.distanceTo(hand));
   }
  }
  assert.ok(nearest<.09,'hand attachment lies near the posed mesh');
 }
 console.log('PASS',file,{vertices,triangles:actor.triangles,materials:actor.meshes.length,rigs:rigs.size});
}
