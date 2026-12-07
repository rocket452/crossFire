import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {Bastion} from '../dist/bastion.js';
import {UnitDamage} from '../dist/combat-collision.js';

const config=JSON.parse(fs.readFileSync(new URL('../dist/bastion-config.json',import.meta.url)));
const player={position:new THREE.Vector3(0,.08,104),motion:{mode:'ground',normal:{x:0,y:1,z:0}},phased:false};
const create=()=>{const b=new Bastion(new THREE.Scene(),new UnitDamage(),config);b.getPulseTargets=()=>[];b.state.pulseEligible=false;b.state.enter('windup');b.state.enter('pulse');assert.equal(b.state.phase,'barrage','a distant player skips the pulse');b.projectiles.beginBarrage();return b;};
const step=(b,seconds)=>{const dt=1/120,start=b.state.elapsed;for(let i=0;i<Math.round(seconds/dt);i++)b.updateWorld(dt,(start+i*dt),player);};

// Even with no pulse phase, the guns visibly charge for the full windup before
// the first bolt. The firing window itself is not shortened.
const b=create(),windup=config.gatling.spinupSeconds;
assert.equal(b.state.barrageWindup,windup);
assert.equal(b.state.barrageDuration,windup+config.gatling.barrageSeconds);
assert(b.projectiles.plan.every(slot=>slot.at>=windup),'every shot is scheduled after the spin-up');
step(b,windup*.25);
const quarter=b.model.art.guns.map(g=>g.charge);
assert.equal(b.projectiles.emitted,0);
assert(b.model.art.spinup&&!b.model.art.firing);
assert(quarter.every(v=>v>.2&&v<.3),'energy grows with actual spin-up time');
assert(b.model.art.guns.every(g=>g.chargeCore.visible&&g.chargeRing.visible));
step(b,windup*.25);
assert(b.model.art.guns.every((g,i)=>g.charge>quarter[i]&&g.charge<.6),'the buildup keeps growing');
step(b,windup*.45);
assert.equal(b.projectiles.emitted,0,'still no damage before the windup completes');
assert(b.model.art.guns.every(g=>g.charge>.9));
step(b,windup*.05+.3);
assert(b.projectiles.emitted>0,'fire starts after the longer spin-up');
assert(b.model.art.firing&&!b.model.art.spinup);
assert(b.model.art.guns.every(g=>g.charge===1&&g.chargeCore.visible));

// Each glow is centered between that gun's barrels, just ahead of the muzzles.
for(const gun of b.model.art.guns){
 assert.equal(gun.chargeCore.parent,gun.rotor);
 assert.equal(gun.chargeRing.parent,gun.rotor);
 assert.equal(gun.chargeCore.position.x,0);assert.equal(gun.chargeCore.position.y,0);
 assert(gun.chargeCore.position.z>Math.max(...gun.muzzles.map(m=>m.position.z)),'the core sits at the centre of the muzzle face');
}

// A destroyed gun has no charge or glow; its twin still spins up independently.
const independent=create();
independent.state.launchers[config.gatling.secondGunModule].destroyed=true;
step(independent,windup*.5);
for(const gun of independent.model.art.guns){
 const destroyed=gun.module===config.gatling.secondGunModule;
 assert.equal(gun.chargeCore.visible,!destroyed);
 assert.equal(gun.chargeRing.visible,!destroyed);
 assert(destroyed?gun.charge===0:gun.charge>.45);
}
assert.equal(independent.projectiles.emitted,0);

// Charge effects never change the arm hitboxes, even if shapes are first built
// while the muzzles are glowing.
const boxesWithGlow=b.model.buildArmGuns().map(g=>g&&{center:g.center.toArray(),size:g.size.toArray()});
for(const gun of b.model.art.guns)gun.chargeCore.visible=gun.chargeRing.visible=false;
assert.deepEqual(b.model.buildArmGuns().map(g=>g&&{center:g.center.toArray(),size:g.size.toArray()}),boxesWithGlow);

// Reset clears the buildup, rotor and firing state for the next encounter.
b.reset();
for(const gun of b.model.art.guns){assert.equal(gun.charge,0);assert(!gun.chargeCore.visible&&!gun.chargeRing.visible);}
assert.equal(b.model.art.spinSpeed,0);assert(!b.model.art.firing&&!b.model.art.spinup);

console.log('PASS',windup+'s unavoidable Gatling spin-up before fire, centered growing muzzle energy, independent destroyed guns and reset');
