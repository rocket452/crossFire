// Astra Ronin sword motion from Quaternius' Universal Animation Library 2 (CC0), baked by
// source/ual2/bake_ronin_swords.mjs into dist/astra-ronin-ual2.js. Checks:
// - the baked chains and frames (finite, unit quaternions, sign-continuous, no joint turning more than a fast swing
//   allows between frames);
// - every sword attack lays them over the sprung pose by default (sweep, overhead, wave slash, boost dash), fading in
//   and out, and 'keyed' restores the original hand-keyed motion alone;
// - through the real animation layer (springs, foot IK) the blade rises in every windup, cuts fast through the
//   strike frame and finishes low, and the joints stay finite at 30/60/120 Hz.
// Run: node QA/ronin-ual2-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {AstraRonin,RONIN}=await import('../dist/astra-ronin.js');const {UnitDamage}=await import('../dist/combat-collision.js');
const {UAL2_SWORD,UAL2_JOINTS,UAL2_FPS}=await import('../dist/astra-ronin-ual2.js');
const bytes=fs.readFileSync(new URL('../dist/city-assets/forge-mecha/vanguard-07-starfox.glb',import.meta.url));
const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const report={};

// ---- baked data ------------------------------------------------------------------------------------------------
assert.equal(UAL2_FPS,30);assert.equal(UAL2_JOINTS.length,10);
const expect={sweep:['windup','cut','follow'],overhead:['windup','cut','follow'],wave:['windup','cut','back','cut2','follow'],dash:['coil','run','slash','skid']};
let frames=0,maxStep=0;
for(const [chain,parts] of Object.entries(expect)){
 assert.deepEqual(Object.keys(UAL2_SWORD[chain]),parts,chain+' segments');
 for(const part of parts){const seg=UAL2_SWORD[chain][part];assert(/^Sword_/.test(seg.clip)&&seg.to>seg.from,chain+'.'+part+' source window');
  let last=null;
  for(const f of seg.frames){assert.equal(f.length,43);assert(f.every(Number.isFinite));frames++;
   // The pelvis offset is clamped to the Ronin's own crouch range; then one unit quaternion per joint.
   assert(f[1]<=0&&f[1]>=-1.4,'pelvis height within the keyed range');
   for(let j=0;j<10;j++){const o=3+j*4;assert(Math.abs(Math.hypot(f[o],f[o+1],f[o+2],f[o+3])-1)<2e-3,'unit quaternion');
    if(last){const d=f[o]*last[o]+f[o+1]*last[o+1]+f[o+2]*last[o+2]+f[o+3]*last[o+3];assert(d>0,'sign-continuous');maxStep=Math.max(maxStep,2*Math.acos(Math.min(1,d)));}}
   last=f;}
 }
}
// Sources are 30 fps windows of fast swings: no joint turns more than ~70 degrees between frames.
assert(maxStep<1.25,'smooth joint motion (largest frame-to-frame turn '+maxStep.toFixed(2)+' rad)');
report.data={frames,maxStep:+maxStep.toFixed(2)};

