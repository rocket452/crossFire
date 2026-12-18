import {Vector3,Mesh,SphereGeometry,MeshBasicMaterial,AdditiveBlending} from './vendor/three.module.js';
import {SOLAR_CONFIG} from './lux-solar.js?v=flare-1';
import {SunfallFx} from './sunfall-fx.js?v=r378x';
import {SolarCannonFx} from './solar-cannon-fx.js?v=7';
import {sfx} from './sfx.js?v=flare-1';
// Luxmancer in City Liberation Loadout: the Sunfall ultimate, the selected ability variants and passive perks on the
// run's LoadoutCombat. Energy costs, charge/lock/recharge times and lock rules are retuned through the hero's hooks.
const vec=p=>new Vector3().copy(p);
const solar='#ffcf55',UP=new Vector3(0,1,0);
const LUX_KINDS=['lance','spray','comet','flare','sunfall','solar-cannon'];
// Solar Cannon: hold V standing still to build a huge charge, release to lob it on a tank-cannon arc.
export const SOLAR_CANNON=Object.freeze({cost:75,charge:4.5,cooldown:30,radius:16,damage:1800,edge:.35,gravity:22,minFlight:1.2,maxFlight:3.4,minHold:.6,speed:45,range:150,muzzleHeight:3.3,buildingPower:90,buildingReach:.9});
export const SUNFALL=Object.freeze({cost:35,cooldown:30,delay:1,radius:9,damage:850,edge:.5});

