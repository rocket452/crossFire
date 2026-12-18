// Raider target selection tests line of sight lazily (dist/evac-raider.js). The result must match the original eager
// algorithm (one ray per candidate) exactly: same target, same switch bookkeeping, every tick, across random battles.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,next){return s==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(s,c);}});
const THREE=await import('../dist/vendor/three.module.js');
const {EvacRaider,RAIDER_COMBAT}=await import('../dist/evac-raider.js');
// The eager original, kept verbatim for comparison.
const ORIGINAL={selectTarget(origin){
  const distance=u=>origin.distanceTo(new THREE.Vector3().copy(u.shapes[0].center)),priority=u=>u.decoy?-2:u.kind==='hero'?(this.isAlertedTo(u.entity)?-1:0):u.kind==='helicopter'?1:2;
  const targets=this.getTargets(origin).filter(u=>u.alive&&!u.dashPhased&&u.shapes.length&&(u.kind!=='hero'||this.canAcquireHero(u,distance(u)))&&this.visible(origin,u.shapes[0].center));targets.sort((a,b)=>priority(a)-priority(b)||distance(a)-distance(b));let next=targets[0]||null;
  // Hysteresis so a raider never flip-flops between two targets: keep the current target while it is still valid unless the
  // newcomer is clearly better (a decoy or an alerting hero), or it is a more urgent kind and the current one has been held a while.
  // A target that merely flickers out of sight or out of the detection cone keeps the lock for a short grace period instead of
   // handing it to whichever other target is valid this frame (that made Bruisers snap back and forth between targets).
   const clock=this.targetClock||0;
   if(this.target&&targets.includes(this.target))this.targetSeenAt=clock;
   else if(this.target?.alive&&!this.target.dashPhased&&this.target.shapes?.length&&this.getTargets(origin).includes(this.target)&&clock-(this.targetSeenAt??clock)<RAIDER_COMBAT.lockGrace&&targets.length)return;
   const cur=this.target&&targets.includes(this.target)?this.target:null,held=(this.targetClock||0)-(this.targetSince??-Infinity);
  if(cur&&next&&next.id!==cur.id){
   const pn=priority(next),pc=priority(cur),urgent=pn<pc&&pn<=-1,close=pn===pc&&distance(cur)<=distance(next)+RAIDER_COMBAT.switchMargin;
   if(!urgent&&(close||held<RAIDER_COMBAT.switchDwell))next=cur;
  }
  if(next?.id!==this.target?.id){this.windup=0;this.cancelBurst();this.targetSince=this.targetClock||0;}this.target=next;
 }}.selectTarget;
let seed=7;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const kinds=['hero','tank','infantry','helicopter','hero'];
let rays={lazy:0,eager:0};
for(let trial=0;trial<400;trial++){
 const units=Array.from({length:1+Math.floor(rand()*9)},(_,i)=>({id:'u'+i,kind:kinds[Math.floor(rand()*kinds.length)],decoy:rand()<.08,alive:true,dashPhased:false,entity:{name:'e'+i},shapes:[{center:new THREE.Vector3()}]}));
 const make=()=>{let canceled=0;const r={target:null,targetClock:0,windup:1,age:0,retaliation:null,weaponRange:60,heroRange:40,
  cancelBurst(){canceled++;},get canceled(){return canceled;},visibleMap:null,mode:null,
  getTargets(){return units;},isAlertedTo:EvacRaider.prototype.isAlertedTo,canAcquireHero(u,d){return d<=(this.isAlertedTo(u.entity)?this.weaponRange:this.heroRange)&&u.entity.facing;},
  visible(o,c){rays[this.mode]++;return this.visibleMap.get(c);}};return r;};
 const lazy=make(),eager=make();lazy.mode='lazy';eager.mode='eager';
 for(let tick=0;tick<60;tick++){
  const vis=new Map();
  for(const u of units){if(rand()<.3)u.shapes[0].center.set(rand()*80-40,rand()*6,rand()*80-40);if(rand()<.05)u.alive=!u.alive;u.dashPhased=rand()<.05;u.entity.facing=rand()<.8;vis.set(u.shapes[0].center,rand()<.6);}
  if(rand()<.1){const h=units[Math.floor(rand()*units.length)];lazy.retaliation={hero:h.entity,until:tick*.1+2};eager.retaliation={hero:h.entity,until:tick*.1+2};}
  for(const r of [lazy,eager]){r.visibleMap=vis;r.age=tick*.1;r.targetClock+=1/60;}
  const origin=new THREE.Vector3(rand()*4,1,rand()*4);
  EvacRaider.prototype.selectTarget.call(lazy,origin);ORIGINAL.call(eager,origin.clone());
  for(const k of ['target','targetSince','targetSeenAt','windup','canceled'])assert.equal(lazy[k],eager[k],'trial '+trial+' tick '+tick+' '+k);
 }
}
assert(rays.lazy<rays.eager);
console.log('PASS lazy line-of-sight target selection matches the eager original over 24,000 ticks; rays',rays.lazy,'vs',rays.eager,'('+(100*rays.lazy/rays.eager).toFixed(0)+'%)');
