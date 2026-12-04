import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {WalkerSniper} from '../dist/walker-sniper.js';
import {traceImpact} from '../dist/combat-collision.js';
import {gltfModel, spec} from './walker-fixture.mjs';
import {SiegeWalker} from '../dist/siege-walker.js';

function test(dt, scenario){
 const scene=new THREE.Scene(),robot=new SiegeWalker(scene,gltfModel,spec,{});
 robot.root.updateMatrixWorld(true);
 const forward=new THREE.Vector3(0,0,1).transformDirection(robot.nodes.plasma_cannon.parent.matrixWorld);
 const muzzle=robot.aimPlasma().position;
 const center=muzzle.clone().addScaledVector(forward,175);
 center.y+=16;
 const unit={id:'roof-hero',alive:true,shapes:[{center,half:{x:.65,y:1,z:.65}}]};
 const walls=[];
 let enabled=true, impact=null, redirect=scenario==='redirect';
 const sniper=new WalkerSniper(scene,{
  getMuzzle:(target,dt)=>robot.aimPlasma(target,dt),
  getTargets:()=>[unit],
  canFire:()=>enabled,
  traceCover:(a,b)=>traceImpact(a,b,{sections:walls,ground:false}),
  traceShot:(a,b,radius)=>traceImpact(a,b,{sections:walls,targets:[unit],radius}),
  redirect:(_shot,a)=> {
   if(!redirect)return null;
   redirect=false;
   return {position:a.clone(),direction:new THREE.Vector3(1,0,0)};
  },
  onImpact:(p,hit)=>{impact=hit;}, onLaunch:()=>{}, onEvent:()=>{}
 });
 const step=()=>sniper.update(dt);
 const lateral=new THREE.Vector3().crossVectors(forward,new THREE.Vector3(0,1,0)).normalize();
 const wall={size:[8,8,8]};
 const wallPosition=muzzle.clone().lerp(center,.55);
 Object.assign(wall,{x:wallPosition.x,y:wallPosition.y,z:wallPosition.z});
 if(scenario==='hidden')walls.push(wall);
 assert.equal(sniper.beginVolley(),scenario!=='hidden');
 if(scenario==='hidden')return;
 while(sniper.clock<.4)step();
 center.addScaledVector(lateral,2);
 step();
 assert(sniper.shells[0].target.distanceTo(center)<1e-8);
 for(let i=0;i<3000&&!sniper.shells[0]?.lockedAt;i++)step();
 assert(sniper.shells[0]?.lockedAt);
 assert(sniper.laser.visible);
 if(scenario==='disarm')enabled=false;
 if(scenario==='dodge')center.addScaledVector(lateral,5);
 if(scenario==='wall')walls.push(wall);
 const fixed=sniper.shells[0].target.clone();
 step();
 if(scenario!=='disarm')assert(sniper.shells[0].target.equals(fixed));
 while(sniper.busy && sniper.clock<8)step();
 assert.equal(sniper.busy,false);
 assert.equal(sniper.launched,scenario==='disarm'?0:1);
 assert.equal(impact?.kind,scenario==='hit'?'unit':scenario==='wall'?'building':undefined);
 assert.equal(sniper.laser.visible,false);
 assert.equal(sniper.round.visible,false);
 sniper.reset();
 assert.equal(sniper.history.length,0);
}
for(const dt of [1/30,1/60,1/120])for(const scenario of ['hidden','hit','dodge','wall','disarm','redirect'])test(dt,scenario);
// A target outside the cannon's arc is never started; a committed lock still fires if the barrel drifts off the mark.
{const mk=(aligned)=>{const state={aligned:true};const unit={id:'t',alive:true,shapes:[{center:new THREE.Vector3(0,1,40)}]};
  const sn=new WalkerSniper(new THREE.Scene(),{getMuzzle:()=>({position:new THREE.Vector3(),aligned:aligned(state),reachable:aligned(state)}),getTargets:()=>[unit],canFire:()=>true,traceCover:()=>null,traceShot:()=>null,redirect:()=>null,onImpact:()=>false,onLaunch:()=>{},onEvent:()=>{}});return {sn,state};};
 const out=mk(()=>false);assert.equal(out.sn.beginVolley(),false,'no volley on a target outside the cannon arc');
 const drift=mk(st=>st.aligned);assert(drift.sn.beginVolley());for(let i=0;i<30;i++)drift.sn.update(.05);drift.state.aligned=false;for(let i=0;i<60;i++)drift.sn.update(.05);
 assert.equal(drift.sn.launched,1,'a locked shot fires even when the barrel is off the mark');}
// Servo: the cannon turns slowly and mechanically (capped rate, ramped), and a lock still fires on schedule.
{const scene=new THREE.Scene(),robot=new SiegeWalker(scene,gltfModel,spec,{});robot.root.updateMatrixWorld(true);
 const fwd=new THREE.Vector3(0,0,1).transformDirection(robot.nodes.plasma_cannon.parent.matrixWorld),side=new THREE.Vector3(1,0,0);
 const target=robot.aimPlasma().position.clone().addScaledVector(fwd,60).addScaledVector(side,60);target.y=1;  // ~45 degrees off the heading
 const angle=()=>new THREE.Vector3(0,0,1).transformDirection(robot.nodes.plasma_cannon.matrixWorld).angleTo(fwd)*180/Math.PI;
 const a0=angle();let peak=0,last=a0;const dt=1/60;let t=0,alignedAt=null;
 for(;t<4;t+=dt){const m=robot.aimPlasma(target,dt);const a=angle();peak=Math.max(peak,Math.abs(a-last)/dt);last=a;if(m.aligned&&alignedAt===null)alignedAt=t;}
 assert(peak<45,'turn rate is capped ('+peak.toFixed(1)+' deg/s)');assert(alignedAt>.9,'a 45 degree turn takes a visible moment ('+alignedAt?.toFixed(2)+' s)');assert(alignedAt<3,'but it does get there');
 // fires on schedule even if the barrel is still turning: a fresh servo against a 62 degree target for just the lock window
 const robot2=new SiegeWalker(new THREE.Scene(),gltfModel,spec,{});robot2.root.updateMatrixWorld(true);
 const far=robot2.aimPlasma().position.clone().addScaledVector(fwd,30).addScaledVector(side,40);far.y=1;
 const unit={id:'u',alive:true,shapes:[{center:far}]};let launched=0;
 const sn=new WalkerSniper(new THREE.Scene(),{getMuzzle:(tg,d)=>robot2.aimPlasma(tg,d),getTargets:()=>[unit],canFire:()=>true,traceCover:()=>null,traceShot:()=>null,redirect:()=>null,onImpact:()=>false,onLaunch:()=>{launched++},onEvent:()=>{}});
 assert(sn.beginVolley());for(let i=0;i<60*2.4;i++)sn.update(1/60);assert.equal(launched,1,'fires on schedule even if the barrel has not finished turning');}
console.log('PASS live aiming with the Walker mesh, rooftop hits, fixed lock and dodge, cover, disarm, redirect and reset at 30/60/120 Hz');
