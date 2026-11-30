import {Vector3} from './vendor/three.module.js';
import {VOLT_STORM} from './runner-storm.js?v=509';
// Volt Rush in City Liberation Loadout: the selected ability variants and passive perks, installed on the run's
// LoadoutCombat. Controller hooks (energy costs, orb behaviour, Circuit Breaker mode, punch spend) are set here and
// removed in dispose(), so nothing leaks into another mode or hero.
const vec=p=>new Vector3().copy(p);
const electric='#77e4ff',hot='#ffbb77';
const VOLT_KINDS=['electric','welding','ball-lightning','circuit-breaker','sky-strike','thunder-punch','volt-barrage'];
const kindOf=k=>String(k||'').startsWith('ball-lightning')?'ball-lightning':k;

export function installVolt(combat,hero){
 const L=combat.loadout,run=combat.run,energy=hero.energy,P=(a,k,d)=>L.param(a,k,d),state={
  overload:{unit:null,stacks:0,contact:0,last:-9},heat:new Map(),charged:null,
  momentum:0,overdrive:0,slowFor:0,afterCooldown:0,lastDir:null,turnAt:-9,
  failSafeCooldown:0,halfDrain:0,overclock:0,overclockCooldown:0,recovery:0,
  kineticAt:-9,response:{stacks:0,last:null,lastAt:-9,sameFor:0,shedClock:0},reserve:0,lastCombat:-9,prevAmount:energy.amount,prevSpent:energy.spent,
  stats:{chains:0,bursts:0,breaches:0,discharges:0,relays:0,pins:0,stormBolts:0,claps:0,overdrives:0,afterimages:0,failSafes:0,overclocks:0,kinetic:0,jams:0,reserveSpent:0}};
 const direct=e=>!e.generated,top=()=>hero.motion.boostSpeed||46,speed=()=>hero.motion.speed||0;
 const gainCharge=n=>{const before=energy.amount;energy.amount=Math.min(100,energy.amount+n);return energy.amount-before;};

 // ---------------- costs: Momentum Engine overdrive, Overclock, Fail-Safe half drain, Living Battery reserve.
 const scale=()=>(state.overdrive>0?.65:1)*(state.overclock>0?1.6:1)*(state.halfDrain>0?.5:1);
 combat.costFactor=cost=>{const k=scale();if(!L.has('living-battery')||state.reserve<=0)return k;const covered=Math.min(state.reserve,cost*k*.5);return (cost*k-covered)/cost;};
 combat.afterSpend=(cost,taken)=>{if(!L.has('living-battery'))return;const used=Math.max(0,cost*scale()-taken);state.reserve=Math.max(0,state.reserve-used);state.stats.reserveSpent+=used;};
 combat.earnScale=()=>state.recovery>0?.5:1;

 // ---------------- damage modifiers (direct hits unless noted)
 combat.mods.push((hit,e)=>{
  const kind=kindOf(e.kind),unit=hit.unit;let f=1;
  if(direct(e)){
   if(kind==='electric'&&L.is('lightning-beam','voltage-break'))f*=P('lightning-beam','damage',1);
   if(kind==='welding'&&L.is('welding-beam','thermal-breach'))f*=P('welding-beam','damage',1);
   if(kind==='welding'&&L.is('welding-beam','conductive-weld'))f*=P('welding-beam','damage',1);
   if(kind==='sky-strike'&&L.is('sky-strike','stormfront'))f*=P('sky-strike','main',1);
   if(kind==='sky-strike'&&L.is('sky-strike','judgment-bolt')){const t=combat.tier(unit);f*=t==='elite'||t==='miniboss'||t==='boss'?1+P('sky-strike','elite',0):combat.exposed(unit)?1+P('sky-strike','exposed',0):P('sky-strike','normal',1);}
  }
  if(VOLT_KINDS.includes(kind)||e.generated){
   if(combat.flag(unit,'breached'))f*=1+P('welding-beam','bonus',0);
   if(L.has('rapid-response'))f*=1+.06*state.response.stacks;
   if(state.overclock>0)f*=1.3;
  }
  return f;
 });

 // ---------------- per-hit effects
 combat.events.on('hit',({hit,e})=>{
  const kind=kindOf(e.kind),unit=hit.unit,p=vec(hit.point);if(!unit)return;
  state.lastCombat=combat.now;
  if(L.has('living-battery'))state.reserve=Math.min(30,state.reserve+(e.dealt??e.power)/60);
  if(!direct(e))return;
  // Lightning Beam · Chain Conduction: each tick forks to two more enemies near the target.
  if(kind==='electric'&&L.is('lightning-beam','chain-conduction')){
   const falloff=P('lightning-beam','falloff',[.4,.2]),near=combat.targets(p,P('lightning-beam','radius',10),unit.entity).slice(0,P('lightning-beam','jumps',2));
   near.forEach((t,i)=>{const ctx=combat.branch(e.c,'chain conduction');if(!ctx)return;run.options.arc?.(p,vec(t.point),electric);combat.damage(t,e.power*falloff[i],{...ctx,kind:'electric'});state.stats.chains++;});
  }
  // Lightning Beam · Voltage Break: contact on one target builds Overload; switching targets bursts the old one.
  if(kind==='electric'&&L.is('lightning-beam','voltage-break')){
   const o=state.overload;
   if(o.unit&&o.unit!==unit)release();
   if(o.unit!==unit){o.unit=unit;o.contact=0;o.stacks=0;}
   if(combat.now-o.last<.25)o.contact+=combat.now-o.last;o.last=combat.now;
   o.stacks=Math.min(P('lightning-beam','max',15),Math.floor(o.contact/P('lightning-beam','tick',.1)));
   if(o.stacks>=P('lightning-beam','threshold',10))combat.flag(unit,'overloaded',.6);
  }
  // Welding Beam · Thermal Breach: heat until the target breaks open.
  if(kind==='welding'&&L.is('welding-beam','thermal-breach')&&!combat.flag(unit,'breached')){
   const heat=(state.heat.get(unit)||0)+(e.dealt??e.power);state.heat.set(unit,heat);
   if(heat>=P('welding-beam','heat',900)){state.heat.delete(unit);combat.flag(unit,'breached',P('welding-beam','breach',3));combat.stagger(unit,P('welding-beam','stagger',.5));run.options.ring?.(p,3,hot);state.stats.breaches++;}
  }
  // Welding Beam · Conductive Weld: charge one target; welding another discharges it.
  if(kind==='welding'&&L.is('welding-beam','conductive-weld')){
   const prev=state.charged;
   if(prev&&prev!==unit&&prev.alive&&combat.flag(prev,'charged')){
    const at=vec(prev.shapes[0]?.center||p);combat.clearFlag(prev,'charged');state.charged=null;
    combat.area(at,P('welding-beam','radius',7),P('welding-beam','discharge',240),e.c,'conductive discharge',electric,null,false);run.options.arc?.(p,at,electric);state.stats.discharges++;
   }
   combat.flag(unit,'charged',P('welding-beam','seconds',5));state.charged=unit;
  }
  // Electromagnetic Disruption: jam ordinary robots (not bosses), once per 3 s each.
  if(L.has('em-disruption')&&combat.ordinary(unit)&&!combat.flag(unit,'jammed')){combat.flag(unit,'jammed',3);if(combat.stagger(unit,.45))state.stats.jams++;}
  // Rapid Response: switching targets builds stacks; tunnelling on one sheds them.
  if(L.has('rapid-response')){const r=state.response;if(r.last&&r.last!==unit){r.stacks=Math.min(5,r.stacks+1);r.sameFor=0;}else if(r.last===unit)r.sameFor+=Math.max(0,combat.now-r.lastAt);r.last=unit;r.lastAt=combat.now;}
 });
 combat.events.on('kill',({e})=>{if(L.has('rapid-response')&&state.response.stacks>=3)gainCharge(5);});
 combat.events.on('damageReceived',()=>{if(L.has('momentum-engine'))state.momentum*=.6;});

 function release(){
  const o=state.overload,unit=o.unit;
  if(unit&&o.stacks>=P('lightning-beam','threshold',10)&&unit.alive){
   const at=vec(unit.shapes[0]?.center||unit.entity.root.position),power=o.stacks*P('lightning-beam','perStack',25),ctx=combat.branch(combat.casts.get('electric')||{kind:'electric',ancestry:[],factor:1},'voltage break');
   if(ctx){const target=combat.targets(at,4).find(t=>t.unit===unit);if(target)combat.damage(target,power,{...ctx,kind:'electric'});combat.area(at,P('lightning-beam','radius',6),power*.5,ctx,'voltage splash',electric,unit.entity,false);}
   run.options.ring?.(at,2.5,electric);state.stats.bursts++;
  }
  o.unit=null;o.stacks=0;o.contact=0;
 }

 // ---------------- Sky Strike landing (Stormfront secondary bolts)
 combat.onStrike=point=>{
  if(!L.is('sky-strike','stormfront'))return;
  const ctx=combat.casts.get('sky-strike'),targets=combat.targets(point,P('sky-strike','radius',18)).sort((a,b)=>b.unit.health-a.unit.health).slice(0,P('sky-strike','bolts',3));
  targets.forEach((t,i)=>combat.delay(.18*(i+1),()=>{const q=vec(t.point);run.options.arc?.(q.clone().add(new Vector3(0,30,0)),q,electric);combat.area(q,P('sky-strike','boltRadius',5),VOLT_STORM.strikeDamage*P('sky-strike','share',.4),ctx,'stormfront',electric,null,false);state.stats.stormBolts++;}));
 };
 // ---------------- Thunder Punch variants
 combat.punchOptions=()=>{
  if(!L.is('thunder-punch','capacitor-fist'))return undefined;
  const fast=speed()>=top()*P('thunder-punch','speed',.7);return{max:P('thunder-punch','spend',50),as:spent=>fast?spent*2:spent};
 };
 combat.onPunch=(power,from)=>{
  if(!L.is('thunder-punch','thunderclap'))return;
  const radius=P('thunder-punch','min',4)+(P('thunder-punch','max',9)-P('thunder-punch','min',4))*(power.p||0),at=vec(hero.root.position);
  const ctx=combat.casts.get('thunder-punch');for(const t of combat.targets(at,radius))combat.stagger(t.unit,P('thunder-punch','stagger',.5));
  combat.area(at,radius,power.damage*P('thunder-punch','share',.4),ctx,'thunderclap',electric,null,false);state.stats.claps++;
 };
 // ---------------- Ball Lightning: follow point (Mobile Storm) and trap placement (Static Trap)
 const storm=hero.storm;
 storm.followPoint=()=>{const r=hero.root.position,yaw=hero.yaw??0,back=new Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),side=new Vector3(Math.cos(yaw),0,-Math.sin(yaw)),f=P('ball-lightning','follow',6);
  return vec(r).addScaledVector(back,f*.7).addScaledVector(side,f*.55).add(new Vector3(0,3.4,0));};
 storm.trapPoint=(from,dir,reach)=>{const aim=hero.getStormTarget?.(hero.camera.position,hero.camera.getWorldDirection(new Vector3()));
  const origin=vec(hero.root.position),point=aim?vec(aim):origin.clone().addScaledVector(dir,reach||40);const offset=point.clone().sub(origin);offset.y=0;if(offset.length()>(reach||40))point.copy(origin.addScaledVector(offset.normalize(),reach||40));return point;};
 // ---------------- Circuit Breaker variants
 const circuit=hero.circuit;
 if(L.is('circuit-breaker','grounding-spike'))circuit.loadoutMode={kind:'grounding',damage:P('circuit-breaker','damage',85),pin(unit){if(combat.flag(unit,'pinImmune'))return;combat.flag(unit,'pinImmune',P('circuit-breaker','immune',3));if(combat.stagger(unit,P('circuit-breaker','stun',.6)))state.stats.pins++;}};
 else if(L.is('circuit-breaker','relay-marks'))circuit.loadoutMode={kind:'relay',onDetonate(hit){
  const from=vec(hit.point),next=combat.targets(from,P('circuit-breaker','radius',14),hit.unit.entity).find(t=>t.unit.kind==='robot'&&!circuit.marked(t.unit));if(!next)return;
  const side=vec(hero.root.position).sub(next.unit.entity.root.position).setY(0);if(side.lengthSq()<1e-6)return;if(circuit.mark(next.unit,side.normalize())){state.stats.relays++;run.options.arc?.(from,vec(next.point),electric);}}};
 else circuit.loadoutMode=null;

 // ---------------- per-frame: Voltage Break release, passives
 const handler={
  step(dt){
   const now=combat.now,amount=energy.amount,spending=energy.spent>state.prevSpent+1e-9;
   // Voltage Break releases when contact stops (beam let go) and fizzles if it never reached the threshold.
   const o=state.overload;if(o.unit&&now-o.last>.12){if(o.stacks>=P('lightning-beam','threshold',10))release();else if(now-o.last>P('lightning-beam','grace',.4)){o.unit=null;o.stacks=0;o.contact=0;}}
   for(const k of ['overdrive','halfDrain','overclock','recovery','afterCooldown','failSafeCooldown','overclockCooldown'])state[k]=Math.max(0,state[k]-dt);
   const fast=speed()>=top()*.6;
   // Momentum Engine
   if(L.has('momentum-engine')&&state.overdrive<=0){
    if(fast){state.momentum=Math.min(1,state.momentum+dt/4);state.slowFor=0;}else{state.slowFor+=dt;if(state.slowFor>1)state.momentum=Math.max(0,state.momentum-dt*.3);}
    if(state.momentum>=1){state.overdrive=4;state.momentum=0;state.stats.overdrives++;run.options.ring?.(hero.root.position,3,electric);}
   }
   // Afterimage and Kinetic Recovery: sharp turns at speed
   const v=hero.motion.velocity,dir=Math.hypot(v.x,v.z)>1?new Vector3(v.x,0,v.z).normalize():null;let sharp=false;
   if(dir&&fast&&state.lastDir&&dir.dot(state.lastDir)<.5)sharp=true;if(dir)state.lastDir=dir;
   if(sharp&&L.has('afterimage'))afterimage();
   if(sharp&&L.has('kinetic-recovery'))kinetic();
   // Overclock: an attack started above 85 charge
   if(L.has('overclock')&&spending&&state.prevAmount>85&&state.overclock<=0&&state.overclockCooldown<=0){state.overclock=5;state.overclockCooldown=14;state.stats.overclocks++;combat.delay(5,()=>{state.recovery=4;});run.options.ring?.(hero.root.position,2.5,hot);}
   // Fail-Safe: an attack leaves the tank under 10
   if(L.has('fail-safe')&&spending&&amount<10&&state.prevAmount>=10&&state.failSafeCooldown<=0){gainCharge(30);state.halfDrain=3;state.failSafeCooldown=25;state.stats.failSafes++;run.options.ring?.(hero.root.position,2.2,'#d6f6ff');}
   // Living Battery leaks out of combat
   if(L.has('living-battery')&&now-state.lastCombat>4)state.reserve=Math.max(0,state.reserve-4*dt);
   // Rapid Response decay
   if(L.has('rapid-response')){const r=state.response;const idle=now-r.lastAt>3,tunnel=r.sameFor>2.5;if((idle||tunnel)&&r.stacks>0){r.shedClock+=dt;if(r.shedClock>=1){r.shedClock=0;r.stacks--;}}else r.shedClock=0;}
   state.prevAmount=energy.amount;state.prevSpent=energy.spent;
  },
  diagnostics(){return{hero:'volt',momentum:+state.momentum.toFixed(2),overdrive:+state.overdrive.toFixed(2),reserve:+state.reserve.toFixed(1),response:state.response.stacks,overclock:+state.overclock.toFixed(2),
   overload:state.overload.stacks,stats:{...state.stats},costFactor:+combat.costFactor(10).toFixed(3)};},
  hud(){const out=[];
   if(L.allows('sky-strike'))out.push(storm.strikeCooldown>0?'Sky Strike '+Math.ceil(storm.strikeCooldown)+'s':'Sky Strike ready');
   if(L.allows('thunder-punch'))out.push(energy.amount>=25?'Punch ready':'Punch needs 25');
   if(L.has('momentum-engine'))out.push(state.overdrive>0?'OVERDRIVE':'Momentum '+Math.round(state.momentum*100)+'%');
   if(L.has('living-battery'))out.push('Reserve '+Math.floor(state.reserve));
   if(L.has('rapid-response'))out.push('Response ×'+state.response.stacks);
   if(L.has('overclock')&&state.overclock>0)out.push('OVERCLOCK');
   if(L.has('fail-safe'))out.push(state.failSafeCooldown>0?'Fail-Safe '+Math.ceil(state.failSafeCooldown)+'s':'Fail-Safe armed');
   return out.join(' · ');},
  dispose(){storm.followPoint=storm.trapPoint=null;circuit.loadoutMode=null;}
 };
 combat.events.on('jump',()=>{if(L.has('afterimage')&&speed()>=top()*.6)afterimage();if(L.has('kinetic-recovery'))kinetic();});
 combat.events.on('land',()=>{if(L.has('kinetic-recovery')&&(hero.motion.airTime??0)>.5)kinetic();});
 function afterimage(){if(state.afterCooldown>0)return;state.afterCooldown=5;combat.decoy(hero.root.position,2,{radius:30,source:'afterimage'});state.stats.afterimages++;}
 function kinetic(){if(combat.now-state.kineticAt<.6)return;state.kineticAt=combat.now;if(gainCharge(4)>0)state.stats.kinetic++;}
 combat.handlers.push(handler);return handler;
}
