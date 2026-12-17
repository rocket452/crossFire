// Flurry: a set of four fast cuts, then a 2 s pause before the next set.
import assert from 'node:assert/strict';
import {KageAttacks} from '../dist/kage-attacks.js';
import {abilityById} from '../dist/loadout-catalog.js';
const v=abilityById('slash').variants.find(x=>x.id==='flurry');
assert.equal(v.params.burst,4);assert.equal(v.params.burstCooldown,2);assert.equal(v.params.cooldown,.15);
const params=v.params,a=Object.create(KageAttacks.prototype);
a.hero={liberation:{loadout:{allows:()=>true,param:(id,k,d)=>params[k]??d}}};a.slashCooldown=0;a.clock=0;
const cuts=[];let cfg={cooldown:params.cooldown};
for(let t=0;t<12;t+=.01){a.clock=t;a.slashCooldown=Math.max(0,a.slashCooldown-.01);
 if(a.slashCooldown<=0){a.slashCooldown=cfg.cooldown;a.stepSlashBurst(cfg);cuts.push(+t.toFixed(2));}}
const gaps=cuts.slice(1).map((c,i)=>+(c-cuts[i]).toFixed(2));
assert.deepEqual(cuts.slice(0,4).map((c,i)=>+(c-cuts[0]).toFixed(2)).slice(1).every((c,i)=>Math.abs(c-.15*(i+1))<.03),true,'four cuts 0.15 s apart');
assert(gaps[3]>=1.95&&gaps[3]<2.1,'2 s pause after the fourth cut: '+gaps[3]);
assert(gaps[0]<.2&&gaps[1]<.2&&gaps[2]<.2,'fast cuts inside a set');
assert(gaps[7]>=1.95,'and again after the next set');
// Plain slash (no burst param) is untouched.
a.hero.liberation.loadout.param=(id,k,d)=>d;a.slashCooldown=1;a.stepSlashBurst({cooldown:1});assert.equal(a.slashCooldown,1);
console.log('PASS Flurry: 4 fast cuts then a 2 s pause',JSON.stringify(gaps.slice(0,8)));
// Each of the four cuts in a set looks different; a plain slash is unchanged.
{const {KageAttacks}=await import('../dist/kage-attacks.js');const b=Object.create(KageAttacks.prototype);
 const seen=[];for(let i=0;i<4;i++){b.cutStyle=i;const v=b.cutVariant();seen.push(JSON.stringify(v));}
 assert.equal(new Set(seen).size,4,'four distinct cut styles');
 b.cutStyle=-1;assert.equal(b.cutVariant().roll,0);b.cutStyle=undefined;assert.equal(b.cutVariant().twist,1);
 console.log('PASS Flurry cuts use four different swings');}
// Flurry slows Kage to half speed only while a cut is playing.
{const {KageAttacks}=await import('../dist/kage-attacks.js');const b=Object.create(KageAttacks.prototype);
 b.hero={liberation:{loadout:{allows:()=>true,param:(id,k,d)=>({slowWhileCutting:.5})[k]??d}}};
 b.slashTime=.2;b.cutStyle=1;assert.equal(b.flurrySlow(),.5);
 b.slashTime=0;assert.equal(b.flurrySlow(),1,'full speed between sets');
 b.slashTime=.2;b.cutStyle=-1;assert.equal(b.flurrySlow(),1,'plain slash is not slowed');
 const {NINJA}=await import('../dist/ninja-motion.js');assert(NINJA.runSpeed>0);
 console.log('PASS Flurry slows Kage 50% while cutting');}
