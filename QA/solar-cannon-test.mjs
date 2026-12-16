import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
const {installLux}=await import('../dist/loadout-lux.js');
const sfxTag=fs.readFileSync('dist/loadout-lux.js','utf8').match(/sfx\.js\?v=[\w.-]+/)[0];
const {sfx}=await import('../dist/'+sfxTag);
const chargeCalls=[];sfx.loop=(key,name,o)=>{chargeCalls.push({key,name,v:o.volume,at:o.at,priority:o.priority});return true;};
const impactCalls=[];sfx.play=(name,o)=>{impactCalls.push({name,at:o.at,priority:o.priority});return true;};
const dmg=[],rings=[],shakes=[];
const L={has:()=>false,is:()=>false,param:(a,k,d)=>d,allows:id=>id==='solar-cannon',variant:()=>'solar-cannon'};
const run={options:{ring:(p,r)=>rings.push(r),arc(){}},build:{}};
const enemy={unit:{alive:true},point:new THREE.Vector3(30,0,-40)};
const combat={events:{on(){}},loadout:L,run,mods:[],handlers:[],casts:new Map(),now:0,cast:()=>({seq:1}),targets:(p,r)=>p.distanceTo(enemy.point)<r?[enemy]:[],damage:(t,d)=>dmg.push(d),delay(s,f){f();},area(){}};
const scene=new THREE.Scene();
const hero={energy:100,lowEnergyTime:0,root:new THREE.Group(),scene,player:{terrain:()=>0,camera:{position:new THREE.Vector3(0,3,0)}},shake:n=>shakes.push(+n.toFixed(2)),traceBolt:()=>null,spend(c){if(this.energy<c)return false;this.energy-=c;return true;},solarMode:'ground',effects:{burst(){}}};
const h=installLux(combat,hero);const c=combat.cannon;
const aim=new THREE.Vector3(30,0,-40);
assert.match(c.update(.016,{held:true,pressed:true,moving:false,aim}).label,/Charging/);
let t=0;while(t<.3){c.update(.016,{held:true,pressed:false,moving:false,aim});t+=.016;}
assert.equal(c.update(.016,{held:false,pressed:false,moving:false,aim}),null);assert.equal(hero.energy,100,'early release is free');assert.equal(c.phase,'idle');
c.update(.016,{held:true,pressed:true,moving:false,aim});t=0;let last;while(t<4.6){last=c.update(.016,{held:true,pressed:false,moving:false,aim});t+=.016;}
assert.match(last.label,/FULL/);
assert.equal(c.update(.016,{held:true,pressed:false,moving:true,aim}),null);assert.equal(c.phase,'idle','moving cancels the charge');
c.update(.016,{held:true,pressed:true,moving:false,aim});t=0;while(t<4.6){c.update(.016,{held:true,pressed:false,moving:false,aim});t+=.016;}
c.update(.016,{held:false,pressed:false,moving:false,aim});assert.equal(hero.energy,25,'75 energy spent on firing');assert(c.shell);
let n=0;while(c.shell&&n++<600)c.step(.016);assert(n>40&&n<400,'arc flight');assert(dmg.length===1&&dmg[0]>1000,'massive damage');assert(rings.length>=4);assert(Math.max(...shakes)>1,'screen shake');
for(let i=0;i<80;i++)c.step(.016);assert.equal(c.orb.visible,false);console.log('PASS Solar Cannon: stationary charge, free cancel, 75 energy on fire, arcing shell, big blast damage and shake');
// Interruption: being hit mid-charge fires at the charge built; the player's own cancel (moving) does not.
{
  h.step(31);hero.energy=100;dmg.length=0;c.update(.016,{held:true,pressed:true,moving:false,aim});let u=0;while(u<1.5){c.update(.016,{held:true,pressed:false,moving:false,aim});u+=.016;}
 assert.equal(c.interrupt(),true,'a hit mid-charge fires');assert(c.shell,'shell launched');assert.equal(hero.energy,25,'75 energy spent');assert(c.shell.factor<1&&c.shell.factor>=.15,'partial charge scales damage');
 let k=0;while(c.shell&&k++<600)c.step(.016);assert(dmg.length===1&&dmg[0]>300&&dmg[0]<1800,'partial damage');
  h.step(31);hero.energy=100;c.update(.016,{held:true,pressed:true,moving:false,aim});for(let i=0;i<40;i++)c.update(.016,{held:true,pressed:false,moving:false,aim});
 c.update(.016,{held:true,pressed:false,moving:true,aim});assert.equal(c.phase,'idle');assert.equal(c.interrupt(),false,'moving cancels, no auto-fire');assert.equal(hero.energy,100);
 console.log('PASS Solar Cannon: a hit mid-charge fires it at the built charge; moving still cancels');
}
{
 const blasts=[];hero.onBlast=(p,power,radius,section)=>blasts.push({power,radius,section});
 h.step(31);hero.energy=100;c.update(.016,{held:true,pressed:true,moving:false,aim});for(let i=0;i<290;i++)c.update(.016,{held:true,pressed:false,moving:false,aim});
 c.update(.016,{held:false,pressed:false,moving:false,aim});let k=0;while(c.shell&&k++<600)c.step(.016);
 assert.equal(blasts.length,1,'one building blast');assert(blasts[0].power>=80&&blasts[0].radius>=12,'massive building damage over a wide radius');
 console.log('PASS Solar Cannon: blast wrecks buildings (power '+blasts[0].power+', radius '+blasts[0].radius.toFixed(1)+')');
}
// Damage scales with charge time: a half-charge release fires with about half the factor, a full charge with 1.
{h.step(31);hero.energy=100;
 const c2=c;c2.update(.016,{held:true,pressed:true,moving:false,aim});let tt=0;while(tt<2.25){c2.update(.016,{held:true,pressed:false,moving:false,aim});tt+=.016;}
 const half=c2.factor();c2.update(.016,{held:false,pressed:false,moving:false,aim});
 assert(c2.shell,'early release fires');assert(Math.abs(c2.shell.factor-half)<.01&&half>.45&&half<.6,'factor tracks charge: '+half);
 console.log('PASS Solar Cannon: release scales damage with charge ('+half.toFixed(2)+')');}
