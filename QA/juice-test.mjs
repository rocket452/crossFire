// Combat feel: per-hit freeze table, shake that stacks, camera offsets that always restore, hit reactions. node QA/juice-test.mjs
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {Juice,JUICE} from '../dist/juice.js';
import {HitReact,HIT_REACT} from '../dist/hit-react.js';
const camera=new THREE.PerspectiveCamera(60,1.6,.1,500);camera.position.set(3,4,5);camera.lookAt(0,1,0);camera.updateMatrixWorld();
const j=new Juice(),cam={position:camera.position};
// rapid-fire weapons never freeze; heavy hits do, with the documented durations
for(const kind of ['ninja-shuriken','solar','comet','laser-grind','welding'])assert.equal(j.reactive(kind),false,kind+' must not freeze');
j.hit({kind:'ninja-shuriken',damage:10});assert.equal(j.stop,0);
j.hit({kind:'ninja-slash',damage:10});assert.ok(Math.abs(j.stop-.05)<1e-9,'slash 50 ms');
j.stop=0;j.t=10;j.hit({kind:'ninja-dash',damage:10,killed:true});assert.ok(Math.abs(j.stop-.07)<1e-9,'dash kill 70 ms');
j.stop=0;j.t=20;j.hit({kind:'sky-strike',damage:10});assert.ok(Math.abs(j.stop-.09)<1e-9,'sky strike 90 ms');
j.stop=0;j.t=30;j.hit({kind:'lance',damage:10,weak:true});assert.ok(Math.abs(j.stop-.08)<1e-9,'lance weak spot 80 ms');
// back-to-back light freezes are rate limited, heavy ones bypass the gap
j.stop=0;j.t=40;j.freeze(.05);j.stop=0;j.t=40.1;assert.equal(j.freeze(.05),false);assert.equal(j.freeze(.11),true);
// freeze counts down in real time
j.stop=.05;j.update(.03);assert.ok(j.frozen);j.update(.03);assert.equal(j.frozen,false);
// trauma stacks (capped), decays, and a distant source barely registers
const s=new Juice();s.trauma(.35);s.trauma(.35);assert.ok(Math.abs(s.traumaValue-.7)<1e-9,'two hits stack');s.trauma(.9);assert.equal(s.traumaValue,1,'capped at 1');
const far=new Juice();far.trauma(.6,{at:new THREE.Vector3(300,0,0),range:60,camera:cam});assert.equal(far.traumaValue,0,'out of range: no shake');
for(let i=0;i<30;i++)s.update(1/60);assert.ok(s.traumaValue<.75&&s.traumaValue>.2,'decays about 1.6/s');
// camera offsets apply and restore exactly
const q0=camera.quaternion.clone(),p0=camera.position.clone(),f0=camera.fov;
const c=new Juice();c.trauma(1);c.recoil(2.5,.15);c.charge(1);for(let i=0;i<20;i++)c.update(1/60);
c.begin(camera,1234);assert.ok(camera.quaternion.angleTo(q0)>0,'rotated while rendering');assert.ok(camera.fov<f0,'FOV squeezed while charging');c.end(camera);
assert.ok(camera.quaternion.angleTo(q0)<1e-5&&camera.position.distanceTo(p0)<1e-9&&camera.fov===f0,'camera restored after render');
// recoil settles
const r=new Juice();r.recoil(2.5);for(let i=0;i<20;i++)r.update(1/60);assert.ok(Math.abs(r.pitch.x)<.1,'recoil settled within ~330 ms');
// charge squeeze releases quickly
const ch=new Juice();for(let i=0;i<60;i++){ch.charge(1);ch.update(1/60);}assert.ok(ch.fov.x<-4,'squeezes toward 5 degrees');ch.release(true);for(let i=0;i<10;i++)ch.update(1/60);assert.ok(Math.abs(ch.fov.x)<.5,'snaps back in ~90 ms');
// hit reactions: light units lunge ~70% in 80 ms then return; heavy units tilt; both restore
const hr=new HitReact();assert.ok(Math.abs(hr.curve(.08)-.7)<.05,'70% of the travel by 80 ms');assert.ok(hr.curve(HIT_REACT.hold+HIT_REACT.back+.01)<1e-6);
const lightRoot=new THREE.Object3D(),bigRoot=new THREE.Object3D();lightRoot.position.set(0,2,10);bigRoot.position.set(5,0,10);
const scene=new THREE.Scene();scene.add(lightRoot,bigRoot);
hr.hit({entity:{root:lightRoot},alive:true,maxHealth:40},new THREE.Vector3(0,2,0),1);hr.hit({entity:{root:bigRoot},alive:true,maxHealth:900},new THREE.Vector3(5,0,0),1);
const lp=lightRoot.position.clone(),bq=bigRoot.quaternion.clone();hr.begin(.08);
assert.ok(lightRoot.position.z-lp.z>.2,'light unit lunged away');assert.ok(bigRoot.quaternion.angleTo(bq)>.02,'heavy unit tilted');
hr.end();assert.ok(lightRoot.position.equals(lp)&&bigRoot.quaternion.angleTo(bq)<1e-5,'restored after render');
console.log('PASS juice: freeze table, trauma stacking, camera restore, recoil, charge squeeze, hit reactions');
