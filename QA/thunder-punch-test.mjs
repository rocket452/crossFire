import assert from 'node:assert/strict';
import {Group,Scene,Vector3} from '../dist/vendor/three.module.js';
import {ThunderPunch,THUNDER_PUNCH as c,thunderPower} from '../dist/thunder-punch.js';
import {CircuitBreaker} from '../dist/circuit-breaker.js';
import {RunnerEnergy} from '../dist/runner-energy.js';

for(const fps of [30,60,120]){
 const scene=new Scene(),punch=new ThunderPunch(scene),energy=new RunnerEnergy();
 let swings=0;
 const strike=()=>{swings++;punch.release(new Vector3(),new Vector3(0,0,c.range),new Vector3(0,0,1));};
 energy.amount=24;assert(!punch.start(energy));assert(!punch.active);
 // It needs `cost` charge and then discharges everything.
 energy.amount=51;assert(punch.start(energy));assert.equal(energy.amount,0,'all charge discharged');assert.equal(punch.power.spent,51);assert(!punch.start(energy));
 assert(Math.abs(punch.power.damage-c.perCharge*51*(1+c.fullBonus*(51-c.cost)/(c.fullCharge-c.cost)))<1e-6,'damage from the discharge');
 while(punch.striking)punch.step(1/fps,strike);
 assert.equal(swings,1);assert(punch.wave.visible);assert(punch.active);
 for(let i=0;i<Math.round(c.recovery*fps);i++){
  assert(punch.active);punch.step(1/fps,strike);
 }
 assert(!punch.active);assert.equal(swings,1);
 energy.amount=c.cost;assert(punch.start(energy));punch.cancel();punch.step(.5,strike);assert.equal(swings,1);
}

const scene=new Scene(),root=new Group();let detonations=0;
const circuit=new CircuitBreaker(scene,{hit:()=>true,detonate:()=>detonations++});
const hit={unit:{kind:'robot',entity:{root},alive:true,shapes:[{center:new Vector3(),half:new Vector3(1,1,1)}]},point:new Vector3()};
circuit.register(hit,new Vector3(1,0,0));
assert(!circuit.primed(hit.unit,new Vector3(1,0,1)));
assert(circuit.primed(hit.unit,new Vector3(0,0,1)));
circuit.consume(hit);circuit.consume(hit);
assert.equal(detonations,1);assert.equal(circuit.marks.size,0);
// Overcharge scaling: 300 at the 25-charge minimum, 1,500 at a full 100; reach, width and stun grow with it.
{const min=thunderPower(c.cost),mid=thunderPower(60),full=thunderPower(c.fullCharge);
 assert.equal(min.damage,c.damage);assert.equal(min.p,0);assert.equal(full.p,1);assert.equal(full.damage,1500);
 assert(min.damage<mid.damage&&mid.damage<full.damage&&full.damage>4*min.damage,'damage grows faster than charge');
 assert(min.range===c.range&&full.range===c.maxRange&&mid.range>min.range&&full.radius===c.maxRadius&&full.stagger===c.maxStagger,'reach, width and stun grow');
 assert.equal(thunderPower(140).p,1,'overfull charge caps the scaling share');}
console.log('PASS punch charge, full discharge, overcharge scaling, impact, full recovery, cancellation and Circuit mark consumption at 30/60/120 Hz.');

