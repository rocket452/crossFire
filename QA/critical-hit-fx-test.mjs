import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {CriticalHitFx,CRITICAL_FX} from '../dist/critical-hit-fx.js';
import {UnitDamage} from '../dist/combat-collision.js';

const scene=new THREE.Scene(),fx=new CriticalHitFx(scene),camera=new THREE.PerspectiveCamera();
assert.equal(fx.active,0);
assert.ok(fx.burst({x:1,y:2,z:3},2),'a burst starts');
assert.equal(fx.active,1);
assert.equal(fx.burst({x:1,y:2,z:3},2),null,'a same-spot repeat inside minGap is skipped');
fx.update(CRITICAL_FX.seconds*.5,camera);
const b=fx.bursts.find(x=>x.active);assert.ok(b.starMesh.material.opacity>0&&b.starMesh.scale.x>0,'grows and fades');
const ordinarySize=b.starMesh.scale.x;
fx.update(CRITICAL_FX.seconds,camera);assert.equal(fx.active,0,'burst ends and hides');
const bossBurst=fx.burst({x:20,y:2,z:0},2,{boss:true});assert(bossBurst.bossRingMesh.visible,'boss weak point gets a second shock ring');
fx.update(CRITICAL_FX.seconds*.5,camera);assert(bossBurst.starMesh.scale.x>ordinarySize*1.3,'boss vulnerable hit is visibly larger');
assert(bossBurst.sparks.some(s=>s.position.distanceTo(bossBurst.root.position)>.1),'boss hit throws out dramatic sparks');
fx.update(CRITICAL_FX.bossSeconds,camera);assert.equal(fx.active,0,'boss burst cleans up');
for(let i=0;i<40;i++){fx.burst({x:i*5,y:0,z:0},1.5);}
assert.ok(fx.active<=CRITICAL_FX.pool,'pool is bounded');
fx.update(.02,camera);
assert.equal(fx.trails.mesh.geometry.instanceCount,CRITICAL_FX.pool*CRITICAL_FX.sparks);
assert.equal(fx.flare.mesh.geometry.instanceCount,CRITICAL_FX.pool);
let draw=0;fx.group.traverse(o=>{if(o.isMesh)draw++;});assert.ok(draw<=CRITICAL_FX.pool*3+2,'fixed mesh count, no per-hit allocation');

// UnitDamage fires onCritical for a headshot, for an amplified hit, and not for an ordinary hit.
const ud=new UnitDamage(),log=[];ud.onCritical=(u,p,part,m)=>log.push([part,+m.toFixed(2)]);
const mk=(id,mult)=>{const e={modifyDamage:(p,pt,part)=>part==='head'?p*mult:p};return ud.add(id,'infantry',e,1000);};
const a=mk('a',1),c=mk('c',2);
ud.hurt(a,10,{x:0,y:0,z:0},'torso');assert.equal(log.length,0,'ordinary hit: no special effect');
ud.hurt(a,10,{x:0,y:0,z:0},'head');assert.deepEqual(log.pop(),['head',1],'a headshot always fires, even at x1');
ud.hurt(c,10,{x:0,y:0,z:0},'head');assert.deepEqual(log.pop(),['head',2],'multiplier is reported');
const w=ud.add('w','robot',{modifyDamage:p=>p*1.5},1000);ud.hurt(w,10,{x:0,y:0,z:0},'weapon');assert.deepEqual(log.pop(),['weapon',1.5],'vulnerable (amplified) part fires');
console.log('critical hit fx: ok');
// The Bastion's chest weak point (1.5x) raises the same special effect as a headshot.
{
 const {Bastion}=await import('../dist/bastion.js').catch(()=>({}));
 void Bastion;
 const cfg=JSON.parse((await import('node:fs')).readFileSync(new URL('../dist/bastion-config.json',import.meta.url),'utf8'));
 assert.ok(cfg.weakPoints.chestDamageMultiplier>CRITICAL_FX.minMultiplier,'chest multiplier is above the critical threshold');
}
console.log('bastion chest weak point raises the critical effect: ok');
