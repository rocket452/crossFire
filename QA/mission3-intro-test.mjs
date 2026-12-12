import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {Mission3Intro,MISSION3} from '../dist/mission3-battle.js';
// The descent cinematic pushes the camera in on Pyroclast and can be skipped (no DOM here, so the hint is a no-op).
const root={position:new THREE.Vector3(0,40,0),rotation:{y:0}},hero=new THREE.Vector3(0,0,30);
const intro=new Mission3Intro({getTarget:()=>root,getHero:()=>hero});
intro.start();assert(intro.active);
const dist=t=>{const {eye,look}=intro.pose(t);return {d:eye.distanceTo(look),eye,look};};
const a=dist(0),b=dist(MISSION3.descendSeconds/2),c=dist(MISSION3.descendSeconds);
assert(a.d>b.d&&b.d>c.d,'camera keeps pushing in: '+[a.d,b.d,c.d].map(v=>v.toFixed(1)));
assert(c.d<10,'ends on a close-up: '+c.d.toFixed(1));assert(a.d>30,'starts wide: '+a.d.toFixed(1));
assert(c.eye.z>root.position.z,'camera sits on the side facing the hero');
const cam=new THREE.PerspectiveCamera();intro.frame(cam);assert(cam.position.distanceTo(a.eye)<1e-6,'frame applies the pose');
for(let i=0;i<60*MISSION3.descendSeconds-2;i++)intro.update(1/60);assert(intro.active,'still playing before the descent ends');
for(let i=0;i<10;i++)intro.update(1/60);assert(!intro.active,'ends with the descent');
intro.start();assert(intro.skip()&&!intro.active,'skippable');assert.equal(intro.skip(),false,'skip does nothing once finished');
console.log('PASS Mission 3 descent cinematic: pushes in on Pyroclast, ends with the descent, skippable');
