import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
const {aimWeapon,targetShape}=await import('../dist/luxmancer.js');
// Light Volley comets target the Siege Walker's weapons, not its hull.
const shape=(part,x,y,z)=>({part,center:new T.Vector3(x,y,z),half:{x:1,y:1,z:1}});
const walker={shapes:[shape('hull',0,10,0),shape('forearm_r',6,12,0),shape('rocket_pod',-6,18,0),shape('plasma_cannon',0,20,3)]};
const origin=new T.Vector3(0,3,-60),dir=n=>n.clone().sub(origin).normalize();
assert.equal(aimWeapon(walker,origin,dir(new T.Vector3(6,12,0))).part,'forearm_r','aims at the weapon nearest the crosshair');
assert.equal(aimWeapon(walker,origin,dir(new T.Vector3(-5,17,0))).part,'rocket_pod');
assert.equal(aimWeapon(walker,origin,dir(new T.Vector3(0,10,0)),new Set(['forearm_r','rocket_pod','plasma_cannon'])),null,'no weapon left to claim');
const second=aimWeapon(walker,origin,dir(new T.Vector3(6,12,0)),new Set(['forearm_r']));assert.notEqual(second.part,'forearm_r','a second lock on the same walker takes a different weapon');
assert.equal(targetShape(walker,'plasma_cannon').part,'plasma_cannon');
const destroyed={shapes:[shape('hull',0,10,0),shape('rocket_pod',-6,18,0)]};assert.equal(targetShape(destroyed,'forearm_r').part,'rocket_pod','falls back to another live weapon when the chosen one is destroyed');
const bare={shapes:[shape('hull',0,10,0)]};assert.equal(targetShape(bare,'plasma_cannon').part,'hull','no weapons left: the hull');
const bruiser={shapes:[{center:new T.Vector3(1,1,1)}]};assert.equal(aimWeapon(bruiser,origin,dir(new T.Vector3(1,1,1))),null);assert.equal(targetShape(bruiser).center.x,1,'other robots are unchanged');
console.log('PASS Light Volley targets Siege Walker weapons (nearest to crosshair, distinct per lock, fallbacks)');