export function installLux(combat,hero){
 const L=combat.loadout,run=combat.run,P=(a,k,d)=>L.param(a,k,d),state={
  cooldown:0,cannonCooldown:0,lastCost:{},refunded:new Set(),mines:[],sprayGround:0,streak:{unit:null,count:0},
  reserve:L.has('solar-reserve')?25:0,overload:0,overloadBlock:0,fullFor:0,channel:0,channelHealed:0,wasChanneling:false,
  station:{anchor:null,time:0,exhausted:null},heat:0,hot:0,lastHit:-9,lastLight:0,slowCommunion:0,
  stats:{sunfalls:0,mines:0,mineBursts:0,novas:0,sparks:0,refunds:0,absorbed:0,overloads:0,healed:0,lastLights:0,reserveDrawn:0,hotStreaks:0}};
 const direct=e=>!e.generated,costScale=()=>(state.overload>0?2:1)*(state.hot>0?.75:1);
 const communing=()=>hero.solarMode==='communion'&&!(hero.windup>0);

 // ---------------- costs, reserve and tuning
 combat.loadoutCost=(cost,kind)=>{
  if(kind==='spray'&&L.is('sunburst','nova-impact'))cost*=P('sunburst','drain',1)/P('sunburst','rate',1);
  if(kind==='blink'&&L.has('unbound-blink'))cost*=2;
  const paid=cost*costScale();if(kind)state.lastCost[kind]=paid;return paid;
 };
 // Solar Flare: a defensive burst around Luxmancer (stagger + a little damage), not a damage ability.
 combat.flare=origin=>{
  const radius=P('solar-flare','radius',9),damage=P('solar-flare','damage',40),at=vec(origin),ctx=combat.cast('flare',damage,at);
  const targets=combat.targets(at,radius);
  run.options.ring?.(at,radius,'#fff3c0');run.options.ring?.(at,radius*.55,'#ffd479');
  combat.area(at,radius,damage,ctx,'solar flare','#fff3c0',null,false);
  for(const t of targets)combat.stagger(t.unit,P('solar-flare','stagger',1.5));
  return targets.length;
 };
 combat.noBlinkCooldown=()=>L.has('unbound-blink');
 combat.drawReserve=need=>{if(!L.has('solar-reserve'))return 0;const drawn=Math.min(state.reserve,need);state.reserve-=drawn;state.stats.reserveDrawn+=drawn;return drawn;};
 combat.tune=(key,base)=>{
  let v=base;
  if(key==='lanceCharge'){if(L.is('sunlance','piercing-light'))v=P('sunlance','charge',v);if(state.hot>0)v*=.5;}
  if(key==='lockTime'&&state.hot>0)v*=.5;
  if(key==='sprayGap'&&L.is('sunburst','nova-impact'))v/=P('sunburst','rate',1);
  if(key==='spraySpread'&&L.is('sunburst','nova-impact'))v*=P('sunburst','spread',1);
  if(key==='recharge'){if(L.has('light-absorption'))v*=1.35;if(state.slowCommunion>0)v*=.8;}
  return v;
 };
 combat.communionBlocked=()=>state.overloadBlock>0;
 combat.lockCap=()=>L.is('comet','twin-volley')?8:4;
 combat.lockRule=(unit,locks)=>{if(L.is('comet','stacked-lock'))return 'repeat';if(!L.is('comet','focused-comet'))return undefined;const first=locks.find(u=>u.alive);if(!first)return undefined;return unit===first?'repeat':'skip';};

 // ---------------- damage modifiers
 combat.mods.push((hit,e)=>{
  const kind=e.kind;let f=1;if(!LUX_KINDS.includes(kind)&&!e.generated)return 1;
  if(direct(e)){
   if(kind==='spray'&&L.is('sunburst','solar-mine'))f*=P('sunburst','pellet',1);
   if(kind==='spray'&&L.is('sunburst','nova-impact'))f*=P('sunburst','damage',1);
   if(kind==='comet'&&L.allows('comet'))f*=P('comet','damage',1);
  }
  if(state.overload>0)f*=1.35;
  if(L.has('radiant-positioning'))f*=1+stationBonus();
  return f;
 });

 // ---------------- per-hit effects
 combat.events.on('hit',({hit,e})=>{
  const unit=hit.unit,kind=e.kind;if(!unit||!direct(e)||!LUX_KINDS.includes(kind))return;
  state.lastHit=combat.now;
  if(L.has('solar-efficiency')){const key=(e.c?.seq||0)+':'+kind+(kind==='comet'?':'+unit.id:'');if(!state.refunded.has(key)){state.refunded.add(key);const refund=(state.lastCost[kind]??SOLAR_CONFIG.attackCosts[kind]??0)*.3;hero.energy=Math.min(SOLAR_CONFIG.capacity,hero.energy+refund);state.stats.refunds+=refund;}if(state.refunded.size>256)state.refunded.clear();}
  if(L.has('thermal-feedback')){state.heat+=kind==='spray'?.2:1;if(state.heat>=20&&state.hot<=0){state.hot=5;state.heat=0;state.stats.hotStreaks++;run.options.ring?.(hero.root.position,2.4,'#ff9a3c');}}
  // Nova Impact: a streak of pellets on one enemy detonates.
  if(kind==='spray'&&L.is('sunburst','nova-impact')){const s=state.streak;if(s.unit===unit)s.count++;else{s.unit=unit;s.count=1;}
   if(s.count>=P('sunburst','streak',12)){s.count=0;const at=vec(hit.point);combat.area(at,P('sunburst','radius',5),P('sunburst','nova',160),e.c,'nova impact',solar,null,false);state.stats.novas++;}}
  // Cluster Comet: three sparks to nearby enemies.
  if(kind==='comet'&&L.is('comet','cluster-comet')){const at=vec(hit.point);for(const t of combat.targets(at,P('comet','radius',8),unit.entity).slice(0,P('comet','sparks',3))){combat.bolt(at,t,P('comet','spark',45),e.c,'cluster spark',{color:solar,passive:false});state.stats.sparks++;}}
 });
 // Solar Mine: pellets that strike the ground or a wall seed mines.
 combat.onSolarImpact=(shot,hit)=>{
  if(shot.kind!=='spray'||!L.is('sunburst','solar-mine')||hit?.unit)return;
  if(++state.sprayGround%P('sunburst','every',10))return;
  if(state.mines.length>=P('sunburst','max',4))state.mines.shift();
  state.mines.push({p:vec(hit.point),until:combat.now+P('sunburst','life',12),pulse:0});state.stats.mines++;
 };

 // ---------------- Sunfall (ultimate): a divine beam of blinding light
 const sunfx=new SunfallFx(hero.scene);
 // Follow the actual marker and beam lifetime, including the longer loadout variants.
 combat.sunfallRadiance=()=>{
  let level=0;
  for(const beam of sunfx.strikes){
   if(beam.telegraph)level=Math.max(level,.35+.65*beam.t/beam.life);
   else if(beam.t<beam.hold)return 1;
  }
  return level;
 };
 combat.castUltimate=(aim,origin,ray)=>{
  if(state.cooldown>0||!aim){hero.lowEnergyTime=.65;return false;}
  const variant=L.variant('sunfall'),point=vec(aim);
  let target=null;if(variant==='solar-singularity'){target=combat.targets(point,3.5)[0]||null;if(!target)return false;}
  const cost=variant==='solar-cataclysm'?P('sunfall','cost',45):SUNFALL.cost;
  if(!hero.spend(cost,'sunfall'))return false;
  state.cooldown=SUNFALL.cooldown;state.stats.sunfalls++;
  const cast=combat.cast('sunfall',SUNFALL.damage,point),ctx={...cast,kind:'sunfall'};
  hero.effects?.burst?.('lance',origin||point,vec(ray||UP),false);
  if(variant==='solar-singularity'){
   const unit=target.unit,ticks=Math.round(P('sunfall','seconds',1.5)/.1),per=P('sunfall','damage',1500)/ticks;
   {const sh=target.unit.shapes[0];sfx.play('sunfall',{at:point,priority:true});sunfx.strike(vec(sh?sh.center:point),{radius:P('sunfall','radius',2.5)*1.2,seconds:P('sunfall','seconds',1.5),camera:hero.player?.camera,follow:()=>{const s2=unit.alive&&unit.shapes[0];return s2?vec(s2.center).setY(point.y):null;}});hero.shake?.(2.5);}
   for(let i=0;i<ticks;i++)combat.delay(.1*i,()=>{if(!unit.alive)return;const shape=unit.shapes[0];if(!shape)return;const at=vec(shape.center);
    run.options.arc?.(at.clone().add(new Vector3(0,40,0)),at,solar);combat.damage({unit,part:shape.part,point:at},per,ctx);
    for(const t of combat.targets(at,P('sunfall','radius',2.5),unit.entity))combat.damage(t,per*P('sunfall','splash',.25),ctx);});
   return true;
  }
  const beamR=variant==='solar-cataclysm'?P('sunfall','radius',14):SUNFALL.radius;
  run.options.ring?.(point,beamR,solar);sunfx.telegraph(point,beamR,SUNFALL.delay);
  combat.delay(SUNFALL.delay,()=>{
   sfx.play('sunfall',{at:point,priority:true});sunfx.strike(point,{radius:beamR,seconds:variant==='solar-cataclysm'?P('sunfall','seconds',5):undefined,camera:hero.player?.camera});hero.shake?.(variant==='solar-cataclysm'?3:2.5);
   for(let i=0;i<4;i++)run.options.arc?.(point.clone().add(new Vector3((i-1.5)*.8,45,0)),point,solar);
   if(variant==='solar-cataclysm'){const radius=P('sunfall','radius',14),pulses=Math.round(P('sunfall','seconds',5)/P('sunfall','interval',.5));
    for(let i=0;i<pulses;i++)combat.delay(i*P('sunfall','interval',.5),()=>{run.options.ring?.(point,radius,solar);for(const t of combat.targets(point,radius))combat.damage(t,P('sunfall','damage',70),ctx);});return;}
   for(const t of combat.targets(point,SUNFALL.radius)){const d=vec(t.point).setY(point.y).distanceTo(point);combat.damage(t,SUNFALL.damage*(1-(1-SUNFALL.edge)*Math.min(1,d/SUNFALL.radius)),ctx);}
   run.options.ring?.(point,SUNFALL.radius*.6,'#fff3c0');
  });
  return true;
 };

 // ---------------- Solar Cannon (ultimate): stand still to charge, release to fire a ballistic solar shell
 const C=SOLAR_CANNON,glowMat=(color,opacity)=>new MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,toneMapped:false,blending:AdditiveBlending});
 const cfx=new SolarCannonFx(hero.scene);
 const cannon={phase:'idle',t:0,shell:null,blast:null,orb:null,mat:null,
  ensureOrb(){if(this.orb)return this.orb;this.mat=[glowMat('#fff3c0',.95),glowMat('#ffb43a',.45)];const g=new Mesh(new SphereGeometry(1,20,14),this.mat[0]),h=new Mesh(new SphereGeometry(1.6,20,14),this.mat[1]);g.add(h);g.frustumCulled=false;g.visible=false;hero.scene.add(g);this.orb=g;return g;},
  muzzle(){return vec(hero.root.position).add(new Vector3(0,C.muzzleHeight,0));},
  cancel(){this.phase='idle';this.t=0;cfx.stopCharge();if(this.orb&&!this.shell)this.orb.visible=false;},
  // Called every frame by the hero while the ultimate is equipped. Returns a status while the hero must stay in the casting pose.
  update(dt,{held,pressed,moving,aim}){
   if(this.phase==='idle'){
    if(!pressed||moving)return null;
    if(state.cannonCooldown>0||hero.energy+1e-8<C.cost){if(hero.energy+1e-8<C.cost)hero.lowEnergy(C.cost);else hero.lowEnergyTime=.65;return null;}
    this.phase='charging';this.t=0;
   }
   this.aim=aim;
   if(moving||hero.energy+1e-8<C.cost){this.cancel();if(hero.energy+1e-8<C.cost)hero.lowEnergy(C.cost);else hero.lowEnergyTime=.65;return null;}
   if(!held){if(this.t>=C.minHold&&aim)this.fire(aim,this.factor());else this.cancel();return null;}
   this.t+=dt;const p=Math.min(1,this.t/C.charge);
   sfx.loop('lux-cannon-charge','luxCannonCharge',{at:this.muzzle(),volume:.3+.7*p,priority:true});cfx.charge(this.muzzle(),p,dt);
   hero.shake?.(.12+.55*p*p+(p>=1?.2:0));
   return{label:p<1?'Charging '+Math.round(p*100)+'% · release to fire early':'FULL · release V to fire'};
  },
  // Being hit or knocked down mid-charge releases the shot at whatever charge it has built (the player cancelling by moving does not).
  // Damage (and building power) scales with how long the charge was held.
  factor(){return Math.max(.15,Math.min(1,this.t/C.charge));},
  interrupt(){if(this.phase!=='charging'||!this.aim||this.t<.2)return false;this.fire(this.aim,this.factor());return this.phase==='idle';},
  fire(aim,factor=1){
   if(!hero.spend(C.cost,'solar-cannon')){this.cancel();return;}
   cfx.stopCharge();this.ensureOrb();
   state.cannonCooldown=C.cooldown;state.stats.cannons=(state.stats.cannons||0)+1;
   const from=this.muzzle(),target=vec(aim);const flat=Math.hypot(target.x-from.x,target.z-from.z);
   if(flat>C.range){target.x=from.x+(target.x-from.x)/flat*C.range;target.z=from.z+(target.z-from.z)/flat*C.range;}
   const T=Math.min(C.maxFlight,Math.max(C.minFlight,from.distanceTo(target)/C.speed)),v=target.clone().sub(from).divideScalar(T);v.y+=.5*C.gravity*T;
   const cast=combat.cast('solar-cannon',C.damage*factor,target);
   sfx.play('solarRelease',{at:from,priority:true});this.shell={p:from.clone(),v,age:0,T,factor,ctx:{...cast,kind:'solar-cannon'}};this.phase='idle';this.t=0;
   run.options.ring?.(vec(hero.root.position),6,solar);hero.shake?.(1.5);hero.effects?.burst?.('lance',from,v.clone().normalize(),false);
  },
  step(dt){
   const s=this.shell,orb=this.orb;
   if(s){
    s.age+=dt;const prev=s.p.clone();s.v.y-=C.gravity*dt;s.p.addScaledVector(s.v,dt);
    const ground=hero.player?.terrain?.(s.p.x,s.p.z)??0,hit=hero.traceBolt?.(prev,s.p);
    orb.visible=true;orb.position.copy(s.p);orb.scale.setScalar(1.2+Math.sin(s.age*40)*.12);cfx.shell(s.p,s.age);this.mat[0].opacity=1;this.mat[1].opacity=.55;
    run.options.arc?.(prev,s.p.clone(),solar);
    if(hit||s.p.y<=ground+.2||s.age>s.T+2){this.impact(hit?.point?vec(hit.point):s.p.clone().setY(Math.max(ground,0)),hit,s.ctx,s.factor);this.shell=null;}
   }
   if(!s){if(orb)orb.visible=false;cfx.shell(null);}
  },
  impact(point,hit,ctx,factor=1){
   sfx.play('luxCannonImpact',{at:point,volume:1,priority:true});
   cfx.detonate(point,C.radius,hero.player?.camera);
   hero.onBlast?.(point,C.buildingPower*factor,C.radius*C.buildingReach,hit?.section||null);
   for(const t of combat.targets(point,C.radius)){const d=vec(t.point).setY(point.y).distanceTo(point);combat.damage(t,C.damage*factor*(1-(1-C.edge)*Math.min(1,d/C.radius)),ctx);}
   if(hit?.section)hero.onHit?.(hit,point,C.damage*factor,'solar');
   for(let i=0;i<4;i++)combat.delay(i*.12,()=>run.options.ring?.(point,C.radius*(.35+.22*i),i%2?'#fff3c0':solar));
   for(let i=0;i<6;i++)run.options.arc?.(point.clone().add(new Vector3((Math.random()-.5)*6,60,(Math.random()-.5)*6)),point.clone().add(new Vector3((Math.random()-.5)*C.radius*.4,0,(Math.random()-.5)*C.radius*.4)),solar);
   hero.effects?.burst?.('lance',point,UP,false);
   const near=1-Math.min(1,(hero.player?.camera?.position?.distanceTo(point)??0)/160);hero.shake?.(Math.max(.6,2.4*near));
   state.stats.cannonImpacts=(state.stats.cannonImpacts||0)+1;
  },
  dispose(){if(this.orb){this.orb.removeFromParent();this.orb.geometry?.dispose();this.orb.children.forEach(c=>c.geometry?.dispose());this.mat?.forEach(m=>m.dispose());this.orb=null;}this.shell=this.blast=null;}
 };
 combat.cannon=cannon;

 // ---------------- passives
 run.build.reduction=L.has('radiant-armor')?power=>{if(hero.energy<=60)return power;hero.energy=Math.max(0,hero.energy-4);state.stats.absorbed+=power*.25;return power*.75;}:null;
 function stationBonus(){const s=state.station;if(!s.anchor||s.time>=10)return 0;if(s.exhausted&&s.anchor.distanceTo(s.exhausted)<12)return 0;return Math.min(1,s.time/2)*.2;}
 const handler={
  step(dt){
   cannon.step(dt);sunfx.update(dt);cfx.update(dt);
   const now=combat.now;for(const k of ['cooldown','cannonCooldown','overload','overloadBlock','hot','slowCommunion','lastLight'])state[k]=Math.max(0,state[k]-dt);
   const channel=communing();
   // Solar Reserve refills only during Communion, once the tank is full.
   if(L.has('solar-reserve')&&channel&&hero.energy>=SOLAR_CONFIG.capacity-1e-6)state.reserve=Math.min(25,state.reserve+hero.solarRecharge*dt);
   // Light Absorption heals per full second of one uninterrupted channel.
   if(channel){state.channel+=dt;if(L.has('light-absorption')&&state.channel>=1&&state.channelHealed<30){state.channel-=1;const healed=run.build.heal?.(3)||0;state.channelHealed+=3;state.stats.healed+=healed;}}
   else{state.channel=0;state.channelHealed=0;}
   // Solar Overload: channel at full energy for 2 s.
   if(L.has('solar-overload')){if(channel&&hero.energy>=SOLAR_CONFIG.capacity-1e-6&&state.overload<=0){state.fullFor+=dt;if(state.fullFor>=2){state.overload=4;state.fullFor=0;state.stats.overloads++;hero.solarMode=null;combat.delay(4,()=>{state.overloadBlock=3;});run.options.ring?.(hero.root.position,3,'#ffef9a');}}else state.fullFor=0;}
   // Radiant Positioning
   if(L.has('radiant-positioning')){const s=state.station,p=vec(hero.root.position);if(!s.anchor||p.distanceTo(s.anchor)>4){s.anchor=p;s.time=0;}else{s.time+=dt;if(s.time>=10&&!s.exhausted)s.exhausted=s.anchor.clone();}if(s.exhausted&&p.distanceTo(s.exhausted)>=12)s.exhausted=null;}
   // Thermal Feedback cools off without hits.
   if(L.has('thermal-feedback')&&now-state.lastHit>3)state.heat=Math.max(0,state.heat-5*dt);
   // Last Light
   if(L.has('last-light')&&hero.energy<15&&state.lastLight<=0){state.lastLight=90;state.slowCommunion=10;hero.energy+=25;state.stats.lastLights++;const at=vec(hero.root.position);run.options.ring?.(at,6,'#fff3c0');for(const t of combat.targets(at,6))combat.stagger(t.unit,1);}
   // Solar Mines
   for(const m of [...state.mines]){if(m.until<=now){state.mines.splice(state.mines.indexOf(m),1);continue;}
    m.pulse-=dt;if(m.pulse<=0){m.pulse=.6;run.options.ring?.(m.p,1.2,solar);}
    if(combat.targets(m.p,P('sunburst','trigger',3)).length){state.mines.splice(state.mines.indexOf(m),1);sfx.play('solarMine',{at:m.p,rate:.55});combat.area(m.p,P('sunburst','radius',4),P('sunburst','damage',140),combat.casts.get('spray')||{kind:'spray',ancestry:[],factor:1},'solar mine',solar,null,false);state.stats.mineBursts++;}}
  },
  diagnostics(){return{hero:'lux',ultimateCooldown:+state.cooldown.toFixed(1),reserve:+state.reserve.toFixed(1),heat:+state.heat.toFixed(1),hot:+state.hot.toFixed(1),overload:+state.overload.toFixed(1),
   station:+stationBonus().toFixed(2),mines:state.mines.length,stats:{...state.stats}};},
  hud(){const out=L.allows('solar-cannon')?[cannon.phase==='charging'?'Solar Cannon '+Math.floor(Math.min(1,cannon.t/SOLAR_CANNON.charge)*100)+'%':state.cannonCooldown>0?'Solar Cannon '+Math.ceil(state.cannonCooldown)+'s':'Solar Cannon ready']:[state.cooldown>0?'Sunfall '+Math.ceil(state.cooldown)+'s':'Sunfall ready'];
   if(L.has('solar-reserve'))out.push('Reserve '+Math.floor(state.reserve));
   if(L.has('thermal-feedback'))out.push(state.hot>0?'RUNNING HOT':'Heat '+Math.floor(state.heat)+' / 20');
   if(L.has('solar-overload')&&state.overload>0)out.push('OVERLOAD');
   if(L.has('radiant-positioning'))out.push('Station +'+Math.round(stationBonus()*100)+'%');
   if(L.has('last-light'))out.push(state.lastLight>0?'Last Light '+Math.ceil(state.lastLight)+'s':'Last Light ready');
   if(state.mines.length)out.push('Mines '+state.mines.length);
   return out.join(' · ');},
  dispose(){run.build.reduction=null;cannon.dispose();cfx.dispose();sunfx.dispose();combat.sunfallRadiance=null;combat.cannon=null;combat.cooldownOf=null;}
 };
 // Read by the action bar for the ultimate's cooldown sweep (Sunfall and Solar Cannon keep their own timers).
 combat.clearCooldowns=()=>{state.cooldown=0;state.cannonCooldown=0;};   // debug: no cooldowns
 combat.holdUltimate=(id,sec)=>{if(id==='sunfall')state.cooldown=Math.max(state.cooldown,sec);else if(id==='solar-cannon')state.cannonCooldown=Math.max(state.cannonCooldown,sec);};
 combat.cooldownOf=id=>id==='sunfall'?state.cooldown:id==='solar-cannon'?state.cannonCooldown:0;
 combat.handlers.push(handler);return handler;
}
