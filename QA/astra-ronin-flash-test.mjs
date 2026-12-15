import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {UnitDamage} from '../dist/combat-collision.js';
import {AstraRonin} from '../dist/astra-ronin.js';
import {EnemyDamageFlash} from '../dist/enemy-damage-flash.js';
// Astra Ronin's plasma sheath is a ShaderMaterial whose userData points at its own mesh. Cloning it for the damage flash used to
// JSON-copy that mesh (geometry arrays: a freeze of about a second) and then throw on the cycle. Any damage must now flash cleanly and fast.
const r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{id:'r',getTargets:()=>[],visible:()=>true,trace:()=>null});
r.spawnPosition={x:0,y:.1,z:0};r.reset();r.spawn();
for(let i=0;i<30;i++)r.update(1/60,i/60);
const fx=new EnemyDamageFlash({enabled:true}),unit=r.combatUnit;
let worst=0;
for(let k=0;k<8;k++){
 const a=performance.now();fx.beginFrame();assert.doesNotThrow(()=>fx.hit(unit,50,null));fx.update(1/60);worst=Math.max(worst,performance.now()-a);
 for(let i=0;i<20;i++){fx.beginFrame();fx.update(1/60);}
}
assert(worst<50,'a flash on Astra Ronin must not stall the frame (worst '+worst.toFixed(1)+' ms)');
console.log('PASS Astra Ronin damage flash: no throw, worst frame',worst.toFixed(1),'ms');