// ---- attacks through the real animation layer ---------------------------------------------------------------------
function ronin(config){
 const r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{vanguardModel:gltf,getTargets:()=>[],visible:()=>true,isPathClear:()=>true,onEvent(){},spawnPosition:{x:0,y:0,z:0},config});
 r.reset();r.spawn();return r;
}
const c=RONIN;
function state(kind,t){
 const s={config:c,swordState:true,lastSeen:V(0,9,40),moving:false,flinch:0,blockedHits:0,stunRemaining:0,dead:false};
 if(kind==='sweep'||kind==='overhead')return Object.assign(s,{overhead:kind==='overhead',swordAge:t});
 if(kind==='wave')return Object.assign(s,{waveAttack:true,waveClock:t});
 const Wd=c.dashWindup,run=.5,S=c.swordSwing*.8;Object.assign(s,{dashAttack:true,dashWindupDuration:Wd,dashComboIndex:1});
 if(t<Wd)return Object.assign(s,{dashStage:'windup',dashClock:t});if(t<Wd+run)return Object.assign(s,{dashStage:'dash',dashClock:t-Wd});
 if(t<Wd+run+S)return Object.assign(s,{dashStage:'slash',dashClock:t-Wd-run});return Object.assign(s,{dashStage:'recovery',dashClock:t-Wd-run-S});
}
// Blade tip height (root-local, model units; the blade runs to z 6.8 in sword space) and speed through an attack.
function play(r,kind,hz=60){
 const A=r.model.animation,dt=1/hz,end={sweep:c.swordWindup+c.swordSwing+c.swordRecovery,overhead:c.swordWindup+c.swordSwing+c.swordRecovery,wave:c.waveWindup+c.waveVolleyInterval+c.waveSwing+c.waveRecovery,dash:c.dashWindup+.5+c.swordSwing*.8+c.dashRecovery}[kind];
 const tipLocal=V(0,0,0);let prev=null;const samples=[];
 for(let t=0;t<end;t+=dt){A.update(dt,t,state(kind,t));r.root.updateMatrixWorld(true);
  const tip=r.root.worldToLocal(r.model.sword.localToWorld(V(0,0,6.5)));const speed=prev?tip.distanceTo(prev)/dt:0;prev=tip;
  samples.push({t,y:tip.y,speed});
  for(const n of Object.values(r.model.parts))assert(n.matrixWorld.elements.every(Number.isFinite),kind+' joints finite');}
 return samples;
}
const at=(s,t)=>s.reduce((a,b)=>Math.abs(b.t-t)<Math.abs(a.t-t)?b:a);
const peak=(s,from,to)=>s.filter(x=>x.t>=from&&x.t<=to).reduce((a,b)=>b.speed>a.speed?b:a);
const lowest=(s,from,to)=>s.filter(x=>x.t>=from&&x.t<=to).reduce((a,b)=>b.y<a.y?b:a);
{
 const r=ronin(),A=r.model.animation;
 assert(A.ual,'UAL2 motion is the default');
 // It fades in from the ready stance and is fully on by the strike.
 {const rr=ronin();for(let t=0;t<.05;t+=1/60)rr.model.animation.update(1/60,t,state('sweep',t));assert(rr.model.animation.ualWeight<.5,'fades in');
  for(let t=.05;t<c.swordWindup;t+=1/60)rr.model.animation.update(1/60,t,state('sweep',t));assert(rr.model.animation.ualWeight>.99,'fully on by the strike');
  // A cancelled attack (stun) eases out instead of snapping.
  rr.model.animation.update(1/60,1,{...state('sweep',1),stunRemaining:1});const w=rr.model.animation.ualWeight;assert(w>0&&w<1,'eases out when cut short ('+w.toFixed(2)+')');}
 const head=r.root.worldToLocal(r.model.parts.head.getWorldPosition(V())).y;
 // Sweep: high guard at the end of the windup, fastest through the cut, low in the follow-through.
 const W=c.swordWindup,S=c.swordSwing,sw=play(r,'sweep'),guard=at(sw,W-.03),cut=peak(sw,W-.1,W+S+.15),low=lowest(sw,W,W+S+.1);
 assert(guard.y>head,'sweep windup ends in a high guard (tip '+guard.y.toFixed(1)+' vs head '+head.toFixed(1)+')');
 assert(cut.t>W-.05&&cut.t<W+S+.15,'sweep blade fastest in the cut ('+cut.t.toFixed(2)+' s)');
 assert(low.y<guard.y-4,'sweep cuts down low ('+low.y.toFixed(1)+')');
 report.sweep={guardTip:+guard.y.toFixed(1),cutAt:+cut.t.toFixed(2),cutSpeed:Math.round(cut.speed),finishTip:+low.y.toFixed(1)};
 // Overhead: the leap's raised blade, then a downward cut.
 r.reset();r.spawn();const ov=play(r,'overhead'),og=at(ov,W-.03),oc=peak(ov,W-.1,W+S+.15),ol=lowest(ov,W,W+S+.1);
 assert(og.y>head&&oc.t>W-.05&&ol.y<og.y-4,'overhead: raised, fast cut down low ('+[og.y,oc.t,ol.y].map(v=>v.toFixed(2))+')');
 // Wave: two cuts, one per volley.
 r.reset();r.spawn();const wv=play(r,'wave'),WW=c.waveWindup,I=c.waveVolleyInterval,WS=c.waveSwing;
 const c1=peak(wv,WW-.1,WW+WS+.1),c2=peak(wv,WW+I-.1,WW+I+WS+.1);
 assert(c1.speed>60&&c2.speed>60,'wave: forehand and backhand cuts ('+Math.round(c1.speed)+', '+Math.round(c2.speed)+')');
 // Dash: the trailing crouch, then a fast slash.
 r.reset();r.spawn();const ds=play(r,'dash'),slash=peak(ds,c.dashWindup+.5-.05,c.dashWindup+.5+c.swordSwing*.8+.1);
 assert(slash.speed>60,'dash: fast slash ('+Math.round(slash.speed)+')');
 report.attacks={overheadCut:+oc.t.toFixed(2),waveCuts:[Math.round(c1.speed),Math.round(c2.speed)],dashSlash:Math.round(slash.speed)};
 // Frame-rate independence: at the strike frame the blade is in the same place at 30, 60 and 120 Hz.
 const strike=hz=>{r.reset();r.spawn();const s=play(r,'sweep',hz);return at(s,W+S*.5).y;},y60=strike(60);
 for(const hz of [30,120]){const y=strike(hz);assert(Math.abs(y-y60)<1,hz+' Hz strike tip '+y.toFixed(2)+' vs '+y60.toFixed(2));}
}
// 'keyed' restores the original timelines.
{
 const r=ronin({...RONIN,swordMotion:'keyed'});assert(!r.model.animation.ual,'keyed motion selectable');
 const s=play(r,'sweep');assert(r.model.animation.ualWeight===0&&s.length>100,'keyed sweep plays without the clips');
}
console.log('PASS Astra Ronin UAL2 sword motion:',JSON.stringify(report));
