import * as THREE from './vendor/three.module.js';

// Procedural animation for Pyroclast's shared skeleton. Each frame builds a target pose from the
// boss state (hover, fireball volley, tornado summon, meteor call, Flare Dash, burnout, stun, death)
// and drives every joint toward it with a damped spring, so moves blend with anticipation and follow-through.
const clamp=THREE.MathUtils.clamp,ease=t=>t*t*(3-2*t);
const JOINTS=['pelvis','torso','head','shoulderL','shoulderR','elbowL','elbowR','handL','handR','hipL','hipR','kneeL','kneeR','ankleL','ankleR','cape','tassetL','tassetR','tail-1','tail1','hemL','hemR','plume'];
const SIDE={L:1,R:-1};
const _tmp=new THREE.Vector3(),_diff=new THREE.Vector3(),_kick=new THREE.Vector3();

function blendVec3(out,to,a){
 for(let i=0;i<3;i++)out[i]+=(to[i]-out[i])*a;
 return out;
}

export class PyroclastRig {
 constructor(model){
  this.model=model;this.P=model.parts;this.joints={};
  for(const k of JOINTS)if(this.P[k])this.joints[k]={x:new THREE.Vector3().setFromEuler(this.P[k].rotation),v:new THREE.Vector3()};
  this.curl={L:{x:.45,v:0},R:{x:.45,v:0}};
  this.lastHealth=null;this.flow=0;this.phaseBlend=0;
 }
 reset(){for(const j of Object.values(this.joints)){j.x.set(0,0,0);j.v.set(0,0,0);}for(const c of Object.values(this.curl)){c.x=.45;c.v=0;}this.flow=0;this.phaseBlend=0;}
 // Sharp reaction to damage: torso and head snap back, arms fling out, then the springs recover.
 flinch(strength=1){
  const s=clamp(strength,.2,1.5),J=this.joints;
  J.torso?.v.add(_kick.set(-5.2*s,(Math.random()-.5)*4.2*s,(Math.random()-.5)*3.4*s));J.head?.v.add(_kick.set(-7.4*s,0,0));
  J.shoulderL?.v.add(_kick.set(1.6*s,0,4.2*s));J.shoulderR?.v.add(_kick.set(1.6*s,0,-4.2*s));
  J.elbowL?.v.add(_kick.set(-2.5*s,0,0));J.elbowR?.v.add(_kick.set(-2.5*s,0,0));
  J.hipL?.v.add(_kick.set(3*s,0,0));J.hipR?.v.add(_kick.set(3*s,0,0));
 }
 kick(joint,x=0,y=0,z=0){this.joints[joint]?.v.add(_kick.set(x,y,z));}

