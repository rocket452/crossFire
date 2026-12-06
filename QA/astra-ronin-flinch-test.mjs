import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {UnitDamage} from '../dist/combat-collision.js';
import {AstraRonin,RONIN} from '../dist/astra-ronin.js';
// The Ronin flinches on a hit, then not again until the cooldown has run out (hits still hurt).
const r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{id:'evac-raider-ronin',getTargets:()=>[],visible:()=>true,trace:()=>null});
r.spawnPosition={x:0,y:.1,z:0};r.reset();r.spawn();
for(let i=0;i<30;i++)r.update(1/60,i/60);
assert(RONIN.flinchCooldown>=2,'cooldown is configured');
assert.equal(r.modifyDamage(10,null,'torso'),10,'damage is not reduced');assert.equal(r.flinch,0,'body hits never flinch');assert.equal(r.modifyDamage(10,null,'head'),15,'headshots deal 1.5x');assert(r.flinch>0,'first headshot flinches');
let flinches=1,previous=r.flinch,t=0.5;
// Hit him every 0.2 s for 2 s: the flinch timer decays, and no new flinch may start inside the cooldown.
for(let i=0;i<12;i++){for(let k=0;k<12;k++){r.update(1/60,t);t+=1/60;}const before=r.flinch;assert.equal(r.modifyDamage(10,null,'head'),15);if(r.flinch>before+1e-6)flinches++;}
assert.equal(flinches,1,'no second flinch inside the cooldown (got '+flinches+')');
for(let i=0;i<Math.ceil(RONIN.flinchCooldown*60);i++){r.update(1/60,t);t+=1/60;}
const settled=r.flinch;r.modifyDamage(10,null,'head');assert(r.flinch>settled,'flinches again on a headshot once the cooldown is over');
console.log('PASS Astra Ronin flinch cooldown: first hit staggers, repeat hits inside',RONIN.flinchCooldown,'s do not, then it can again');
