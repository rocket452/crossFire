// Astra Ronin pursuit by dashing (no flight). Checks:
// - a hero he can see far across the arena is closed on by dashes (dash combos), never by flight, and gets hit;
// - spotting a hero (in front of him, or always as City Liberation's hunter) cuts his attack cooldown (after the
//   spawn-in delay), so a dash wind-up follows quickly;
// - the guard is raised only within guardRange;
// - with nobody spotted he patrols: walks between points around his spawn, pausing, inside the arena;
// - reset clears the patrol;
// - a City Liberation hunter with the hero out of sight walks toward them instead of patrolling.
// Run: node QA/ronin-dash-pursuit-test.mjs
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {UnitDamage} from '../dist/combat-collision.js';
import {AstraRonin,RONIN} from '../dist/astra-ronin.js';
import {COMBAT_ARENA} from '../dist/combat-arena-config.js';
const make=({units=[],config={},seeing=()=>true}={})=>{let hits=0;const r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{config,getTargets:()=>units.filter(u=>u.alive),visible:(a,b)=>seeing(a,b),isPathClear:()=>true,getBuildings:()=>[],onHeroHit:()=>hits++});
 r.spawnPosition={x:0,y:.1,z:0};r.reset();r.spawn();return{r,get hits(){return hits;}};};
const hero=(x,z)=>({id:'player',kind:'hero',alive:true,entity:{active:true,enabled:true},shapes:[{center:new THREE.Vector3(x,1.5,z)}]});
const tick=(r,dt=1/60)=>r.update(dt,r.age+dt);
assert.equal(RONIN.flightEnabled,false,'no flight by default');assert(RONIN.dashRange>=RONIN.dashDistance&&RONIN.dashRange<=RONIN.dashDistance*1.5,'dashes only once a dash can reach: dashRange '+RONIN.dashRange+' vs dashDistance '+RONIN.dashDistance);
// ---- far hero: dashes in, never flies, lands hits (30/60/120 Hz)
const report={};
for(const dt of [1/30,1/60,1/120]){const p=hero(0,104),s=make({units:[p]}),r=s.r;let flew=false,dashes=0,prev=null,closest=Infinity,firstDash=null,t=0;
 for(let i=0;i<10/dt;i++){tick(r,dt);t+=dt;flew||=!!r.flight;if(r.dashStage==='dash'&&prev!=='dash'){dashes++;firstDash??=t;}prev=r.dashStage;closest=Math.min(closest,r.root.position.distanceTo(p.shapes[0].center));}
 assert(!flew,'never flies');assert(dashes>=2,'chains dashes toward the hero ('+dashes+')');assert(closest<12,'closes on the hero ('+closest.toFixed(1)+' m)');assert(s.hits>=1,'and hits ('+s.hits+')');
 if(dt===1/60)Object.assign(report,{dashes,firstDash:+firstDash.toFixed(2),hits:s.hits});}
// ---- spotting: patrolling with the hero hidden, then the hero is seen: a dash wind-up follows within the delay
{let visible=false;const p=hero(60,60),s=make({units:[p],seeing:()=>visible}),r=s.r;for(let i=0;i<300;i++)tick(r);
 assert(!r.lastSeen&&/^patrol/.test(r.mode),'patrols while the hero is unseen ('+r.mode+')');
 // He sees what is in front of him (outside City Liberation's hunter mode): put the hero 60 m ahead of his heading.
 const yaw=r.root.rotation.y,q=r.root.position;p.shapes[0].center.set(q.x+Math.sin(yaw)*60,1.5,q.z+Math.cos(yaw)*60);
 visible=true;let windupAt=null;for(let i=0;i<120&&windupAt===null;i++){tick(r);if(r.dashStage==='windup')windupAt=(i+1)/60;}
 assert(windupAt!==null&&windupAt<=RONIN.spotDashDelay+.2,'dashes soon after spotting the hero ('+windupAt+' s)');report.spotToWindup=windupAt;}
// ---- guard only within guardRange
{const far=make({units:[hero(0,150)],config:{guardInitialDelay:0}}),near=make({units:[hero(0,40)],config:{guardInitialDelay:0,initialDelay:99}});
 let farGuard=false,nearGuard=false;for(let i=0;i<120;i++){tick(far.r);tick(near.r);farGuard||=!!far.r.guard;nearGuard||=!!near.r.guard;}
 assert(!farGuard,'no guard at long range');assert(nearGuard,'guards within guardRange');}
// ---- patrol: walks between points near his spawn, pauses, stays in the arena; reset clears it
{const s=make(),r=s.r,b=COMBAT_ARENA.movementBounds,P=RONIN.patrol;let moved=0,paused=0,farthest=0,last=r.root.position.clone();
 for(let i=0;i<60*40;i++){tick(r);const q=r.root.position;moved+=Math.hypot(q.x-last.x,q.z-last.z);last.copy(q);if(r.mode==='patrol-pause')paused++;farthest=Math.max(farthest,Math.hypot(q.x,q.z));
  assert(q.x>=b.minX-1e-6&&q.x<=b.maxX+1e-6&&q.z>=b.minZ-1e-6&&q.z<=b.maxZ+1e-6,'inside the arena');}
 assert(moved>60,'walks around ('+moved.toFixed(0)+' m in 40 s)');assert(paused>60,'pauses between legs');assert(farthest<=P.radius+5,'stays near his spawn ('+farthest.toFixed(1)+' m)');
 assert(moved/40<=P.speed+.5,'at walking pace');r.reset();assert(!r.patrolGoal&&!r.patrolPause,'reset clears the patrol');report.patrol={moved:+moved.toFixed(0),farthest:+farthest.toFixed(1)};}
// ---- City Liberation hunter, hero out of sight behind buildings: walks toward the hero (no patrol), follows a move
{const p=hero(0,140);const r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{hunter:true,getTargets:()=>[p],visible:()=>false,isPathClear:()=>true,getBuildings:()=>[]});
 r.spawnPosition={x:0,y:.1,z:0};r.reset();r.spawn();for(let i=0;i<60*20;i++){tick(r);assert.notEqual(r.mode,'patrol-pause','hunters do not patrol');}
 const z=r.root.position.z;assert(z>40,'closes on the hidden hero ('+z.toFixed(1)+' m)');
 p.shapes[0].center.set(120,1.5,140);for(let i=0;i<60*12;i++)tick(r);assert(r.root.position.x>20,'follows the hero when they move');
 report.hunter={z:+z.toFixed(1),x:+r.root.position.x.toFixed(1)};}
console.log('PASS Astra Ronin pursuit by dashing:',JSON.stringify(report));