 // ---- poses ----------------------------------------------------------------------------------
 hover(c){
  // Flight pose: he is held up by boot jets, so the body leans into every acceleration, the legs trail and swing against it, the head
  // stays level and the arms balance like a hovering diver. `localAccel` is the smoothed acceleration in body space (x left, z forward).
  const t=c.t,br=Math.sin(t*1.6),br2=Math.cos(t*1.6),lv=c.localVel,la=c.localAccel||{x:0,y:0,z:0},th=c.thrust??.6;
  const fwd=clamp(lv.z/13,-1,1),lat=clamp(lv.x/13,-1,1),up=clamp(lv.y/8,-1,1),af=clamp(la.z/9,-1,1),al=clamp(la.x/9,-1,1),au=clamp(la.y/8,-1,1);
  const drift=Math.sin(t*1.1),drift2=Math.sin(t*1.1+2.1),tx=-.04+.035*br+fwd*.17+af*.13,tz=-lat*.14-al*.11+.03*Math.sin(t*.9);
  const yawCounter=clamp(c.look.yaw*.18,-.15,.15);
  return {
   pelvis:[0,-al*.05-yawCounter*.4,al*.03],torso:[tx,-al*.05+.02*drift+yawCounter,tz],head:[c.look.pitch*.85-tx*.6,c.look.yaw*.8-yawCounter*.5,-tz*.7],
   shoulderL:[.14-fwd*.1+up*.15+af*.13+.03*drift,0,.5+.04*br+.02*br2+Math.max(0,-lat)*.15+Math.max(0,al)*.12+au*.06],
   shoulderR:[.14-fwd*.1+up*.15+af*.13+.03*drift2,0,-.5-.04*br-.02*br2-Math.max(0,lat)*.15-Math.max(0,-al)*.12-au*.06],
   elbowL:[-.55-.05*br-Math.abs(af)*.12,0,0],elbowR:[-.55-.05*br-Math.abs(af)*.12,0,0],
   handL:[-.2-th*.18,0,.15],handR:[-.2-th*.18,0,-.15],   // palms tip toward the ground as the thrust rises
   hipL:[-.19+fwd*.38+af*.16+.09*Math.sin(t*1.65)-up*.15,.08,.105-lat*.09+al*.05],
   hipR:[.12+fwd*.33+af*.16+.08*Math.sin(t*1.65+2.2)-up*.08,-.08,-.11-lat*.09+al*.05],
   kneeL:[.46+fwd*.16+Math.max(0,up)*.3+.10*drift+Math.abs(af)*.1,0,0],kneeR:[.54+fwd*.2+.1*drift2,0,0],
   ankleL:[.28+.18*th+au*.08,0,0],ankleR:[.16+.16*th+au*.08,0,0],   // toes point at the jets
   curl:{L:.5-.14*th,R:.5-.14*th},k:{}
  };
 }
 // Arm presets for a hand on side s ('L' +1, 'R' -1).
 static arm(name,s,pitch){
  switch(name){
   case 'cock':return {sh:[.42,s*.36,s*.72],el:[-1.72,0,0],hd:[-.48,0,s*-.14],curl:.35};
   case 'thrust':return {sh:[-1.52+pitch,s*-.12,s*.08],el:[-.06,0,0],hd:[-1.05,0,0],curl:.02};
   case 'aim':return {sh:[-1.35+pitch,0,s*.12],el:[-.18,0,0],hd:[-.85,0,0],curl:.12};
   case 'guard':return {sh:[-.75+pitch*.5,s*-.15,s*.32],el:[-1.2,0,0],hd:[-.48,0,0],curl:.58};
   case 'raise':return {sh:[-2.88,0,s*.28],el:[-.12,0,0],hd:[-.3,0,0],curl:.95};
   case 'point':return {sh:[-1.45+pitch,0,s*.1],el:[-.05,0,0],hd:[-.5,0,0],curl:.12};
  }
 }
 setArm(p,key,name,pitch,blend=1){
  const a=PyroclastRig.arm(name,SIDE[key],pitch);
  blendVec3(p['shoulder'+key],a.sh,blend);blendVec3(p['elbow'+key],a.el,blend);blendVec3(p['hand'+key],a.hd,blend);
  p.curl[key]+=(a.curl-p.curl[key])*blend;
 }
 pose(c){
  const p=this.hover(c),s=c.state,pitch=clamp(c.look.pitch,-.5,.9),t=c.t;
  if(c.mode==='dying'){
   const flail=(k,ph)=>{const sd=SIDE[k];p['shoulder'+k]=[Math.sin(t*7+ph)*1.1-.6,0,sd*(1.3+.5*Math.sin(t*5+ph))];p['elbow'+k]=[-.7+.5*Math.sin(t*9+ph),0,0];p['hand'+k]=[.3,0,0];p.curl[k]=.9;
    p['hip'+k]=[.6*Math.sin(t*6+ph*1.5),0,sd*.25];p['knee'+k]=[.9+.3*Math.sin(t*8+ph),0,0];};
   flail('L',0);flail('R',2.1);p.torso=[-.45,0,.2*Math.sin(t*4)];p.head=[-.7,0,0];p.k={all:10};return p;
  }
  // Burnout: heavy panting exhaustion & sputtering embers (visually distinct from impact stun while keeping a slump).
  if(c.burnedOut){
   const pant=Math.sin(t*5.4),sway=Math.sin(t*1.9);
   p.shoulderL=[.38+.08*pant,0,.24+.06*sway];p.shoulderR=[.38-.08*pant,0,-.24+.06*sway];
   p.elbowL=[-.32+.1*pant,0,0];p.elbowR=[-.32-.1*pant,0,0];
   p.handL=[.2+.1*Math.sin(t*8),0,0];p.handR=[.2-.1*Math.sin(t*8),0,0];
   p.curl.L=.32+.2*Math.max(0,pant);p.curl.R=.32+.2*Math.max(0,-pant);
   p.hipL=[.35+.05*pant,0,.05];p.hipR=[.52-.05*pant,0,-.05];p.kneeL=[.55+.08*pant,0,0];p.kneeR=[.92,0,0];
   p.ankleL=[.28,0,0];p.ankleR=[.2,0,0];
   p.torso=[.48+.08*pant,.04*sway,.06*Math.sin(t*2.6)+.025*Math.sin(t*23)];
   p.head=[.72+.08*pant,.1*sway,.05*Math.sin(t*2.1)];
   p.k={all:6};return p;
  }
  if(c.stunned){
   for(const k of ['L','R']){const sd=SIDE[k];p['shoulder'+k]=[.3,0,sd*.18];p['elbow'+k]=[-.25,0,0];p['hand'+k]=[.1,0,0];p.curl[k]=.25;p['hip'+k]=[.4,0,sd*.04];p['knee'+k]=[.5,0,0];p['ankle'+k]=[.35,0,0];}
   p.torso=[.5,0,.08*Math.sin(t*3)+.04*Math.sin(t*31)];p.head=[.75,0,.05*Math.sin(t*2.3)];p.k={all:5};return p;
  }
  // Flare Dash: aerodynamic jet burst pose leaning into the dash vector.
  if(c.dashing){
   const ld=c.dashLocalDir||{x:0,z:-1},back=ld.z<0,lat=clamp(ld.x,-1,1);
   // Bank into the turn and counter-rotate the head to keep sight of the target.
   p.torso=[back?-.32:.49,-lat*.33,-lat*.32];p.pelvis=[0,lat*.15,-lat*.12];p.head=[back?.29:-.38,c.look.yaw*.75+lat*.18,lat*.22];
   p.shoulderL=[back?-.45:.65,0,.65-lat*.25];p.shoulderR=[back?-.45:.65,0,-.65-lat*.25];
   p.elbowL=[-.35,0,0];p.elbowR=[-.35,0,0];p.handL=[-.35,0,.25];p.handR=[-.35,0,-.25];p.curl={L:.15,R:.15};
   p.hipL=[back?-.45:.58,0,.13-lat*.22];p.hipR=[back?.2:-.12,0,-.13-lat*.22];
   p.kneeL=[back?.95:.25,0,0];p.kneeR=[back?.28:.85,0,0];
   p.ankleL=[.75,0,0];p.ankleR=[.75,0,0];
   p.k={all:28};return p;
  }
  // Flare Dash Tell: coiled spring crouch right before he rockets away.
  if(c.dashPending>0){
   const u=ease(clamp(1-c.dashPending/.33,0,1));
   p.torso=[-.14-.14*u,0,0];p.head=[pitch*.8+.14*u,c.look.yaw*.9,0];
   p.shoulderL=[.35+.25*u,0,.42-.16*u];p.shoulderR=[.35+.25*u,0,-.42+.16*u];
   p.elbowL=[-1.25-.45*u,0,0];p.elbowR=[-1.25-.45*u,0,0];
   p.curl={L:.85,R:.85};
   p.hipL=[-.35*u,0,.12];p.hipR=[-.25*u,0,-.12];p.kneeL=[.5+.55*u,0,0];p.kneeR=[.65+.45*u,0,0];
   p.k={all:22};return p;
  }
  // Reignition surge right after burnout recovers.
  if(c.reignite>0){
   const u=Math.sin(clamp(c.reignite,0,1)*Math.PI);
   p.torso=[-.35*u,0,0];p.head=[-.48*u,c.look.yaw*.6,0];
   p.shoulderL=[.4*u,0,1.25*u];p.shoulderR=[.4*u,0,-1.25*u];
   p.elbowL=[-1.1*u,0,0];p.elbowR=[-1.1*u,0,0];
   p.curl={L:.95,R:.95};p.hipL=[-.18*u,0,.15];p.hipR=[.25*u,0,-.15];
   p.k={arms:24,torso:22,legs:18};return p;
  }
  // During Mission 3's volcanic ascent, hold both arms toward the eruption sky.
  if(c.volcanoPose){
   const lift=.9+.06*Math.sin(t*2.4),flicker=Math.sin(t*7)*.035;
   for(const k of ['L','R']){const sd=SIDE[k];p['shoulder'+k]=[-2.55*lift+flicker,0,sd*.62];p['elbow'+k]=[-.32,0,0];p['hand'+k]=[-.18,0,sd*-.08];p.curl[k]=.88;p['hip'+k]=[.08,0,sd*.04];p['knee'+k]=[.2,0,0];p['ankle'+k]=[.72,0,0];}
   p.torso=[-.12,0,0];p.head=[-.42,0,0];p.k={arms:11,torso:12,legs:18};return p;
  }
  const a=c.attack,active=s.name==='windup'||s.name==='attack';
  if(a==='fireballs'&&(active||s.name==='recover')){
   // The projectile uses the live palm at release. Lead the arm spring, then
   // transfer weight to the opposite side while the throwing hand recoils.
   const th=c.throw,wind=s.name==='windup',recover=s.name==='recover';
   const w=wind?ease(clamp(s.t/(s.duration*.68),0,1)):recover?1-ease(clamp(s.t/s.duration,0,1)):1;
   const reach=ease(clamp((.21-th.untilNext)/.155,0,1));
   let twist=0;
   for(const key of ['L','R']){
    const sd=SIDE[key],next=th.next===key&&th.remaining>0;
    const age=th.last?.hand===key?t-th.last.time:Infinity;
    const release=1-ease(clamp((age-.055)/.22,0,1));
    const push=next?reach:release;
    this.setArm(p,key,next?'cock':'guard',pitch,w);
    this.setArm(p,key,'thrust',pitch,push*w);
    twist+=sd*((next?.38:0)*(1-push)-.24*push)*w;
   }
   const turn=clamp(twist,-.42,.42);
   p.torso=[p.torso[0]+(.19*reach-.09)*w,turn,p.torso[2]+turn*.16];
   p.pelvis=[0,-turn*.32,-turn*.1];p.head=[pitch*.86-p.torso[0]*.65,c.look.yaw*.82-turn*.68,0];
   blendVec3(p.hipL,[-.22-turn*.32,0,.14],w);blendVec3(p.hipR,[.1+turn*.32,0,-.11],w);
   blendVec3(p.kneeL,[.63,0,0],w);blendVec3(p.kneeR,[.74,0,0],w);
   p.k={arms:recover?14:wind&&reach===0?16:32,torso:22};return p;
  }
  if(a==='tornadoes'&&(active||s.name==='recover')){
   if(s.name==='windup'){
    const w=ease(Math.min(1,s.t/s.duration)),swirl=Math.sin(t*7.5)*.08*w;
    // Wind the shoulders against the hips before the two-handed slam.
    const coil=Math.sin(Math.PI*w);
    p.pelvis[1]=-.16*coil;
    for(const k of ['L','R']){const sd=SIDE[k];p['shoulder'+k]=[-.34*w+swirl*sd,0,sd*(.5+1.88*w)];p['elbow'+k]=[-.45+.28*w,0,0];p['hand'+k]=[-.25*w,0,sd*.35*w];p.curl[k]=w<.8?.5*(1-w/.8):(w-.8)/.2*.95;
     p['hip'+k]=[.1-.38*w,0,sd*(.07+.12*w)];p['knee'+k]=[.4+.65*w,0,0];p['ankle'+k]=[.52,0,0];}
    p.torso=[-.07-.32*w,.42*coil,.04*Math.sin(t*6)*w];p.head=[pitch*(1-w)-.48*w,-.23*coil,0];p.k={arms:10,torso:10};
   }else{
    // Aerial slam: arms whip down and out, knees tuck, head drives down at the ground.
    const r=s.name==='recover'?ease(Math.min(1,s.t/s.duration)):0,hold=1-r;
    const slam={shoulder:-1.05+pitch*.3,el:-.08,hand:-.9};
    for(const k of ['L','R']){const sd=SIDE[k],h=p;
     h['shoulder'+k]=h['shoulder'+k].map((v,i)=>v*r+[slam.shoulder,0,sd*.44][i]*hold);h['elbow'+k]=h['elbow'+k].map((v,i)=>v*r+[slam.el,0,0][i]*hold);
     h['hand'+k]=h['hand'+k].map((v,i)=>v*r+[slam.hand,0,0][i]*hold);h.curl[k]=h.curl[k]*r;
     h['hip'+k]=h['hip'+k].map((v,i)=>v*r+[-.62,0,sd*.16][i]*hold);h['knee'+k]=h['knee'+k].map((v,i)=>v*r+[1.4,0,0][i]*hold);h['ankle'+k]=[.2*hold+.5*r,0,0];}
    p.torso=p.torso.map((v,i)=>v*r+[.44,0,0][i]*hold);p.head=p.head.map((v,i)=>v*r+[.36+pitch*.4,0,0][i]*hold);
    p.k={arms:30,torso:24,legs:20};
   }
   return p;
  }
  if(a==='meteors'&&(active||s.name==='recover')){
   if(s.name==='windup'){
    const w=ease(Math.min(1,s.t/s.duration)),tremor=Math.sin(t*14)*.03*w;
    for(const k of ['L','R']){const sd=SIDE[k];p['shoulder'+k]=[-2.95*w+p['shoulder'+k][0]*(1-w)+tremor,0,sd*(.5-.22*w)];p['elbow'+k]=[-.55+.45*w,0,0];p['hand'+k]=[-.25*w,0,0];p.curl[k]=.5*(1-w);
     p['hip'+k]=[.02,0,sd*.03];p['knee'+k]=[.25-.12*w,0,0];p['ankle'+k]=[.62+.22*w,0,0];}
    p.torso=[-.07-.24*w,0,0];p.head=[pitch*(1-w)-.62*w,0,0];p.k={arms:9,torso:9};
   }else if(s.name==='attack'){
    // Fist pumps: the hands alternate, each driving up from the guard at the chest and dropping back; a meteor pair leaves at each apex.
    // After the volley both hands rise together above the head, gather and tremble, then the arms slam down to release the finale.
    const M=c.meteors,gatherAt=M.spawnSeconds,slamAt=gatherAt+M.gatherSeconds;
    if(s.t>=gatherAt){
     const g=ease(clamp((s.t-gatherAt)/.45,0,1)),slam=ease(clamp((s.t-slamAt)/M.slamSeconds,0,1)),shake=Math.sin(t*38)*.035*g*(1-slam);
     for(const k of ['L','R']){const sd=SIDE[k];
      // Lift from the last pump's guard instead of dropping both arms to the sides.
      const lift=-.75+pitch*.5+(-2.25-pitch*.5)*g;
      p['shoulder'+k]=[lift*(1-slam)+(-.4+pitch*.3)*slam+shake,0,sd*(.32-.09*g)*(1-slam)+sd*.14*slam];
      p['elbow'+k]=[(-1.2+1.05*g)*(1-slam)-.35*slam,0,0];p['hand'+k]=[-.4*(1-slam)-.9*slam,0,sd*-.2*g*(1-slam)];p.curl[k]=.95;
      p['hip'+k]=[.05,0,sd*.04];p['knee'+k]=[.2+.15*slam,0,0];p['ankle'+k]=[.75,0,0];}
     p.torso=[-.18*g*(1-slam)+.5*slam,0,0];p.head=[-.55*g*(1-slam)+.3*slam+pitch*.3,0,0];p.k={arms:slam>0?34:14,torso:slam>0?28:12};
    }else{
     const slot=s.t/M.pumpPeriod,phase=Math.floor(slot)%2,u=slot%1;
     const amt=u<.45?ease(u/.45):1-ease((u-.45)/.55);
     for(const k of ['L','R']){this.setArm(p,k,'guard',pitch,1);if((k==='L')===(phase===0))this.setArm(p,k,'raise',pitch,amt);}
     for(const k of ['L','R']){const sd=SIDE[k];p['hip'+k]=[.05+.04*Math.sin(t*2+sd),0,sd*.04];p['knee'+k]=[.2,0,0];p['ankle'+k]=[.75,0,0];}
     const lean=phase?amt:-amt;
     p.pelvis[1]=-lean*.12;p.torso=[-.05-.11*amt,lean*.23,-lean*.13];p.head=[pitch*.9-.17*amt,c.look.yaw*.8-lean*.15,lean*.06];p.k={arms:26,torso:16};
    }
   }else if(s.name==='recover'){
    const u=1-ease(Math.min(1,s.t/s.duration));
    for(const k of ['L','R'])this.setArm(p,k,'guard',pitch,u*.65);
    p.torso[0]-=.08*u;p.k={arms:12,torso:12};
   }
   return p;
  }
  return p;
 }
 // ---- integrate --------------------------------------------------------------------------------
 update(dt,c){
  const pose=this.pose(c),k=pose.k||{},P=this.P;
  const stiff=key=>k.all??(key.startsWith('shoulder')||key.startsWith('elbow')||key.startsWith('hand')?k.arms:key.startsWith('hip')||key.startsWith('knee')||key.startsWith('ankle')?k.legs:key==='torso'||key==='pelvis'||key==='head'?k.torso:null)??12;
  // Cape and front coat tassets lag behind the body; they stream back and lift with speed or dash.
  const speed=c.localVel.length(),flowTarget=clamp(Math.max(speed/14,c.dashing?1:0),0,1.25);this.flow=THREE.MathUtils.damp(this.flow,flowTarget,c.dashing?12:3.2,dt);
  const lat=clamp(c.localVel.x/13,-1,1),vert=clamp(c.localVel.y/10,-.4,.4);
  pose.cape=[.12+this.flow*.48-vert*.32,0,-lat*.14];
  pose['tail-1']=[.2+this.flow*.4,0,-.05];pose.tail1=[.2+this.flow*.4,0,.05];
  if(P.plume){
   // The plume rises against head tilt. The split coat trails the flight
   // direction and clears the backs of the bent legs when he gathers power.
   const t=c.t,forward=clamp(c.localVel.z/14,-1,1),heat=c.burnedOut?.2:1;
   pose.plume=[-.28*(pose.head[0]+pose.torso[0])-.44*forward+.09*Math.sin(6*t)*heat,
    .13*Math.sin(4.8*t)*heat,.34*lat+.11*Math.sin(7*t+.8)*heat];
   for(const key of ['L','R']){
    const sd=SIDE[key],leg=pose['hip'+key][0]+pose['knee'+key][0]*.42;
    const lift=.13+.29*this.flow+.23*forward+.24*Math.max(0,leg);
    pose['hem'+key]=[lift+.055*Math.sin(5*t+sd),sd*.05*Math.sin(t*3),sd*(.04+.15*this.flow)-lat*.3];
   }
  }
  const n=Math.max(1,Math.ceil(dt/(1/120))),h=dt/n,zeta=.72;
  for(const [key,j] of Object.entries(this.joints)){
   const target=pose[key];if(!target)continue;_tmp.set(target[0],target[1],target[2]);
   const w=key==='plume'?16:key==='cape'||key.startsWith('hem')||key.startsWith('tail')||key.startsWith('tasset')?7:key==='head'?Math.max(10,stiff(key)):stiff(key);
   const w2h=w*w*h,damp=2*zeta*w*h;
   for(let i=0;i<n;i++){
    _diff.subVectors(_tmp,j.x);
    j.v.addScaledVector(_diff,w2h).addScaledVector(j.v,-damp);
    j.x.addScaledVector(j.v,h);
   }
   P[key].rotation.set(j.x.x,j.x.y,j.x.z);
  }
  for(const key of ['L','R']){
   const cs=this.curl[key],target=pose.curl?.[key]??.5,w=18;
   for(let i=0;i<n;i++){cs.v+=((target-cs.x)*w*w-2*zeta*w*cs.v)*h;cs.x+=cs.v*h;}
   const cv=clamp(cs.x,-.1,1.1);for(const f of P['fingers'+key]||[]){f.base.rotation.x=cv*1.25;f.mid.rotation.x=cv*1.45;}
   if(P['thumb'+key])P['thumb'+key].rotation.x=cv*.9;
   // Pauldrons ride partway with the arm; tassets keep an A-line flare and ride thigh swing + flight flow.
   const sh=P['shoulder'+key],pd=P['pauldron'+key];if(pd)pd.rotation.set(sh.rotation.x*.28,0,sh.rotation.z*.32-SIDE[key]*.08);
   const hip=P['hip'+key],ts=P['tasset'+key];if(ts)ts.rotation.set(Math.min(0,hip.rotation.x)*.85-this.flow*.22,0,SIDE[key]*.12+hip.rotation.z*.6-lat*.08);
  }
  return {flow:this.flow,sway:-lat};
 }
}

