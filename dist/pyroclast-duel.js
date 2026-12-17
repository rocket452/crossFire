// Pyroclast's duel kit, first slice: Heat, burnout and Flare Dash. Pure rules and tuning, no scene and no DOM, so it can be tested
// without the game. Pyroclast (pyroclast.js) owns the movement, the fire trail and the effects; this decides WHEN and HOW MUCH.
//
// The idea: he fights like another hero, not like a timer.
//  - Attack fuel (hidden) pays for his attacks and his dash and slowly refills. He only starts an attack he can pay for, otherwise he rests.
//  - Heat (the HUD bar, 0..100) is built only by damage he takes; his own attacks never add to it. It bleeds off once he has gone a few seconds
//    without being hit, so only steady pressure fills it. At 100 he burns out for a few seconds: he cannot attack, drifts down, and takes extra
//    damage. That is the punish window.
//  - Flare Dash: when pressured (heavy recent damage, or the hero sitting on top of him) he reacts a beat late, then dashes away
//    and leaves a short-lived fire trail. A dash on a nearly empty tank can burn him out, so over-pressuring him backfires on him.
// Only Mission 3 turns this on (pass `duel` in the Pyroclast config); Combat Testing and City Liberation keep the original cycle.
export const DUEL=Object.freeze({
 heat:Object.freeze({
  max:100,start:100,regen:4,regenPauseSeconds:1.0, // Heat per second (briefly paused after taking damage or during burnout)
  heatPerDamage:.055,maxDrainPerHit:15,  // a hit for 100 damage BUILDS 5.5 Heat; one hit never adds more than 15. Full Heat is a burnout.
  coolDelay:3,coolRate:8,restartHeat:30, // Built Heat bleeds off at coolRate per second once he has gone coolDelay seconds without taking damage; his own attacks never add to it. Where it restarts after a burnout
  restart:40,burnoutSeconds:3.5,burnoutDamage:1.5, // Heat after a burnout; how long it lasts; damage taken meanwhile (x1.5)
  restSeconds:.6,                      // when he cannot afford any attack he waits this long and tries again
  costs:Object.freeze({fireballs:20,tornadoes:25,meteors:40,dash:15})
 }),
 dash:Object.freeze({
  distance:20,seconds:.28,cooldown:5,reaction:.33,   // metres; how long it takes; seconds between dashes; his reaction time (the tell)
  pressureFraction:.03,pressureWindow:2,            // dash when he lost this share of his max health, with the memory fading over this many seconds
  closeRange:9,closeSeconds:1,                      // ... or the hero stayed this close for this long
  trailSpacing:2.5,trailSeconds:3,trailRadius:2.2,trailPower:.5,trailBuildingPower:1.2,trailInterval:.5,trailKnock:3,trailLift:4
 })
});