// The supplied charge clip loops while V is held, swelling with the charge and stopping on release.
{h.step(31);hero.energy=100;chargeCalls.length=0;
 c.update(.016,{held:true,pressed:true,moving:false,aim});
 for(let i=0;i<200;i++)c.update(.016,{held:true,pressed:false,moving:false,aim});
 assert(chargeCalls.length>100,'the charge refreshes the loop every frame');
 assert(chargeCalls.every(x=>x.key==='lux-cannon-charge'&&x.name==='luxCannonCharge'),'only the Solar Cannon charge loop is used');
 assert(chargeCalls[0].v<chargeCalls.at(-1).v,'the loop swells with the charge');
 assert(chargeCalls.every(x=>x.priority===true),'the charge loop is prioritised so a busy mix cannot drop it');
 assert(chargeCalls.at(-1).at instanceof THREE.Vector3,'the loop is placed at the cannon muzzle');
 chargeCalls.length=0;c.update(.016,{held:false,pressed:false,moving:false,aim});
 assert.equal(chargeCalls.length,0,'release stops refreshing the loop so it fades out');
 console.log('PASS Solar Cannon charge sound: swells with the charge and stops on release');}
// The supplied blast clip plays once at the detonation point.
{h.step(31);hero.energy=100;impactCalls.length=0;
 c.update(.016,{held:true,pressed:true,moving:false,aim});
 for(let i=0;i<290;i++)c.update(.016,{held:true,pressed:false,moving:false,aim});
 c.update(.016,{held:false,pressed:false,moving:false,aim});
 let n=0;while(c.shell&&n++<600)c.step(.016);
 const blasts=impactCalls.filter(x=>x.name==='luxCannonImpact');
 assert.equal(blasts.length,1,'the detonation plays exactly once');
 assert.equal(blasts[0].priority,true,'the blast can displace an ordinary voice');
 assert(blasts[0].at instanceof THREE.Vector3,'the blast is heard from the impact point');
 assert(blasts[0].at.y<20,'the blast sits at the ground impact, not the sky trail');
 console.log('PASS Solar Cannon impact sound: one prioritised blast at the detonation point');}
