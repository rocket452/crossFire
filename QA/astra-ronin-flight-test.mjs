// The flight module, now an opt-in (RONIN.flightEnabled is false: he pursues by dashing; see ronin-dash-pursuit-test).
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {UnitDamage} from '../dist/combat-collision.js';
import {AstraRonin} from '../dist/astra-ronin.js';
const make=({distance=104,buildings=[]}={})=>{let hits=0;const player={id:'player',kind:'hero',alive:true,entity:{active:true,enabled:true},shapes:[{center:new THREE.Vector3(0,1.5,distance)}]},ally={id:'cpu',kind:'hero',alive:true,entity:{active:false,enabled:true},shapes:[{center:new THREE.Vector3(0,1.5,10)}]},r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{config:{flightEnabled:true},getTargets:()=>[ally,player].filter(u=>u.alive),visible:()=>true,isPathClear:()=>true,getBuildings:()=>buildings,onHeroHit:()=>hits++});r.spawnPosition={x:0,y:.1,z:0};r.reset();r.spawn();return{r,player,ally,get hits(){return hits;}};};
const tick=(r,dt=1/60)=>r.update(dt,r.age+dt);
for(const dt of[1/30,1/60,1/120]){const s=make(),r=s.r;let maxY=0;tick(r,dt);assert.equal(r.flight.phase,'takeoff');assert.equal(r.flight.target,'player','prefer the distant player over a nearby CPU');for(let i=0;i<10/dt&&r.flight;i++){assert(!r.swordState);tick(r,dt);maxY=Math.max(maxY,r.root.position.y);assert(r.root.position.toArray().every(Number.isFinite));}assert(!r.flight);assert(maxY>=r.config.flightHeight-.1);assert.equal(r.root.position.y,.1);assert(r.root.position.z>50);assert(r.root.position.distanceTo(s.player.shapes[0].center)<70);s.ally.alive=false;for(let i=0;i<4/dt&&!r.dashAttack;i++)tick(r,dt);assert(r.dashAttack,'lands and resumes sword dash');}
const cover=make({distance:110,buildings:[{x:0,z:36,floors:24}]});tick(cover.r);let cleared=false;for(let i=0;i<1500&&cover.r.flight;i++){tick(cover.r);if(cover.r.root.position.z>20&&cover.r.root.position.z<52){cleared=true;assert(cover.r.root.position.y>=77.7,'cross above rooftop');}}assert(cleared);assert(!cover.r.flight);
const follow=make({distance:110});for(let i=0;i<80;i++)tick(follow.r);follow.player.shapes[0].center.set(70,1.5,70);for(let i=0;i<300&&follow.r.flight;i++)tick(follow.r);assert(follow.r.root.position.x>15,'tracks changed player position');
const s=make();for(let i=0;i<90;i++)tick(s.r);s.r.stun(1);const point=s.r.root.position.clone();for(let i=0;i<45;i++)tick(s.r);assert(s.r.root.position.equals(point),'stun holds flight');assert.equal(s.hits,0);for(let i=0;i<90;i++)tick(s.r);assert(s.r.root.position.distanceTo(point)>1,'flight resumes after stun');s.r.reset();assert(!s.r.flight);assert.equal(s.r.root.position.y,.1);assert.equal(s.r.flightController.count,0);
const dead=make();tick(dead.r);dead.r.destroy();assert(!dead.r.flight&&!dead.r.combatUnit.alive);for(let i=0;i<90;i++)tick(dead.r);assert(!dead.r.root.visible);
const close=make({distance:70});for(let i=0;i<30;i++)tick(close.r);assert(!close.r.flight,'normal combat at dash distance');
// Inertia: thrust-limited acceleration (horizontal and vertical) at any frame rate, a slow build to top speed, momentum
// that carries him on when the hero switches sides, braking before the landing spot, and acceleration reported for
// the animation's pitch and bank.
const inertia={};
// Corner to corner across the arena (about 300 m), so there is room to reach top speed.
const across=()=>{const s=make({distance:0});s.player.shapes[0].center.set(105,1.5,105);s.r.spawnPosition={x:-105,y:.1,z:-105};s.r.reset();s.r.spawn();s.ally.alive=false;return s;};
for(const dt of[1/30,1/60,1/120]){const s=across(),r=s.r,c=r.config;let maxA=0,maxAy=0,prev=null,prevVy=0,prevY=0,topAt=null,t=0,fwdUp=0;tick(r,dt);assert(r.flight,'takes off across the arena');
 for(let i=0;i<16/dt&&r.flight;i++){tick(r,dt);t+=dt;const f=r.flight;if(!f)break;if(prev){maxA=Math.max(maxA,f.velocity.clone().sub(prev).length()/dt);if(r.root.position.y>.5&&prevY>.5)maxAy=Math.max(maxAy,Math.abs(f.vertical-prevVy)/dt);}
  prev=f.velocity.clone();prevVy=f.vertical;prevY=r.root.position.y;if(topAt===null&&f.speed>=c.flightSpeed*.9)topAt=t;if(f.phase==='cruise'&&f.speed<c.flightSpeed*.5)fwdUp=Math.max(fwdUp,f.forwardAccel);}
 assert(maxA<=c.flightAcceleration+1e-6,'horizontal acceleration limited ('+maxA.toFixed(2)+' m/s2 at '+Math.round(1/dt)+' Hz)');
 assert(maxAy<=c.flightVerticalAcceleration+1e-6,'vertical acceleration limited in the air ('+maxAy.toFixed(2)+')');
 assert(topAt!==null&&topAt>=c.flightSpeed*.9/c.flightAcceleration+1,'builds to top speed slowly ('+topAt?.toFixed(2)+' s from takeoff)');
 assert(fwdUp>c.flightAcceleration*.5,'reports forward acceleration while speeding up');
 if(dt===1/60)inertia.topSpeedAt=+topAt.toFixed(2);}
{// Hero switches sides mid-cruise: he keeps travelling away for a while, swings round in an arc and banks into it.
 const s=across(),r=s.r;for(let i=0;i<900&&!(r.flight?.phase==='cruise'&&r.flight.speed>30);i++)tick(r);assert(r.flight?.speed>30,'up to speed');
 const start=r.root.position.clone(),v0=r.flight.velocity.clone().normalize();s.player.shapes[0].center.set(start.x-v0.x*90+v0.z*60,1.5,start.z-v0.z*90-v0.x*60);
 let away=0,maxLat=0,minFwd=0,lateral=0;for(let i=0;i<240&&r.flight;i++){const before=r.root.position.clone();tick(r);if(!r.flight)break;const step=r.root.position.clone().sub(before);if(step.dot(v0)>0)away+=1/60;
  maxLat=Math.max(maxLat,Math.abs(r.flight.lateralAccel));minFwd=Math.min(minFwd,r.flight.forwardAccel);}
 assert(away>.8,'momentum carries him on after the hero switches sides ('+away.toFixed(2)+' s)');
 assert(maxLat>3,'turns with real lateral acceleration (bank) '+maxLat.toFixed(1));assert(minFwd<-3,'brakes (flare) '+minFwd.toFixed(1));
 inertia.carriedOn=+away.toFixed(2);inertia.bank=+maxLat.toFixed(1);}
{// Brakes ahead of the landing spot and touches down gently.
 const s=make(),r=s.r;let landingSpeedNear=Infinity,touch=null;tick(r);for(let i=0;i<900&&r.flight;i++){tick(r);const f=r.flight;if(f?.landing){const d=Math.hypot(f.landing.x-r.root.position.x,f.landing.z-r.root.position.z);if(d<3)landingSpeedNear=Math.min(landingSpeedNear,f.speed);if(r.root.position.y<1)touch=Math.abs(f.vertical);}}
 assert(!r.flight&&landingSpeedNear<6,'slows to land ('+landingSpeedNear.toFixed(1)+' m/s within 3 m)');assert(touch!==null&&touch<8,'gentle touchdown ('+touch?.toFixed(1)+' m/s)');}
console.log('flight inertia',JSON.stringify(inertia));
console.log('PASS 30/60/120Hz player-priority takeoff, close/land/dash, tall-building clearance, moving target pursuit, stun/resume, reset, death and near-range combat');