export class PyroclastDuel{
 constructor(tuning=DUEL){this.t=tuning;this.reset();}
 reset(){
  this.heat=this.t.heat.start;this.built=0;this.sinceHit=0;this.burnout=0;this.regenPause=0;this.enraged=false;this.dash=null;this.dashCooldown=0;this.pending=0;this.pressure=0;this.closeTime=0;this.burnAfterDash=false;
  this.patches=[];this.patchSequence=0;this.stats={dashes:0,burnouts:0,rests:0,drained:0};
 }
 get burnedOut(){return this.burnout>0;}
 // Heat shown on the HUD is the Heat the hero has built up with hits (0 to max); his attack fuel (this.heat) is separate and only paces his attacks.
 get fraction(){return this.built/this.t.heat.max;}
 // Damage taken while burned out.
 damageScale(){return this.burnedOut?this.t.heat.burnoutDamage:1;}
 // ---- attacks ----
 cost(name){return this.t.heat.costs[name]??0;}
 canAfford(name){return this.heat>=this.cost(name)-1e-9;}
 // The next attack in his cycle that he can pay for, or null if he cannot afford any (he rests). `advance` is how far the cycle moves.
 pickAttack(cycle,index){
  // His meteors are the signature attack of the cycle: when they are next in line but too dear, he waits for the Heat instead of
  // skipping them for cheaper moves (which, with fuel always running low late in the fight, meant they never came round again).
  if(cycle[index%cycle.length]==='meteors'&&!this.canAfford('meteors')){this.stats.rests++;return null;}
  for(let i=0;i<cycle.length;i++){const name=cycle[(index+i)%cycle.length];if(this.canAfford(name))return{name,advance:i+1};}
  this.stats.rests++;return null;
 }
 // Attacks are only started when affordable, so paying for one never burns him out by itself.
 spend(name){this.heat=Math.max(0,this.heat-this.cost(name));}
 // ---- being hit ----
 // Returns true when this hit drained the last of his Heat (he burns out).
 hurt(amount,maxHealth){
  if(!(amount>0))return false;
  this.pressure+=amount/maxHealth;
  this.sinceHit=0;
  if(this.burnedOut)return false;
  this.regenPause=Math.max(this.regenPause,this.t.heat.regenPauseSeconds||0);
  const h=this.t.heat,gain=Math.min(h.maxDrainPerHit,amount*h.heatPerDamage);this.built=Math.min(h.max,this.built+gain);this.stats.drained+=gain;
  if(this.built>=h.max-1e-9){this.startBurnout();return true;}
  return false;
 }
 startBurnout(){this.heat=0;this.built=this.t.heat.max;this.burnout=this.t.heat.burnoutSeconds;this.dash=null;this.pending=0;this.burnAfterDash=false;this.stats.burnouts++;}
 endBurnout(){this.burnout=0;this.heat=this.t.heat.restart;this.built=this.t.heat.restartHeat;}
 // ---- time ----
 // `distance` is how far the hero is. Returns {burnoutEnded}.
 step(dt,{distance=Infinity}={}){
  const out={burnoutEnded:false};
  this.dashCooldown=Math.max(0,this.dashCooldown-dt);this.regenPause=Math.max(0,this.regenPause-dt);this.pressure*=Math.exp(-dt/this.t.dash.pressureWindow);
  this.closeTime=distance<this.t.dash.closeRange?this.closeTime+dt:0;
  this.sinceHit+=dt;
  if(this.burnedOut){this.burnout-=dt;{const h=this.t.heat;this.built=h.restartHeat+(h.max-h.restartHeat)*Math.max(0,this.burnout)/h.burnoutSeconds;}if(this.burnout<=0){this.endBurnout();out.burnoutEnded=true;}}
  else{
   // Attack fuel always comes back (a hero hitting him constantly must not starve his tornadoes and meteors); only the built-up Heat waits after a hit before cooling.
   if(this.sinceHit>this.t.heat.coolDelay)this.built=Math.max(0,this.built-this.t.heat.coolRate*dt);
   this.heat=Math.min(this.t.heat.max,this.heat+this.t.heat.regen*(this.enraged?1.2:1)*dt);
  }
  return out;
 }
 // ---- Flare Dash ----
 // Is he under enough pressure to want a dash right now (and able to pay for one)?
 wantsDash(){
  const d=this.t.dash;
  return !this.dash&&!this.burnedOut&&this.pending<=0&&this.dashCooldown<=0&&this.heat>0&&(this.pressure>=d.pressureFraction||this.closeTime>=d.closeSeconds);
 }
 // Pays for the dash (a dash on a nearly empty tank leaves him at 0: he burns out when it ends).
 beginDash(from,dir){
  const d=this.t.dash,cost=Math.min(this.heat,this.cost('dash'));this.heat-=cost;if(this.heat<=1e-9){this.heat=0;this.burnAfterDash=true;}
  this.dash={t:0,duration:d.seconds,distance:d.distance,from:{x:from.x,y:from.y,z:from.z},dir:{x:dir.x,y:0,z:dir.z},velocity:{x:0,y:0,z:0},laid:-d.trailSpacing,travelled:0};
  this.dashCooldown=d.cooldown*(this.enraged?.75:1);this.pressure*=.35;this.closeTime=0;this.stats.dashes++;return this.dash;
 }
 // The dash was cut short (a Thunder Punch knocked him out of it, or the mission took over). Empty-tank dashes still burn him out.
 cancelDash(){if(!this.dash)return;this.dash=null;if(this.burnAfterDash){this.burnAfterDash=false;this.startBurnout();}}
 // Advances the dash: a smooth burst (fast in the middle). Returns {done,speed}.
 stepDash(dt){
  const a=this.dash;if(!a)return{done:true,speed:0};
  a.t+=dt;const u=Math.min(1,a.t/a.duration),speed=a.distance/a.duration*6*u*(1-u);
  a.velocity.x=a.dir.x*speed;a.velocity.z=a.dir.z*speed;a.travelled+=speed*dt;
  if(a.t>=a.duration){this.dash=null;if(this.burnAfterDash){this.burnAfterDash=false;this.startBurnout();return{done:true,speed,burnout:true};}return{done:true,speed};}
  return{done:false,speed};
 }
 // ---- fire trail ----
 // Patches to lay for the distance covered so far (one every trailSpacing metres along the path).
 patchesDue(){
  const a=this.dash,d=this.t.dash;if(!a)return[];const out=[];
  while(a.laid+d.trailSpacing<=Math.min(a.travelled,a.distance)+1e-9){a.laid+=d.trailSpacing;if(a.laid<0)continue;out.push({x:a.from.x+a.dir.x*a.laid,z:a.from.z+a.dir.z*a.laid});}
  return out;
 }
 addPatch(x,y,z){const p={id:++this.patchSequence,x,y,z,age:0,life:this.t.dash.trailSeconds};this.patches.push(p);return p;}
 stepPatches(dt){const expired=[];for(const p of this.patches)p.age+=dt;this.patches=this.patches.filter(p=>p.age<p.life||!expired.push(p));return expired;}
}
