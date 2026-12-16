// Astra Ronin sword slice hitbox is a vertical cylinder (swordRange wide, swordHeight tall) in front of him, and the slash effect shows it.
// Run: node QA/ronin-slice-cylinder-test.mjs
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
const {AstraRonin,RONIN}=await import('../dist/astra-ronin.js');const {UnitDamage}=await import('../dist/combat-collision.js');
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const unit=(x,y,z)=>({id:'u',kind:'hero',alive:true,entity:{root:new THREE.Group(),motion:{velocity:V()},knockdown(){return true;}},shapes:[{center:V(x,y,z),half:{x:.5,y:1,z:.5}}]});
function ronin(units){const r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{getTargets:()=>units,visible:()=>true,isPathClear:()=>true,onEvent(){},spawnPosition:{x:0,y:0,z:0}});r.reset();r.spawn();r.root.updateWorldMatrix(true,true);return r;}
const hit=(u,overhead=false)=>{const r=ronin([u]);r.overhead=overhead;r.struck=new Set();r.strike({ignoreBuildings:true,damage:1});return r.struck.has(u);};
const R=RONIN.swordRange,H=RONIN.swordHeight;
assert(hit(unit(0,1.4,R-1)),'inside the cylinder at ground level');
assert(hit(unit(0,H-1,R-2)),'hit straight above, near the top of the swing (outside the old sphere)');
assert(!hit(unit(0,H+6,R-2)),'above the cylinder is a miss');
assert(!hit(unit(0,1.4,R+2)),'outside the cylinder radius is a miss');
assert(!hit(unit(0,1.4,-(R-2))),'behind him is a miss');
// Effect: visible during a sweep, hidden when idle.
const r=ronin([]);r.target=null;const g=r.model.animation.sliceGroup;
assert(g&&!g.visible,'slice effect hidden when idle');
r.swordState=true;r.overhead=false;r.swordAge=RONIN.swordWindup+RONIN.swordSwing*.5;r.model.animation.updateSlice(r);
assert(g.visible&&g.scale.y>0,'slice effect shown during the swing');
assert.equal(+(g.scale.x*r.model.root.scale.x).toFixed(3),R,'effect radius matches the hitbox');
assert.equal(+(g.scale.y*r.model.root.scale.x).toFixed(3),H,'effect height matches the hitbox');
console.log('PASS Ronin sword slice is a cylinder and the slash effect matches it');
