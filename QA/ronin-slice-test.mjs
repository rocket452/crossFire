import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {AstraRoninModel} from '../dist/astra-ronin-model.js';
import {RONIN} from '../dist/astra-ronin.js';

const root=new THREE.Group(),model=new AstraRoninModel(root,RONIN);
const anim=model.animation,{geometry,material}=anim.ribbon;
const {position,uv}=geometry.attributes;
assert(material.forceSinglePass&&!material.depthWrite);
for(const hz of [30,60,120,240]){
 model.reset();
 let previous;
 for(let i=0;i<hz/2;i++){
  root.position.x=i/hz*6;root.rotation.y=i/hz*3;
  anim.updateRibbon(1/hz,true,{});
  const tip=model.tip.getWorldPosition(new THREE.Vector3());
  if(i){
   assert(anim.ribbon.visible);
   assert(geometry.drawRange.count<=geometry.index.count);
   const worldTip=j=>root.localToWorld(new THREE.Vector3().fromBufferAttribute(position,j));
   assert(worldTip(1).distanceTo(tip)<.001);
   assert(worldTip(5).distanceTo(previous)<.001);
   assert.equal(uv.getX(1),0);
   assert(uv.getX(5)>0);
  }
  previous=tip;
 }
 for(let i=0;i<hz*.2;i++)anim.updateRibbon(1/hz,false,{});
 assert(!anim.ribbon.visible);
 assert.equal(anim.history.length,0);
}
console.log('PASS Ronin slice follows the cutting edge, leaves a world-space trail and fades');
