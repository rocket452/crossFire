import {Vector3} from './vendor/three.module.js';
// Kage in City Liberation Loadout: the selected ability variants and passive perks on the run's LoadoutCombat.
const vec=p=>new Vector3().copy(p);
const violet='#ad88ff';
const KAGE_KINDS=['kunai','laser-shuriken','laser-grind','ninja-dash','ninja-slash','arrival-strike'];
const ARRIVAL={damage:180,backstab:2.5,radius:3.2};

export function installKage(combat,hero){
 const L=combat.loadout,run=combat.run,P=(a,k,d)=>L.param(a,k,d),motion=hero.motion,state={
  mark:null,execution:new WeakSet(),deathMark:null,
  rhythm:{stacks:0,last:null,lastHit:-9,flow:0,pending:[]},momentum:{stacks:0,last:-9,still:0},cleanAt:-9,
  evasiveAt:-9,smokeCooldown:0,vertical:{charges:0,until:0,history:[]},chain:{count:0,last:null,at:-9},airRestored:false,counters:{double:motion.doubleJumps,wall:motion.wallJumps},
  stats:{marks:0,ambush:0,executions:0,decoys:0,airRestores:0,flows:0,focusHits:0,cleans:0,evades:0,verticalHits:0,chainLinks:0,momentumStacks:0,arrivals:0}};
 const direct=e=>!e.generated,weak=hit=>!!hit.part&&!/^(chest|body|torso|hull)$/.test(hit.part)&&combat.partHP(hit)>=0;
 const isolated=unit=>{const c=unit.shapes[0]?.center;return !!c&&combat.targets(vec(c),10,unit.entity).length===0;};
 const below=(unit,f)=>unit.maxHealth>0&&unit.health/unit.maxHealth<f;

 // ---------------- damage modifiers
 combat.mods.push((hit,e)=>{
  const unit=hit.unit,kind=e.kind;let f=1;if(!KAGE_KINDS.includes(kind)&&!e.generated)return 1;
  if(direct(e)){
   // Marked Kunai: another attack cashes in the mark.
   if(kind!=='kunai'&&state.mark?.unit===unit&&state.mark.until>combat.now){f*=1+P('kunai','bonus',.6);state.mark=null;run.options.ring?.(vec(hit.point),1.6,violet);}
   if(kind==='ninja-slash'&&L.allows('slash')){f*=P('slash','damage',1);if(L.is('slash','precision-cut')&&weak(hit))f*=P('slash','weak',2);}
   if(kind==='ninja-dash'&&L.is('shadow-strike','execution')){
    const t=combat.tier(unit),executes=below(unit,P('shadow-strike','threshold',.4))||combat.flag(unit,'staggered');
    if(executes){f*=t==='elite'||t==='miniboss'||t==='boss'?1+P('shadow-strike','elite',.3):1+P('shadow-strike','bonus',1);state.execution.add(unit);}else{f*=P('shadow-strike','normal',.75);state.execution.delete(unit);}
   }
   if(state.deathMark?.unit===unit&&state.deathMark.until>combat.now&&kind!=='arrival-strike'){f*=1+P('shadow-arrival','follow',.5);state.deathMark=null;}
  }
  if(L.has('hunters-focus')&&isolated(unit)){const t=combat.tier(unit);f*=t==='elite'||t==='miniboss'||t==='boss'?1.12:1.25;state.stats.focusHits++;}
  if(L.has('ninja-momentum'))f*=1+.06*state.momentum.stacks;
  if(L.has('vertical-advantage')&&direct(e)&&state.vertical.charges>0&&state.vertical.until>combat.now){f*=1.15;state.vertical.charges--;combat.stagger(unit,.4);state.stats.verticalHits++;}
  return f;
 });
 // Execution only resets the dash on a real execution.
 combat.dashReset=hit=>!L.is('shadow-strike','execution')||state.execution.has(hit.unit);

 // ---------------- per-hit effects
 combat.events.on('hit',({hit,e})=>{
  const unit=hit.unit,kind=e.kind;if(!unit||!direct(e)||!KAGE_KINDS.includes(kind))return;
  // Shadow Arrival: in this mode every Kage hit (kunai mark themselves) places a mark.
  if(L.allows('shadow-arrival')&&kind!=='kunai'&&kind!=='arrival-strike'&&unit.kind==='robot'&&hero.kunaiMarks){hero.kunaiMarks.place(unit);state.stats.marks++;}
  // Marked Kunai: long-range or weak-point kunai hits mark the enemy.
  if(kind==='kunai'&&L.is('kunai','marked-kunai')){const from=vec(hero.root.position).distanceTo(hit.point);if(from>=P('kunai','range',25)||weak(hit)){state.mark={unit,until:combat.now+P('kunai','seconds',4)};run.options.ring?.(vec(hit.point),1.2,violet);}}
  if(kind==='ninja-slash'&&L.is('slash','precision-cut')&&weak(hit))combat.stagger(unit,P('slash','stagger',.4));
  // Aerial Master
  if(L.has('aerial-master')&&motion.mode==='air'&&hero.root.position.y>=(unit.shapes[0]?.center.y??0)+4&&!state.airRestored){state.airRestored=true;motion.jumps=Math.max(1,motion.jumps-1);motion.slowFall=Math.max(motion.slowFall||0,.6);state.stats.airRestores++;}
  // Shadow Rhythm
  if(L.has('shadow-rhythm')){const r=state.rhythm;if(r.last&&r.last!==kind&&combat.now-r.lastHit<=2.5){r.stacks=Math.min(4,r.stacks+1);if(r.stacks>=4&&r.flow<=0){r.flow=5;r.stacks=0;state.stats.flows++;run.options.ring?.(hero.root.position,2.6,violet);}}r.last=kind;r.lastHit=combat.now;r.pending=[];}
  // Clean Execution: weak points
  if(L.has('clean-execution')&&weak(hit))clean();
 });
 combat.events.on('kill',({hit,e})=>{
  const unit=hit.unit;if(!KAGE_KINDS.includes(e.kind))return;
  if(L.has('clean-execution')&&e.hp>=unit.maxHealth-1e-6)clean();
  if(L.has('chain-assassin')){const c=state.chain;if(c.last&&c.last!==unit&&combat.now-c.at<=3&&c.count<4){c.count++;combat.reduce([.8,.6,.4,.2][c.count-1],false);state.stats.chainLinks++;}else if(combat.now-c.at>3)c.count=0;c.last=unit;c.at=combat.now;}
 });
 combat.events.on('cast',c=>{if(L.has('shadow-rhythm')&&KAGE_KINDS.includes(c.kind))state.rhythm.pending.push(combat.now);});
 function clean(){if(combat.now-state.cleanAt<1.5)return;state.cleanAt=combat.now;combat.reduce(1,false);state.stats.cleans++;}

 // ---------------- Shadow Arrival: the strike lands as Kage arrives
 combat.arrivalStrike=(unit,point,from)=>{
  hero.shuriken.crosscutTarget=null;state.stats.arrivals++;
  const strike=(u,power)=>{const shape=u.shapes[0];if(shape)hero.hit({kind:'unit',unit:u,part:shape.part,point:vec(shape.center)},power,'arrival-strike');};
  const full=ARRIVAL.damage*ARRIVAL.backstab;
  if(L.is('shadow-arrival','shadow-ambush')){
   const radius=P('shadow-arrival','radius',8),group=[unit,...combat.targets(point,radius,unit.entity).map(t=>t.unit)];
   for(const u of group){strike(u,full*P('shadow-arrival','damage',.7));combat.stagger(u,P('shadow-arrival','stagger',.8));}
   for(const t of combat.targets(point,30,unit.entity).slice(0,P('shadow-arrival','spread',2)))hero.kunaiMarks?.place(t.unit);
   run.options.ring?.(point,radius,violet);state.stats.ambush++;return;
  }
  if(L.is('shadow-arrival','death-mark')){
   const t=combat.tier(unit),valuable=t==='elite'||t==='miniboss'||t==='boss'||below(unit,P('shadow-arrival','threshold',.5));
   strike(unit,full*(valuable?1+P('shadow-arrival','bonus',.6):P('shadow-arrival','normal',.8)));
   state.deathMark={unit,until:combat.now+P('shadow-arrival','window',1)};return;
  }
  strike(unit,full);for(const t of combat.targets(point,ARRIVAL.radius,unit.entity))strike(t.unit,ARRIVAL.damage);
 };
 // Phantom Step: a shadow at the starting point draws street robots.
 combat.onDash=p=>{
  state.evasiveAt=combat.now;momentumStep();
  if(L.is('shadow-strike','phantom-step')){combat.decoy(p,P('shadow-strike','seconds',2.5),{radius:P('shadow-strike','radius',30),source:'phantom-step'});state.stats.decoys++;}
 };
 combat.events.on('jump',()=>momentumStep());
 // Smoke and Mirrors: a hit right after an evasive move is evaded.
 run.build.evade=()=>{
  if(!L.has('smoke-mirrors')||state.smokeCooldown>0||combat.now-state.evasiveAt>.35)return false;
  state.smokeCooldown=10;state.stats.evades++;combat.decoy(hero.root.position,1.5,{radius:12,source:'smoke'});run.options.ring?.(hero.root.position,3,'#c9c4e8');return true;
 };
 function momentumStep(){if(!L.has('ninja-momentum'))return;const m=state.momentum;m.stacks=combat.now-m.last<=1.2?Math.min(5,m.stacks+1):1;m.last=combat.now;state.stats.momentumStacks=Math.max(state.stats.momentumStacks,m.stacks);}

 const handler={
  step(dt){
   const now=combat.now;state.smokeCooldown=Math.max(0,state.smokeCooldown-dt);
   // Double jumps and wall jumps count as evasive moves and movement-chain links.
   if(motion.doubleJumps!==state.counters.double||motion.wallJumps!==state.counters.wall){state.counters.double=motion.doubleJumps;state.counters.wall=motion.wallJumps;state.evasiveAt=now;momentumStep();}
   if(motion.mode==='ground')state.airRestored=false;
   const r=state.rhythm;
   if(L.has('shadow-rhythm')){
    if(r.flow>0){r.flow=Math.max(0,r.flow-dt);combat.reduce(dt*.6,false);}
    if(r.stacks&&now-r.lastHit>2.5)r.stacks=0;
    // A cast that hit nothing within 1.2 s breaks the rhythm.
    if(r.pending.length&&now-r.pending[0]>1.2){if(r.pending[0]>r.lastHit)r.stacks=0;r.pending=[];}
   }
   if(L.has('ninja-momentum')){const m=state.momentum,still=motion.mode==='ground'&&(motion.body?.speed??Math.hypot(motion.velocity.x,motion.velocity.z))<1;m.still=still?m.still+dt:0;if(m.still>=1)m.stacks=0;if(m.stacks)combat.reduce(dt*.06*m.stacks,false);}
   if(L.has('vertical-advantage')){const v=state.vertical,y=hero.root.position.y;v.history.push([now,y]);while(v.history.length&&now-v.history[0][0]>3)v.history.shift();
    const lo=Math.min(...v.history.map(h=>h[1])),hi=Math.max(...v.history.map(h=>h[1]));if(hi-lo>=6&&(v.charges===0||v.until<now)){v.charges=3;v.until=now+4;v.history=[[now,y]];}}
   if(state.chain.count&&now-state.chain.at>3)state.chain.count=0;
  },
  diagnostics(){return{hero:'ninja',rhythm:state.rhythm.stacks,flow:+state.rhythm.flow.toFixed(2),momentum:state.momentum.stacks,chain:state.chain.count,vertical:state.vertical.charges,mark:!!state.mark,stats:{...state.stats}};},
  hud(){const out=[],marked=hero.kunaiMarks?.marked?.();
   if(L.allows('shadow-arrival'))out.push(marked&&hero.kunaiMarks.count(marked)>=3?'ARRIVAL READY · Q':'Marks '+(marked?hero.kunaiMarks.count(marked):0)+' / 3');
   if(L.has('shadow-rhythm'))out.push(state.rhythm.flow>0?'FLOW':'Rhythm '+state.rhythm.stacks+' / 4');
   if(L.has('ninja-momentum'))out.push('Momentum ×'+state.momentum.stacks);
   if(L.has('chain-assassin')&&state.chain.count)out.push('Chain '+state.chain.count);
   if(L.has('vertical-advantage')&&state.vertical.charges&&state.vertical.until>combat.now)out.push('Vantage ×'+state.vertical.charges);
   if(L.has('smoke-mirrors'))out.push(state.smokeCooldown>0?'Smoke '+Math.ceil(state.smokeCooldown)+'s':'Smoke ready');
   return out.join(' · ');},
  dispose(){run.build.evade=null;}
 };
 combat.handlers.push(handler);return handler;
}
