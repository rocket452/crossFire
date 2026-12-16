import * as THREE from './vendor/three.module.js';
import {sfx} from './sfx.js?v=feedback1';
// Mission 2: every weapon on a Dreadnought pounds the civilian bunker, but only the heavy missiles do real damage.
// This is cosmetic: it never calls a damage function. Turret torpedoes, gatling tracers, missile-block salvos and the
// keel cannon all burst harmlessly against the bunker's shielding (a cyan ripple) so the player reads them as noise
// and keeps watching for the heavy missile.
export const BUNKER_FIRE={turretEvery:2.1,gatlingEvery:3.4,burst:10,burstGap:.085,vlsEvery:4.6,cannonEvery:7,boltSpeed:70,tracerSpeed:130,spread:9,maxBolts:7,maxTracers:24,shield:'#8fe6ff'};
export class BunkerBarrage{
 constructor(ship){this.ship=ship;this.bolts=[];this.tracers=[];this.turret=BUNKER_FIRE.turretEvery*.6;this.gatling=BUNKER_FIRE.gatlingEvery*.4;this.vls=BUNKER_FIRE.vlsEvery*.5;this.cannon=BUNKER_FIRE.cannonEvery*.3;this.burst=null;this.turn=0;this.impacts=0;}
 aim(center){const B=BUNKER_FIRE,a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*B.spread;return new THREE.Vector3(center.x+Math.cos(a)*r,center.y+1+Math.random()*6,center.z+Math.sin(a)*r);}
 live(){const d=this.ship;return d.mode==='active'&&d.combatUnit?.alive&&!d.hold&&d.state?.name!=='intro';}
 hideAll(){for(const b of this.bolts)b.art.group.visible=false;for(const t of this.tracers)t.mesh.visible=false;this.bolts.length=0;this.tracers.length=0;this.burst=null;}
 launch(from,aim){const d=this.ship;if(this.bolts.length>=BUNKER_FIRE.maxBolts)return;const art=d.fx.bolt();if(!art)return;
  d.fx.muzzle(from,4);const dir=aim.clone().sub(from).normalize();this.bolts.push({art,pos:from.clone().addScaledVector(dir,1.2),dir,aim,age:0});}
 shield(p,size){const k=this.ship.fx.kit.kit;this.impacts++;k.glow(p,{size,life:.32,grow:1.6,color:new THREE.Color(BUNKER_FIRE.shield),peak:.75});k.spark?.(p,10,3,1,{life:.35,size:.1,gravity:6});}
 update(dt){
  const d=this.ship,target=d.options.bunkerPoint?.();
  if(!target||!this.live()){if(this.bolts.length||this.tracers.length)this.hideAll();return;}
  const B=BUNKER_FIRE;
  this.turret-=dt;if(this.turret<=0){const ts=d.turrets.filter(t=>!t.dead);this.turret=B.turretEvery*(.8+Math.random()*.5);
   if(ts.length){const t=ts[this.turn++%ts.length];t.shots=(t.shots||0)+1;this.launch(d.ship.muzzle(t.art,t.shots),this.aim(target));sfx.play('photonTorpedo',{at:d.root.position,volume:.7});}}
  this.vls-=dt;if(this.vls<=0){const vs=d.sys.vls.filter(v=>!v.dead);this.vls=B.vlsEvery*(.8+Math.random()*.5);
   for(const v of vs.slice(0,2)){const from=v.v.group.getWorldPosition(new THREE.Vector3());from.y+=2;this.launch(from,this.aim(target));}}
  this.cannon-=dt;if(this.cannon<=0){this.cannon=B.cannonEvery*(.85+Math.random()*.4);if(!d.sys.cannon.dead){this.launch(d.ship.cannonMuzzle(),this.aim(target));sfx.play('forceField',{at:d.root.position,rate:.6,volume:.6});}}
  this.gatling-=dt;if(this.gatling<=0&&!this.burst){const gs=d.gatlings.filter(g=>!g.dead);this.gatling=B.gatlingEvery*(.8+Math.random()*.5);if(gs.length)this.burst={g:gs[this.turn++%gs.length],left:B.burst,gap:0};}
  if(this.burst){const b=this.burst;b.gap-=dt;if(b.gap<=0&&b.left>0&&!b.g.dead&&this.tracers.length<B.maxTracers){b.gap=B.burstGap;b.left--;
   const from=b.g.art.muzzle.getWorldPosition(new THREE.Vector3()),aim=this.aim(target),dir=aim.clone().sub(from).normalize(),mesh=d.fx.tracer();
   if(mesh){this.tracers.push({mesh,pos:from.clone(),dir,aim,age:0});if(b.left%2===0)sfx.play('gatlingShot',{at:from,volume:.6});}}
   if(b.left<=0||b.g.dead)this.burst=null;}
  for(const r of [...this.bolts]){const prev=r.pos.clone();r.age+=dt;r.pos.addScaledVector(r.dir,B.boltSpeed*dt);
   const hit=d.options.traceBunkerShield?.(prev,r.pos,.25);
   if(hit||r.pos.distanceTo(r.aim)<3||r.age>12||r.pos.clone().sub(r.aim).dot(r.dir)>0){const at=hit?new THREE.Vector3().copy(hit.point):r.aim;r.art.group.visible=false;this.bolts.splice(this.bolts.indexOf(r),1);this.shield(at,7);d.options.onBunkerShieldHit?.(at,1.0);d.fx.explosion(at,2.2,{ground:false});sfx.play('impactMetal',{at,volume:.5});continue;}
   d.fx.placeBolt(r.art,r.pos,r.dir);}
  for(const r of [...this.tracers]){const prev=r.pos.clone();r.age+=dt;r.pos.addScaledVector(r.dir,B.tracerSpeed*dt);
   const hit=d.options.traceBunkerShield?.(prev,r.pos,.1);
   if(hit||r.age>6||r.pos.clone().sub(r.aim).dot(r.dir)>0){const at=hit?new THREE.Vector3().copy(hit.point):r.aim;r.mesh.visible=false;this.tracers.splice(this.tracers.indexOf(r),1);this.shield(at,3);d.options.onBunkerShieldHit?.(at,.45);continue;}
   d.fx.placeTracer(r.mesh,r.pos,r.dir);}
 }
}
