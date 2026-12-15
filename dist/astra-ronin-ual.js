import * as THREE from './vendor/three.module.js';
import {UAL2_SWORD,UAL2_JOINTS,UAL2_FPS} from './astra-ronin-ual2.js?v=r368x';
// Plays the baked Quaternius UAL2 sword clips (astra-ronin-ual2.js) on the Astra Ronin during its sword attacks.
// Each attack maps windows of the clips onto its own clock (windup, strike, follow-through); the sampled local
// rotations (pelvis, chest, neck, head, both arm chains) and the pelvis height are slerped over the sprung keyed pose
// by a weight that fades in at the start, out through the recovery, and quickly out if the attack is cut short.
// The keyed timelines keep driving the springs, stance, wings and shield underneath.
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
const qa=new THREE.Quaternion(),qb=new THREE.Quaternion(),target=new THREE.Vector3(),turn=new THREE.Quaternion();
export class RoninUalSword{
 constructor(c){
  this.c=c;const W=c.swordWindup,S=c.swordSwing,Rc=c.swordRecovery;
  this.plans={
   sweep:{segs:[['sweep','windup',W*.08,W],['sweep','cut',W,W+S],['sweep','follow',W+S,W+S+Rc*.45]],fadeIn:W*.2,fadeOut:[W+S+Rc*.45,W+S+Rc]},
   overhead:{segs:[['overhead','windup',W*.25,W],['overhead','cut',W,W+S],['overhead','follow',W+S,W+S+Rc*.5]],fadeIn:W*.3,fadeOut:[W+S+Rc*.5,W+S+Rc]}
  };
  if(c.waveWindup){const WW=c.waveWindup,WS=c.waveSwing,I=c.waveVolleyInterval,R=c.waveRecovery;
   this.plans.wave={segs:[['wave','windup',WW*.1,WW],['wave','cut',WW,WW+WS],['wave','back',WW+WS,WW+I],['wave','cut2',WW+I,WW+I+WS],['wave','follow',WW+I+WS,WW+I+WS+R*.45]],fadeIn:WW*.2,fadeOut:[WW+I+WS+R*.45,WW+I+WS+R]};}
  this.q=Object.fromEntries(UAL2_JOINTS.map(id=>[id,new THREE.Quaternion()]));this.p=new THREE.Vector3();
  this.weight=0;this.dashPlans=new Map();
 }
 reset(){this.weight=0;}
 // Boost dash stages (combo dashes coil faster, so plans are kept per windup length).
 dashPlan(stage,Wd){const S=this.c.swordSwing,Rd=this.c.dashRecovery,key=stage+Wd.toFixed(3);let p=this.dashPlans.get(key);
  if(!p){p=stage==='windup'?{segs:[['dash','coil',Wd*.08,Wd*.9]],fadeIn:0}:stage==='slash'?{segs:[['dash','slash',0,S*.8]],fadeIn:0}:{segs:[['dash','skid',0,Rd*.4]],fadeIn:0,fadeOut:[Rd*.4,Rd]};this.dashPlans.set(key,p);}
  return p;}
 // Fractional frame u (0..1) of a baked window into this.q / this.p.
 frame(chain,part,u){
  const fr=UAL2_SWORD[chain][part].frames,x=Math.min(fr.length-1,Math.max(0,u*(fr.length-1))),i=Math.floor(x),j=Math.min(fr.length-1,i+1),k=x-i,a=fr[i],b=fr[j];
  this.p.set(a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k);
  UAL2_JOINTS.forEach((id,n)=>{const o=3+n*4;qa.set(a[o],a[o+1],a[o+2],a[o+3]);qb.set(b[o],b[o+1],b[o+2],b[o+3]);this.q[id].copy(qa).slerp(qb,k);});
 }
 // Samples a plan at clock t; returns its target weight.
 sample(plan,t){
  const segs=plan.segs;let seg=segs[segs.length-1],u=1;
  if(t<=segs[0][2]){seg=segs[0];u=0;}else for(const s of segs)if(t<=s[3]){seg=s;u=(t-s[2])/(s[3]-s[2]);break;}
  this.frame(seg[0],seg[1],u);
  let w=plan.fadeIn>0?smooth(t/plan.fadeIn):1;if(plan.fadeOut)w*=1-smooth((t-plan.fadeOut[0])/(plan.fadeOut[1]-plan.fadeOut[0]));
  return w;
 }
 // Called every frame after the sprung channels are applied. Returns the weight laid over them.
 apply(m,e,dt,time,active){
  let want=0,planned=false;
  if(active){
   if(e.dashAttack){const stage=e.dashStage,Wd=e.dashWindupDuration||this.c.dashWindup;
    if(stage==='dash'){const n=UAL2_SWORD.dash.run.frames.length,f=(time*UAL2_FPS*.5)%(2*n-2),x=f<n-1?f:2*n-2-f;this.frame('dash','run',x/(n-1));want=1;}
    else{want=this.sample(this.dashPlan(stage,Wd),e.dashClock||0);planned=true;}}
   else if(e.waveAttack&&this.plans.wave){want=this.sample(this.plans.wave,e.waveClock||0);planned=true;}
   else{want=this.sample(e.overhead?this.plans.overhead:this.plans.sweep,e.swordAge||0);planned=true;}
  }
  // Planned fades are followed exactly; anything else (a new attack, a cancel or stun) eases over 0.12 s.
  this.weight=planned&&want<this.weight?want:THREE.MathUtils.clamp(want,this.weight-dt/.12,this.weight+dt/.12);
  const w=this.weight;if(w<=1e-3){this.weight=0;return 0;}
  const frame=m.frame,bind=m.bind.get(frame);
  frame.quaternion.slerp(turn.copy(bind.q).multiply(this.q.frameR),w);frame.position.lerp(target.copy(bind.p).add(this.p),w);
  for(const id of UAL2_JOINTS){if(id==='frameR')continue;const node=m.parts[id];if(node)node.quaternion.slerp(turn.copy(m.bind.get(node).q).multiply(this.q[id]),w);}
  return w;
 }
}
