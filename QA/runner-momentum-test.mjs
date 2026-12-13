import assert from 'node:assert/strict';
import {VoltMomentum,VOLT_MOMENTUM} from '../dist/runner-momentum.js';
import {RunnerEnergy,RUNNER_ENERGY} from '../dist/runner-energy.js';
import {RunnerMotion} from '../dist/runner-motion.js';
const run=(m,secs,over={})=>{const dt=1/60;for(let t=0;t<secs;t+=dt)m.update(dt,{forward:1,strafe:0,grounded:true,allowed:true,yaw:0,speed:14*m.speedScale,base:14,...over});};
{const m=new VoltMomentum();run(m,1.1);assert.ok(m.level>.4&&m.level<.6,'builds gradually '+m.level);run(m,3);assert.equal(m.level,1,'caps at full');
 assert.ok(Math.abs(m.speedScale-VOLT_MOMENTUM.maxSpeedScale)<1e-9);assert.equal(m.fx,1);
 run(m,.3,{strafe:1});assert.ok(m.level<.8,'strafing bleeds momentum');
 const n=new VoltMomentum();run(n,5);n.update(1/60,{forward:1,allowed:false});assert.equal(n.level,0,'a hit/attack resets');
 const t=new VoltMomentum();run(t,5);let yaw=0;for(let i=0;i<60;i++){yaw+=.05;t.update(1/60,{forward:1,yaw,speed:25,base:14,grounded:true,allowed:true});}assert.ok(t.level<.6,'turning sharply bleeds momentum '+t.level);
 const a=new VoltMomentum();run(a,5,{grounded:false});assert.equal(a.level,0,'no build in the air');
 const s=new VoltMomentum();run(s,5,{speed:2});assert.equal(s.level,0,'no build while blocked');}
{const e1=new RunnerEnergy(),e2=new RunnerEnergy();e1.earn(1,.05,{});e2.earn(1,.05,{momentum:2});assert.ok(Math.abs(e2.amount-2*e1.amount)<1e-9,'charge rate follows momentum');
 const e3=new RunnerEnergy();e3.earn(1,.05,{momentum:5});assert.ok(e3.amount>0);}
{const motion=new RunnerMotion(),m=new VoltMomentum();motion.yaw=0;let last=0;for(let i=0;i<60*5;i++){m.update(1/60,{forward:1,speed:Math.hypot(motion.velocity.x,motion.velocity.z),base:14,grounded:motion.mode==='ground',allowed:true,yaw:motion.yaw});motion.runSpeed=14*m.speedScale;motion.step({forward:1,player:true},1/60,[]);}
 const v=Math.hypot(motion.velocity.x,motion.velocity.z);assert.ok(v>22&&v<26,'run speed rises toward ~24.5: '+v);}
{const m=new VoltMomentum();assert.equal(m.surging,false);for(let i=0;i<60*1;i++)m.update(1/60,{forward:1,speed:30,base:14,grounded:true,allowed:true});
 const before=m.level;assert.ok(before<VOLT_MOMENTUM.surgeLevel,'not yet surging at '+before.toFixed(2));
 for(let i=0;i<60*4;i++)m.update(1/60,{forward:1,speed:30,base:14,grounded:true,allowed:true});assert.ok(m.surging&&m.level>=.99,'surging at full momentum');
 assert.ok(Math.abs(m.earnScale-VOLT_MOMENTUM.maxEarnScale*VOLT_MOMENTUM.surgeEarnBonus)<1e-9,'surge adds a charge-rate bonus: '+m.earnScale);
 m.update(1/60,{forward:1,speed:30,base:14,grounded:true,allowed:true,hit:true});assert.equal(m.surging,false,'a hit ends the surge');}
console.log('PASS runner momentum');
{const src=(await import('node:fs')).readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
 assert(/hasRushMomentum\(\)\{const L=this\.liberation\?\.loadout;return !L\|\|L\.has\('rush-momentum'\);\}/.test(src)&&src.includes('this.active&&this.hasRushMomentum()&&!dialog'),'straight-line momentum only builds when the Rush Momentum passive is equipped');
 const cat=await import('../dist/loadout-catalog.js');assert(cat.PASSIVES.some(p=>p.id==='rush-momentum'&&p.hero==='volt'),'Rush Momentum is an equippable Volt passive');assert(!cat.STARTER_PASSIVES.volt.includes('rush-momentum')&&!cat.DEFAULT_LOADOUTS.volt.passives.includes('rush-momentum'),'and not part of the base kit');
 console.log('PASS Rush Momentum is an equippable passive');}
