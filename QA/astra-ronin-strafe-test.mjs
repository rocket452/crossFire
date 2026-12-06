// Ronin's gait has only forward steps, so while repositioning (cover, approach) he must turn to face where he is walking, not strafe sideways.
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {UnitDamage} from '../dist/combat-collision.js';
import {AstraRonin} from '../dist/astra-ronin.js';
const hero={alive:true,kind:'hero',shapes:[{center:new THREE.Vector3(0,1.5,40)}]};
const r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{id:'strafe-ronin',getTargets:()=>[hero],visible:()=>true,trace:()=>null,onHeroHit:()=>{}});
r.spawnPosition={x:0,y:.1,z:0};r.reset();r.spawn();r.cooldown=99;r.guardCooldown=99;
r.coverTime=30;r.coverGoal=new THREE.Vector3(-30,.1,0);r.pickCover=()=>r.coverGoal;
r.chooseTarget=()=>{r.targetVisible=true;r.lastSeen=hero.shapes[0].center.clone();};// hero in plain sight, so he repositions to cover while keeping watch
let walked=0,worst=0;
for(let i=0;i<150;i++){r.cooldown=99;r.guardCooldown=99;const before=r.root.position.clone();r.update(1/60,i/60);const d=r.root.position.clone().sub(before).setY(0);
 if(i>45&&d.length()>1e-3&&r.moving){walked++;const e0=0;const e=Math.abs(Math.atan2(Math.sin(r.root.rotation.y-Math.atan2(d.x,d.z)),Math.cos(r.root.rotation.y-Math.atan2(d.x,d.z))));worst+=e;}}
assert(walked>40,'he kept walking ('+walked+' frames)');
assert(worst/walked<.45,"body faces his walking direction while moving, mean error "+(worst/walked).toFixed(2)+" rad");
console.log('PASS Astra Ronin faces his walking direction instead of strafing',{walked,meanYawError:+(worst/walked).toFixed(2)});
