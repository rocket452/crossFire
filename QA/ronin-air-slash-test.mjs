// Astra Ronin air slash (no rendering; no private assets). Checks:
// - a hero on the ground is hit exactly as before (reach from his feet, facing cone);
// - a hero high in the air in front of him, beyond the old reach from his feet, is now hit: the slash tilts up
//   and reaches from his sword shoulder; one far overhead or behind him is not;
// - the dash cleave is unchanged: jumping over its ground area still dodges it;
// - the slash pitch follows the target's height, and the upper body leans back into it during the swing.
// Run: node QA/ronin-air-slash-test.mjs
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
const {AstraRonin,RONIN}=await import('../dist/astra-ronin.js');const {UnitDamage}=await import('../dist/combat-collision.js');
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const hero=()=>({root:new THREE.Group(),motion:{velocity:V()},hits:0,knockdown(){this.hits++;return true;}});
const unit=(id,x,y,z)=>({id,kind:'hero',alive:true,entity:hero(),shapes:[{center:V(x,y,z),half:{x:.5,y:1,z:.5}}]});
function ronin(units){const r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{getTargets:()=>units,visible:()=>true,isPathClear:()=>true,onEvent(){},spawnPosition:{x:0,y:0,z:0}});r.reset();r.spawn();r.root.updateWorldMatrix(true,true);return r;}
const strike=(u,{overhead=false}={})=>{const r=ronin([u]);r.overhead=overhead;r.struck=new Set();r.strike({ignoreBuildings:true,damage:1});return{hit:r.struck.has(u),r};};
const A=RONIN.airSlash;
// Ground hero: unchanged.
assert(strike(unit('ground',0,1.4,8)).hit,'a hero on the ground in front is hit');
assert(!strike(unit('far',0,1.4,14)).hit,'beyond reach on the ground is still a miss');
assert(!strike(unit('behind',0,1.4,-8)).hit,'behind him on the ground is a miss');
// Airborne hero beyond the old reach from his feet.
const high=unit('high',0,14,7),{r:r0}=strike(unit('probe',0,1.4,8)),shoulder=r0.shoulder();
assert(high.shapes[0].center.length()>RONIN.swordRange,'outside the old reach ('+high.shapes[0].center.length().toFixed(1)+' m from his feet)');
assert(strike(high).hit,'an airborne hero in front is hit by the upward slash');
assert(strike(unit('high-overhead',0,14,7),{overhead:true}).hit,'also by the overhead');
assert(!strike(unit('too-high',0,32,6)).hit,'far overhead is out of reach');
assert(!strike(unit('high-behind',0,14,-7)).hit,'airborne behind him is a miss');
// Pitch follows the target height: 0 on the ground, rising with height, capped.
const r=ronin([]),p=[1.4,8,14,22,60].map(y=>r.airPitch(V(0,y,7)));
assert.equal(p[0],0,'no tilt for a grounded hero');assert(p[2]>p[1]&&p[3]>p[2],'tilt rises with height '+p.map(x=>x.toFixed(2)));assert(p[4]<=A.maxPitch+1e-9,'capped at maxPitch');
// Dash cleave unchanged: a hero jumping over its ground area still dodges it.
{const u=unit('jumper',0,13,9),r2=ronin([u]);r2.root.position.set(0,0,5);r2.root.updateWorldMatrix(true,true);r2.dashArea={center:V(0,0,9),radius:18,height:RONIN.dashAreaHeight,locked:true};r2.struck=new Set();r2.buildingStrikeApplied=true;
 r2.strikeDashArea();assert(!r2.struck.has(u),'jumping over the dash cleave still dodges it');}
// Lean: run a sword attack against an airborne target; the upper body leans back (the head moves back over the
// hips, toward -z: he faces +z), tilting the swing plane up. Both are sweeps (melee by ground distance).
function lean(y){const u=unit('t',0,y,8),r=ronin([u]);r.target=u;r.lastSeen=V(0,y,8);r.targetVisible=true;r.beginAttack();let sum=0,n=0,pitch=0;
 assert(!r.dashAttack,'an airborne hero close by gets a slash, not a dash');
 for(let i=0;i<Math.round((RONIN.swordWindup+RONIN.swordSwing*.6)*60);i++){r.update(1/60,i/60);r.root.updateWorldMatrix(true,true);pitch=Math.max(pitch,r.slashPitch);
  if(i>=20){sum+=r.parts.head.getWorldPosition(V()).z-r.parts.hips.getWorldPosition(V()).z;n++;}}
 return{forward:sum/n,pitch};}
const g=lean(1.4),a=lean(16);
assert.equal(g.pitch,0);assert(a.pitch>.3,'pitch toward the airborne hero '+a.pitch.toFixed(2));
assert(a.forward<g.forward-.8,'upper body leans back into the air slash (head '+a.forward.toFixed(2)+' m ahead of the hips vs '+g.forward.toFixed(2)+' on the ground)');
console.log('PASS Astra Ronin air slash:',JSON.stringify({shoulder:shoulder.toArray().map(v=>+v.toFixed(1)),pitch:p.map(x=>+x.toFixed(2)),lean:{ground:+g.forward.toFixed(2),air:+a.forward.toFixed(2),pitch:+a.pitch.toFixed(2)}}));
