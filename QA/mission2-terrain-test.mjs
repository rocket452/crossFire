import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {Mission2Terrain,mission2MovementBounds} from '../dist/mission2-map.js';
import {DestructionWorld} from '../dist/destruction.js';
import {RunnerMotion} from '../dist/runner-motion.js';

// Exercise the shipping map. The larger legacy layout is covered in mission2-test.
const world=new DestructionWorld(),terrain=new Mission2Terrain(new THREE.Scene(),world);
const rock=terrain.group.getObjectByName('Mission 2 sandstone');
assert.equal(rock.geometry.groups.length,2);
assert(rock.geometry.index.count/3<20000);
assert(terrain.sections.length<=182);
rock.updateMatrixWorld();
function surface(x,y,z){
 const ray=new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(0,-1,0));
 return ray.intersectObject(rock)[0]?.point.y;
}
for(const [x,z,top] of [[-53,-287,43],[55,-277,46],[122,-363,48],[-95,-184,40],[57,-297,39]]){
 assert(terrain.tops().some(t=>t.top===top&&x>t.minX&&x<t.maxX&&z>t.minZ&&z<t.maxZ));
 assert(terrain.boxes().some(t=>t.top===top&&x>t.minX&&x<t.maxX&&z>t.minZ&&z<t.maxZ));
 for(const dx of [-4,0,4])assert(Math.abs(surface(x+dx,80,z)-top)<.001);
}
assert.equal(surface(57,33,-297),undefined);
assert(!terrain.sections.some(c=>c.bounds.containsPoint(new THREE.Vector3(57,2,-297))));
for(const hz of [30,60,120]){
 for(const [x,z,top] of [[-53,-242,43],[55,-214,46],[122,-333,48],[-95,-226,40],[135,-134,60]]){
  const m=new RunnerMotion();m.bounds=mission2MovementBounds();
  m.reset({x,y:.08,z});m.yaw=x===-95?0:Math.PI;
  for(let frame=0;frame<6*hz&&!m.roofs;frame++)m.step({forward:1,boost:true,player:true},1/hz,world.chunks);
  assert(m.roofs&&Math.abs(m.position.y-top)<.3,`Volt crest at x=${x}, ${hz} Hz`);
 }
}
console.log('PASS Mission 2 sandstone, flight and blink surfaces, underpass and Volt climbs');
