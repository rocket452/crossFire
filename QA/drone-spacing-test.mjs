// Flying drones are nudged apart (softly) when they crowd each other, and left alone when far apart.
import assert from 'node:assert/strict';
const root=new URL('../dist/',import.meta.url).href;
const T=await import(root+'vendor/three.module.js');
const {DestructionWorld}=await import(root+'destruction.js');
const {UnitDamage,traceImpact}=await import(root+'combat-collision.js');
const {COMBAT_DRONE}=await import(root+'combat-drone-config.js');
const {CombatDrone}=await import(root+'combat-drone.js');
const scene=new T.Scene(),physics=new DestructionWorld(),damage=new UnitDamage(()=>{});
const make=(id,x,z)=>{const d=new CombatDrone(scene,damage,{physics,id,bounds:{minX:-300,maxX:300,minZ:-300,maxZ:300},visible:()=>true,trace:(a,b)=>traceImpact(a,b,{sections:physics.chunks,targets:[],radius:0}),roof:()=>null,redirect:()=>null,particle(){},burst(){},onWreck(){},onRemoveSmoke(){},audio:()=>null,cameraImpact(){},onRoundHit(){},onEvent(){}});d.spawn({x,y:COMBAT_DRONE.flight.altitude,z});return d;};
const gap=(a,b)=>Math.hypot(a.body.position.x-b.body.position.x,a.body.position.z-b.body.position.z);
const run=(a,b,s)=>{for(let i=0;i<s*60;i++){a.update(1/60,[]);b.update(1/60,[]);physics.step(1/60);}};
physics.addWreck({position:new T.Vector3(900,60,900),quaternion:new T.Quaternion(),size:[1,1,1],mass:1});// keeps the physics world stepping
const a=make('a',0,0),b=make('b',8,0);run(a,b,1);const before=gap(a,b);run(a,b,14);
assert(gap(a,b)>before+6,'crowding drones drift apart: '+before.toFixed(1)+' -> '+gap(a,b).toFixed(1));
assert(gap(a,b)<120,'the push is soft: they do not fly away');
console.log('PASS drone spacing',before.toFixed(1),'->',gap(a,b).toFixed(1));
