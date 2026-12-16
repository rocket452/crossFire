// Fallen robots rebound slightly instead of sticking to the ground: a link landing hard bounces to roughly a fifth of its
// impact speed (no ball-like bouncing), and a gentle touch-down does not bounce at all.
import assert from 'node:assert/strict';
import * as C from '../dist/vendor/cannon-es.js';
import * as T from '../dist/vendor/three.module.js';
import {connectRobot} from '../dist/robot-joints.js?v=1';
const run=drop=>{
 const world=new C.World({gravity:new C.Vec3(0,-9.81,0)});world.defaultContactMaterial.restitution=.07;
 const ground=new C.Body({mass:0,shape:new C.Plane()});ground.quaternion.setFromEuler(-Math.PI/2,0,0);world.addBody(ground);
 const mk=y=>{const b=new C.Body({mass:200,shape:new C.Box(new C.Vec3(.5,.5,.5)),position:new C.Vec3(0,y,0)});b.collisionFilterGroup=2;b.collisionFilterMask=~2;world.addBody(b);return b;};
 const torso=mk(drop+.5),head=mk(drop+1.7);
 const parts={torso:{getWorldPosition:v=>v.set(0,drop+1.1,0)},head:{getWorldPosition:v=>v.set(0,drop+1.1,0)}};
 connectRobot({parts},new Map([['torso',{body:torso}],['head',{body:head}]]));
 let impact=0,peakAfter=0,landed=false,bounces=0,prev=0;
 for(let i=0;i<600;i++){
  const vy=torso.velocity.y;world.step(1/120);
  if(!landed&&vy<-.5&&torso.velocity.y>-.3){landed=true;impact=-vy;}
  if(landed){peakAfter=Math.max(peakAfter,torso.velocity.y);if(prev<.2&&torso.velocity.y>=.2)bounces++;}
  prev=torso.velocity.y;
 }
 return {impact,peakAfter,bounces};
};
const hard=run(4);assert.ok(hard.impact>5,'hard landing '+hard.impact);
assert.ok(hard.peakAfter>hard.impact*.1&&hard.peakAfter<hard.impact*.4,`rebound ${hard.peakAfter.toFixed(2)} of ${hard.impact.toFixed(2)}`);
assert.ok(hard.bounces<=2,'settles within a couple of hops, not a ball');
const soft=run(.12);assert.ok(soft.peakAfter<.4,'a gentle touch-down does not bounce: '+soft.peakAfter);
console.log('PASS robot rebound',JSON.stringify({hard,soft:soft.peakAfter}));
