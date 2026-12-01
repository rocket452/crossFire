import assert from 'node:assert/strict';
import {Scene,Vector3} from '../dist/vendor/three.module.js';
import {VoltBarrage,VOLT_BARRAGE as c,barragePower} from '../dist/volt-barrage.js';
import {RunnerEnergy} from '../dist/runner-energy.js';

// Rate, damage and size rise with charge level.
const lo=barragePower(.1),hi=barragePower(1);
assert(hi.rate>lo.rate&&hi.damage>lo.damage&&hi.radius>lo.radius);
assert.equal(hi.rate,c.maxRate);assert.equal(barragePower(0).damage,c.minDamage);assert.equal(barragePower(5).radius,c.maxRadius);

for(const fps of [30,60,120]){
 const dt=1/fps,energy=new RunnerEnergy(),hits=[];
 energy.amount=100;
 const b=new VoltBarrage(new Scene(),{trace:(from,to,r)=>to.z>20?{point:to.clone(),radius:r}:null,hit:(h,d,bolt)=>{hits.push({d,r:bolt.radius});return d;}});
 const aim={from:new Vector3(),direction:new Vector3(0,0,1),target:new Vector3(0,0,50)};
 // Cannot start below the minimum charge.
 const low=new RunnerEnergy();low.amount=c.minStart-1;b.step(dt,true,low,aim);assert(!b.active);
 let t=0,first=null;
 while(b.active||t===0){b.step(dt,true,energy,aim);t+=dt;if(t>10)break;}
 assert(!b.active&&energy.amount<=c.stopBelow+c.drainPerSecond*dt,'drains until empty');
 assert(Math.abs(t-(100-c.stopBelow)/c.drainPerSecond)<.15,'duration follows the drain rate '+t);
 for(let i=0;i<fps;i++)b.step(dt,false,energy,aim);
 assert(hits.length>20,'fired '+hits.length);
 // Later shots are weaker and smaller than the first.
 const q=Math.floor(hits.length/5),avg=(a,k)=>a.reduce((s,x)=>s+x[k],0)/a.length;
 assert(avg(hits.slice(0,q),'d')>avg(hits.slice(-q),'d')*1.5,'damage diminishes');
 assert(avg(hits.slice(0,q),'r')>avg(hits.slice(-q),'r')*1.5,'size diminishes');
 assert(hits[0].d>hits.at(-1).d);
 // Fire rate also diminishes: more shots in the first half of the drain than the second.
 const e2=new RunnerEnergy();e2.amount=100;const c2=new VoltBarrage(new Scene(),{trace:()=>null,hit:()=>0});const shots=[];
 for(let i=0;i<fps*8&&(i===0||c2.active);i++){const before=c2.shots;c2.step(dt,true,e2,aim);shots.push(c2.shots-before);}
 const half=Math.floor(shots.length/2),sum=a=>a.reduce((x,y)=>x+y,0);
 assert(sum(shots.slice(0,half))>sum(shots.slice(half))*1.5,'rate diminishes');
 // Releasing the trigger stops it and stops the drain.
 const e3=new RunnerEnergy();e3.amount=60;const c3=new VoltBarrage(new Scene(),{trace:()=>null,hit:()=>0});
 c3.step(dt,true,e3,aim);assert(c3.active);const keep=e3.amount;c3.step(dt,false,e3,aim);assert(!c3.active&&e3.amount===keep);
}

// Hitscan: a shot lands in the very step it is fired, and the streak is drawn to the struck point.
{
 const e=new RunnerEnergy();e.amount=100;const hits=[],b=new VoltBarrage(new Scene(),{trace:(from,to,r)=>({point:new Vector3(0,0,30),radius:r}),hit:(h,d,bolt)=>{hits.push({d,p:h.point.z});return d;}});
 const aim={from:new Vector3(),direction:new Vector3(0,0,1),target:new Vector3(0,0,50)};
 let steps=0;while(!b.shots&&steps++<20)b.step(.02,true,e,aim);
 assert(b.shots>=1&&hits.length===b.shots,'every shot hits in the same step it is fired');assert.equal(hits[0].p,30);
 assert.equal(b.diagnostics().live,b.shots,'one streak per shot');
 const streak=b.bolts[0];assert(Math.abs(streak.length-30)<1e-6,'the streak runs to the struck point');
 for(let i=0;i<20;i++)b.step(.01,false,e,aim);assert.equal(b.bolts.length,0,'streaks fade out quickly');
 // The streak is thicker at high charge than at low.
 const thick=level=>{const en=new RunnerEnergy();en.amount=level*100;const bb=new VoltBarrage(new Scene(),{trace:()=>null,hit:()=>0});let n=0;while(!bb.bolts.length&&n++<20)bb.step(.02,true,en,aim);return bb.bolts[0].radius;};
 assert(thick(1)>thick(.2)*2,'streak thickness follows charge');
}
console.log('volt barrage ok');