// Impact spectacle: charge arcs, flash, shock dome and rings, spears, crawling arcs, spark cone and ground scorch.
{
 const {ThunderPunchFX}=await import('../dist/thunder-punch-fx.js');
 const fx=new ThunderPunchFX(new Scene());
 const activeArcs=()=>[...fx.kit.arcs,...fx.kit.bigArcs].filter(a=>a.mesh?.visible??a.group?.visible??a.visible).length;
 const liveSparks=()=>{let n=0;for(let i=0;i<fx.kit.sparkCount;i++)if(fx.kit.sparkLife.getX(i)>0)n++;return n;};
 fx.charge(new Vector3(0,1.4,0));fx.update(1/60,{fist:new Vector3(0,1.4,0)});
 const chargeGlows=fx.kit.glows.filter(g=>g.mesh.visible).length;assert(chargeGlows>=1,'fist glows while charging');
 const unit={shapes:[{center:new Vector3(0,1.5,3),half:new Vector3(1,1.2,1)}]};
 fx.impact({x:0,y:1.5,z:3},{x:0,y:0,z:1},{connected:true,unit,groundY:0});
 assert(fx.dome.visible&&fx.scorch.visible,'shock dome and ground scorch');
 assert(fx.kit.glows.filter(g=>g.mesh.visible).length>=chargeGlows+3,'layered impact flash');
 const sparks=liveSparks();assert(sparks>=150,'directional spark cone: '+sparks);
 let ringsSeen=0,crawlArcs=0;
 for(let i=0;i<30;i++){fx.update(1/60,{});ringsSeen=Math.max(ringsSeen,fx.rings.filter(r=>r.mesh.visible).length);if(fx.crawl)crawlArcs++;}
 assert.equal(ringsSeen,3,'three shock rings');assert(crawlArcs>10,'arcs crawl over the struck enemy');
 assert(fx.dome.visible===false,'dome is brief');
 for(let i=0;i<120;i++)fx.update(1/60,{});assert(!fx.scorch.visible&&fx.age===Infinity,'everything settles');
 const missFx=new ThunderPunchFX(new Scene());missFx.impact(new Vector3(),new Vector3(0,0,1),{connected:false});
 const big=new ThunderPunchFX(new Scene());big.impact(new Vector3(),new Vector3(0,0,1),{connected:true,detonated:true});
 assert(missFx.power<1&&big.power>1,'whiff is smaller, Circuit detonation is bigger');assert(!missFx.scorch.visible,'no scorch without ground');
 fx.reset();assert(!fx.dome.visible&&!fx.scorch.visible&&fx.age===Infinity);
 // A full discharge is far bigger: more spears and sparks, lightning from the sky, a ground shockwave and a crackling field.
 const small=new ThunderPunchFX(new Scene()),full=new ThunderPunchFX(new Scene());
 small.impact(new Vector3(0,1.5,3),new Vector3(0,0,1),{connected:true,unit,groundY:0,charge:0});
 full.impact(new Vector3(0,1.5,3),new Vector3(0,0,1),{connected:true,unit,groundY:0,charge:1});
 const bigArcs=f=>f.kit.bigArcs.filter(a=>a.core.visible).length,sparkCount=f=>{let n=0;for(let i=0;i<f.kit.sparkCount;i++)if(f.kit.sparkLife.getX(i)>0)n++;return n;};
 const sky=f=>f.kit.bigArcs.filter(a=>a.core.visible&&a.from.y>20).length;
 assert(full.power>2*small.power,'flash, dome and rings scale up: '+full.power.toFixed(2));
 assert(bigArcs(full)>=bigArcs(small)+12,'more lightning spears: '+bigArcs(small)+' -> '+bigArcs(full));
 assert(sparkCount(full)>sparkCount(small)*2.5,'more sparks: '+sparkCount(small)+' -> '+sparkCount(full));
 assert(sky(full)>=3&&sky(small)===0,'lightning called down from the sky: '+sky(full));
 assert(full.groundRing.mesh.visible&&!small.groundRing.mesh.visible,'ground shockwave only for big discharges');
 assert(full.residual&&!small.residual,'residual crackle only for big discharges');
 let ringMax=0,residualArcs=0;for(let i=0;i<60;i++){full.update(1/60,{});ringMax=Math.max(ringMax,full.groundRing.mesh.scale.x);if(full.residual)residualArcs++;}
 assert(ringMax>15,'shockwave races across the street: '+ringMax.toFixed(1)+' m');assert(residualArcs>30,'the spot keeps crackling');
 for(let i=0;i<180;i++)full.update(1/60,{});assert(full.age===Infinity&&!full.groundRing.mesh.visible,'a full discharge settles too');
 // The charge-up draws more lightning into the fist the fuller the tank.
 // Repeated punches: the impact never clobbers the charge-up method.
 full.charge(new Vector3(),1);full.impact(new Vector3(),new Vector3(0,0,1),{charge:.5});assert.equal(typeof full.charge,'function','charge-up survives an impact');
 const c0=new ThunderPunchFX(new Scene()),c1=new ThunderPunchFX(new Scene());c0.charge(new Vector3(),0);c1.charge(new Vector3(),1);
 const arcs=f=>f.kit.arcs.filter(a=>a.core.visible).length;assert(arcs(c1)>=arcs(c0)*3,'fuller charge-up: '+arcs(c0)+' -> '+arcs(c1));
 console.log('PASS Thunder Punch FX: charge glow, layered flash, dome, 3 rings, crawl arcs, spark cone ('+sparks+'), scorch, whiff/detonation scaling, reset');
}

// Hold-to-charge: drains the tank into the punch while held; releasing throws it with everything gathered.
{
 const scene=new Scene(),punch=new ThunderPunch(scene),energy=new RunnerEnergy(),dt=1/60;
 energy.amount=24;assert(!punch.beginHold(energy));assert(!punch.holding);
 energy.amount=100;assert(punch.beginHold(energy));assert(punch.holding);assert.equal(energy.amount,100-c.cost);
 let last=punch.power.damage;
 for(let i=0;i<30;i++){punch.stepHold(dt);assert(punch.power.damage>=last);last=punch.power.damage;}
 assert(energy.amount<100-c.cost&&punch.power.spent>c.cost,'drains while held');
 const mid=punch.power.spent;
 for(let i=0;i<300;i++)punch.stepHold(dt);
 assert(Math.abs(punch.power.spent-100)<1e-6&&energy.amount<1e-6,'caps at the full tank');assert(punch.power.p>1-1e-9);
 let swings=0;assert(punch.releaseHold());assert(!punch.holding&&punch.striking);
 for(let i=0;i<40;i++)punch.step(dt,()=>{swings++;punch.release(new Vector3(),new Vector3(0,0,c.range),new Vector3(0,0,1));});
 assert.equal(swings,1);
 // A quick tap throws the minimum punch; cancelling refunds the charge; the loadout cap limits it.
 const e2=new RunnerEnergy(),p2=new ThunderPunch(new Scene());e2.amount=60;assert(p2.beginHold(e2));p2.stepHold(dt);p2.abortHold();assert(!p2.holding&&Math.abs(e2.amount-60)<1e-9);
 p2.beginHold(e2,{max:50});for(let i=0;i<300;i++)p2.stepHold(dt);assert(Math.abs(p2.power.spent-50)<1e-6&&Math.abs(e2.amount-10)<1e-6);
 p2.cancel();assert(Math.abs(e2.amount-60)<1e-9,'cancel refunds');
 console.log('PASS Thunder Punch hold: drains while held, scales with hold, caps, refunds on cancel, releases once');
}
