// Mouse-look spike filter (dist/hero-camera.js LookFilter): a single bogus pointer-lock jump of hundreds of pixels used
// to spin the view ~180° in one frame. Also checks that a camera pulled in by a wall behind the hero keeps looking the
// way the hero faces.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {LookFilter,LOOK_FILTER as C,heroViewDirection} from '../dist/hero-camera.js';

let f=new LookFilter(),t=1000;const feed=(dx,dy=0)=>f.accept(dx,dy,t+=16);
// Normal movement passes.
for(const dx of [3,8,15,22,30,12,-5,-20])assert(feed(dx),'normal '+dx);
// A lone spike out of slow movement is dropped (Volt: 600 px × 0.005 = 3 rad ≈ 172°).
assert(!feed(600),'lone 600 px spike dropped');assert(!feed(-480,30),'lone -480 px spike dropped');assert(feed(10),'movement resumes');
// A fast flick that builds up still passes, even past the spike size.
f=new LookFilter();let turned=0;for(const dx of [20,45,90,160,260,380,420,300,150,60])if(feed(dx))turned+=dx;
assert.equal(turned,20+45+90+160+260+380+420+300+150+60,'a real flick is never clipped');
// Right after the pointer lock engages, the first events are ignored.
f=new LookFilter();f.lockedAt=t;assert(!f.accept(40,0,t+10),'settling after lock');assert(f.accept(40,0,t+C.settleMs+1));
// Bad numbers.
assert(!feed(NaN),'NaN dropped');
// All three heroes filter their mouse look.
for(const file of ['speedster.js','ninja-hero.js','manual-hero-controls.js']){const s=fs.readFileSync('dist/'+file,'utf8');assert(/LookFilter\(\)\)\.accept\(/.test(s),file);}

// Camera pulled in by a wall behind the hero: the view still points the hero's way (never flips backward).
const cam=new THREE.PerspectiveCamera(65,1.4,.08,1000),focus=new THREE.Vector3(0,1.65,0);
for(const [back,up] of [[5.8,2.2],[1,2.5],[.3,2.5],[.05,2.5],[-.2,2.5],[.05,-.5]])for(const pitch of [-1,-.44,0,.5,1]){cam.position.set(0,focus.y+up,-back);
 const d=heroViewDirection(cam,focus,0,pitch);assert(d.z>0,'faces forward with the boom at '+back+' m, pitch '+pitch);}
console.log('PASS look filter: lone spikes and post-lock jumps dropped, real flicks kept, all heroes filtered; pulled-in camera never looks backward');
