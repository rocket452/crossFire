import * as THREE from './vendor/three.module.js';
import {sfx} from './sfx.js?v=feedback2';
// Combat feel ("juice") in one place: trauma camera shake, directional kick, recoil, charge FOV squeeze, per-hit freeze
// frames, hit-confirm audio layers and sound ducking. Everything is driven by a few config tables so it can be tuned
// without touching gameplay code. Camera offsets are applied just before the frame renders and removed right after, so
// they never leak into aim, hero cameras or physics.
export const JUICE={
 shake:{decay:1.6,pitch:1.2,yaw:.8,roll:2,hz:22,max:1},                 // degrees at trauma 1; strength = trauma^2
 kick:{stiffness:300,damping:22},                                         // directional spring (metres)
 recoilReturn:{stiffness:520,damping:36},                                 // pitch spring: settles in roughly 80-140 ms
 freeze:{timeScale:.05,minGap:.4,heavyBypass:.09},                        // world speed during a freeze; gap between freezes
 lanceFov:{narrow:5,release:.09,pull:.15},                                // degrees squeezed over the charge; snap-back seconds; camera pull (m)
 confirm:{freq:3000,kill:.92,weakSemitones:5,gain:.16,minGap:.045},       // hit-confirm tick, never spatial
 punch:{from:92,to:58,seconds:.07,gain:.5,minGap:.15},                    // 60-90 Hz thump for heavy hits only
 duck:{db:-7,hold:.15,release:.3},
 // kind -> feel. stop/kill/weak are freeze seconds; trauma adds to the shake; kick is metres along the hit direction.
 // Rapid-fire weapons (shuriken, sunburst, volleys, drone fire) deliberately have no entry: they never freeze.
 hits:[
  {match:/dash|shadow-strike/,stop:.06,kill:.07,trauma:.2,kick:.07},
  {match:/slash/,stop:.05,kill:.06,trauma:.15,kick:.08},
  {match:/thunder-punch/,stop:.06,kill:.08,trauma:.3,kick:.1,punch:true},
  {match:/lance|solar-cannon/,stop:.05,weak:.08,kill:.07,trauma:.3,kick:.12,punch:true},
  {match:/bomb|blast/,stop:.06,kill:.07,trauma:.35,kick:.1,punch:true},
  {match:/sky-strike|strike/,stop:.09,kill:.09,trauma:.6,kick:.14,punch:true},
  {match:/arrival|teleport/,stop:.11,kill:.11,trauma:.4,kick:.12,punch:true},
  {match:/./,stop:0,trauma:0,kick:0}
 ]
};
const tmpV=new THREE.Vector3(),tmpQ=new THREE.Quaternion(),tmpE=new THREE.Euler(),DEG=Math.PI/180;
const noise=(t,s)=>Math.sin(t*JUICE.shake.hz+s)*.6+Math.sin(t*JUICE.shake.hz*.61+s*2.3)*.4;
// Exact damped motion for the two underdamped camera springs. The old
// Euler step could reverse the first impulse or grow at 20 fps.
function spring(s,{stiffness:k,damping},dt){
 if(!s.x&&!s.v)return;
 const d=damping*.5,w=Math.sqrt(k-d*d),a=Math.exp(-d*dt);
 const c=a*Math.cos(w*dt),b=a*Math.sin(w*dt)/w,x=s.x;
 s.x=c*x+b*(s.v+d*x);s.v=c*s.v-b*(k*x+d*s.v);
 if(Math.abs(s.x)+Math.abs(s.v)<1e-6)s.x=s.v=0;
}
export class Juice{
 constructor(){
  this.t=0;this.traumaValue=0;this.stop=0;this.lastFreeze=-9;this.lastConfirm=-9;this.lastPunch=-9;
  this.pitch={x:0,v:0};this.pull={x:0,v:0};this.kickX={x:0,v:0};this.kickY={x:0,v:0};this.kickZ={x:0,v:0};
  this.fov={x:0,v:0};this.chargeTarget=0;this.chargeAge=9;this.applied=null;this.weakUntil=-1;this.overlay=null;this.saved={q:new THREE.Quaternion(),p:new THREE.Vector3()};
 }
 // ---- shake / kick / recoil
 trauma(amount,{at=null,range=60,camera=null}={}){
  let a=amount;if(at&&camera?.position){const d=camera.position.distanceTo(at);a*=Math.max(0,1-d/range);}
  this.traumaValue=Math.min(JUICE.shake.max,this.traumaValue+a);
 }
 // Old single-value shake sources feed trauma through max(), so they never stack.
 legacyShake(v){if(v>0)this.traumaValue=Math.max(this.traumaValue,Math.min(1,v*.4));}
 kick(direction,metres){if(!direction||!metres)return;this.kickX.v+=direction.x*metres*40;this.kickY.v+=direction.y*metres*40;this.kickZ.v+=direction.z*metres*40;}
 // pitchDeg: upward camera kick; pull: metres the camera is pushed back (springs home).
 recoil(pitchDeg,pull=0){this.pitch.v+=pitchDeg*34;this.pitch.x+=pitchDeg*.35;if(pull)this.pull.v+=pull*40;}
 reactive(kind){return (JUICE.hits.find(h=>h.match.test(kind))?.stop||0)>0;}
 // ---- freeze frames
 freeze(seconds){
  if(!(seconds>0))return false;
  const gap=this.t-this.lastFreeze;if(this.stop>0&&seconds<=this.stop)return false;
  if(gap<JUICE.freeze.minGap&&seconds<JUICE.freeze.heavyBypass)return false;
  this.stop=Math.max(this.stop,seconds);this.lastFreeze=this.t;return true;
 }
 get frozen(){return this.stop>0;}
 // ---- charge squeeze (Sunlance): call every frame while charging with 0..1
 charge(fraction){this.chargeTarget=THREE.MathUtils.clamp(fraction,0,1);this.chargeAge=0;this.showVignette(this.chargeTarget);}
 release(fire=false){this.chargeTarget=0;this.chargeAge=9;this.showVignette(0);if(fire)this.fovSnap=true;}
 ready(){this.ring(.8);sfx.tone({freq:1560,to:1560,dur:.1,type:'triangle',gain:.2,attack:.004});sfx.tone({freq:2340,to:2340,dur:.14,type:'sine',gain:.1,attack:.004});this.pull.v+=.06*40;}
 // ---- hit feel: called once per damaging player hit
 markWeak(){this.weakUntil=this.t+.05;}
 hit({kind='',damage=0,killed=false,weak=false,point=null,direction=null,camera=null,distance=0,sound=true}={}){
  if(!(damage>0))return;
  const feel=JUICE.hits.find(h=>h.match.test(kind))||JUICE.hits.at(-1);
  weak=weak||this.t<this.weakUntil;
  const near=camera&&point?Math.max(0,1-camera.position.distanceTo(point)/110):1;
  if(feel.stop)this.freeze(killed?feel.kill||feel.stop:weak?feel.weak||feel.stop:feel.stop);
  if(feel.trauma)this.trauma(feel.trauma*(weak?1.15:1)*(.4+.6*near));
  if(feel.kick&&direction)this.kick(direction,feel.kick);
  if(sound)this.confirm({killed,weak,heavy:!!feel.punch});
 }
 // A tick that ignores distance and pan so the player always hears that the hit landed; heavy hits add a low thump.
 confirm({killed=false,weak=false,heavy=false}={}){
  const c=JUICE.confirm;if(this.t-this.lastConfirm<c.minGap&&!killed)return;this.lastConfirm=this.t;
  let f=c.freq*(weak?2**(c.weakSemitones/12):1)*(killed?c.kill:1);
  if(!heavy&&!killed)sfx.play('electricHit',{volume:1});
  else sfx.tone({freq:f,to:f*.98,dur:killed?.09:.04,type:'triangle',gain:c.gain,attack:.002,tail:killed?.08:0});
  if(heavy&&this.t-this.lastPunch>JUICE.punch.minGap){this.lastPunch=this.t;const p=JUICE.punch;
   sfx.tone({freq:p.from,to:p.to,dur:p.seconds,type:'sine',gain:p.gain,attack:.003,tail:.03});sfx.duck(JUICE.duck.db,JUICE.duck.hold,JUICE.duck.release);}
 }
 // ---- screen-space helpers (gold vignette while charging, expanding ring on ready)
 ensureOverlay(){
  if(this.overlay||typeof document==='undefined')return this.overlay;
  const v=document.createElement('div');v.setAttribute('aria-hidden','true');
  v.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:7;opacity:0;transition:opacity .12s;background:radial-gradient(ellipse at center,transparent 58%,rgba(255,196,64,.34) 100%)';
  const r=document.createElement('div');r.setAttribute('aria-hidden','true');
  r.style.cssText='position:fixed;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;border:2px solid #ffe29a;border-radius:50%;pointer-events:none;z-index:7;opacity:0;box-shadow:0 0 18px #ffc85a';
  const f=document.createElement('div');f.setAttribute('aria-hidden','true');f.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:7;opacity:0';
  document.body.append(v,r,f);return this.overlay={v,r,f};
 }
 showVignette(f){const o=this.ensureOverlay();if(o)o.v.style.opacity=String(Math.min(f*.55,.55));}
 // A white-blue screen flash for lightning that lands near the camera (alpha 0..1, fades over ~0.3 s).
 flash(alpha,color='220,240,255'){
  const o=this.ensureOverlay();if(!o||!(alpha>.01))return;
  o.f.style.background='rgba('+color+',1)';o.f.animate([{opacity:Math.min(.75,alpha)},{opacity:0}],{duration:320,easing:'ease-out'});
 }
 ring(scale=1,at=null){
  const o=this.ensureOverlay();if(!o)return;const r=o.r;
  if(at){r.style.left=at.x+'px';r.style.top=at.y+'px';}else{r.style.left='50%';r.style.top='50%';}
  r.animate([{opacity:.95,transform:'scale('+1.4*scale+')'},{opacity:.0,transform:'scale('+(1.0*scale*.9)+')'}],{duration:260,easing:'cubic-bezier(.2,1.4,.4,1)'});
 }
 // ---- per-frame
 update(elapsed){
  const dt=Math.max(0,elapsed);this.t+=elapsed;
  this.stop=Math.max(0,this.stop-elapsed);
  this.traumaValue=Math.max(0,this.traumaValue-JUICE.shake.decay*dt);
  this.chargeAge+=elapsed;if(this.chargeAge>.12&&this.chargeTarget>0){this.chargeTarget=0;this.showVignette(0);}
  const R=JUICE.recoilReturn,K=JUICE.kick;
  spring(this.pitch,R,dt);spring(this.pull,K,dt);
  spring(this.kickX,K,dt);spring(this.kickY,K,dt);spring(this.kickZ,K,dt);
  // FOV: ease toward the squeeze while charging; spring back fast on release.
  const target=-JUICE.lanceFov.narrow*(this.chargeTarget*this.chargeTarget);
  if(this.chargeTarget>0)this.fov.x+=(target-this.fov.x)*(1-Math.exp(-dt*11));
  else this.fov.x*=Math.exp(-dt/(JUICE.lanceFov.release*.35));
 }
 active(){return this.traumaValue>.001||Math.abs(this.pitch.x)>.01||Math.abs(this.pull.x)>.002||Math.abs(this.kickX.x)+Math.abs(this.kickY.x)+Math.abs(this.kickZ.x)>.002||Math.abs(this.fov.x)>.02;}
 begin(camera,now){
  if(!this.active()){this.applied=null;return;}
  const s=this.traumaValue*this.traumaValue,sh=JUICE.shake,t=now/1000;
  this.applied=this.saved;this.saved.q.copy(camera.quaternion);this.saved.p.copy(camera.position);this.saved.fov=camera.fov;
  tmpE.set((noise(t,1.3)*sh.pitch*s+this.pitch.x)*DEG,noise(t,7.1)*sh.yaw*s*DEG,noise(t,13.7)*sh.roll*s*DEG,'YXZ');
  camera.quaternion.multiply(tmpQ.setFromEuler(tmpE));
  camera.position.add(tmpV.set(this.kickX.x,this.kickY.x,this.kickZ.x));camera.position.add(tmpV.set(0,0,this.pull.x).applyQuaternion(this.applied.q));
  if(this.fov.x){camera.fov=this.applied.fov+this.fov.x;camera.updateProjectionMatrix();}
  camera.updateMatrixWorld();
 }
 end(camera){
  const a=this.applied;if(!a)return;this.applied=null;
  camera.quaternion.copy(a.q);camera.position.copy(a.p);
  if(camera.fov!==a.fov){camera.fov=a.fov;camera.updateProjectionMatrix();}
  camera.updateMatrixWorld();
 }
}
export const juice=new Juice();
