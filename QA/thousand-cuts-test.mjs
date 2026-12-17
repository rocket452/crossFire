// Thousand Cuts: shadow marks (stacking, expiry, cap, eligibility) and the ultimate's sequence/detonation/edge cases, against a stub hero.
import assert from 'node:assert/strict';
const ctx=new Proxy({}, {get:(t,k)=>k in t?t[k]:()=>{}, set:(t,k,v)=>{t[k]=v;return true;}});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx}),getElementById:()=>null};
globalThis.innerWidth=800;globalThis.innerHeight=600;
const THREE=await import('../dist/vendor/three.module.js');
const {ShadowMarks,ThousandCuts,THOUSAND_CUTS}=await import('../dist/kage-thousand-cuts.js');
import fs from 'node:fs';const juiceTag=fs.readFileSync(new URL('../dist/kage-thousand-cuts.js',import.meta.url),'utf8').match(/juice\.js\?v=([a-z0-9-]+)/)[1];const {juice}=await import('../dist/juice.js?v='+juiceTag);juice.ensureOverlay=()=>null;
const scene=new THREE.Scene();
const unit=(id,{x=0,z=0,hp=500,kind='robot',boss=false,civilian=false}={})=>({id,kind,alive:true,maxHealth:hp,health:hp,boss,civilian,shapes:[{center:new THREE.Vector3(x,1,z),half:new THREE.Vector3(.5,1,.5)}],entity:{root:Object.assign(new THREE.Group(),{})}});
const place=u=>{u.entity.root.position.copy(u.shapes[0].center).setY(0);return u;};
function makeHero(units){
 const hits=[],notices=[],arrivals=[];
 const hero={liberation:{loadout:{allows:()=>true}},scene,camera:new THREE.PerspectiveCamera(),active:true,enabled:true,yaw:0,pitch:0,throwPose:0,ragdoll:{active:false},
  root:new THREE.Group(),motion:{body:{velocity:{x:0,y:0,z:0},yaw:0,bounds:{minX:-100,maxX:100,minZ:-100,maxZ:100},position:{}}},
  shurikenConfig:{arrival:{}},attacks:{panel:{querySelector:()=>({dataset:{}})}},glitch:{attack(){}},
  shurikenWorld:{rearLanding:(u,c)=>({valid:true,point:new THREE.Vector3(c.x,0,c.z-2)}),nearest:(u,p)=>({part:'body',point:p})},
  getDashEnemies:()=>units,canInput:()=>!hero.ultimate.active,showNotice:t=>notices.push(t),burst(){},
  arrive(p){arrivals.push(p.clone());hero.root.position.copy(p);},
  hit(h,power,kind){hits.push({unit:h.unit,power,kind});const u=h.unit;const dmg=Math.min(u.health,power);u.health-=dmg;const killed=u.health<=0;if(killed)u.alive=false;const result={damage:dmg,killed};hero.ultimate.marks.afterHit(h,kind,result);return result;}};
 hero.ultimate=new ThousandCuts(hero);hero.hits=hits;hero.notices=notices;hero.arrivals=arrivals;return hero;
}
const run=(hero,seconds)=>{for(let i=0;i<seconds*60&&(hero.ultimate.active||i<2);i++)hero.ultimate.step(1/60);};

// --- marks ---
{const a=place(unit('a'));const hero=makeHero([a]);const m=hero.ultimate.marks;
 hero.hit({unit:a},10,'ninja-slash');hero.hit({unit:a},10,'kunai');hero.hit({unit:a},10,'shuriken');
 assert.equal(m.stacks(a),3,'repeat hits add stacks');
 for(let i=0;i<7.9*60;i++)m.step(1/60);assert.equal(m.stacks(a),3,'still marked before 8 s');
 hero.hit({unit:a},1,'kunai');for(let i=0;i<7.9*60;i++)m.step(1/60);assert.equal(m.stacks(a),4,'a new hit refreshes the 8 s timer');
 for(let i=0;i<.3*60;i++)m.step(1/60);assert.equal(m.size,0,'marks expire ~8 s after the last hit');
 for(let i=0;i<20;i++)m.add(a,1);assert.equal(m.stacks(a),THOUSAND_CUTS.maxStacks,'stack cap');
 const civ=place(unit('c',{kind:'civilian'})),civ2=place(unit('c2',{civilian:true})),obj=place(unit('relay',{kind:'relay'}));
 assert.equal(m.add(civ),null);assert.equal(m.add(civ2),null);assert.equal(m.add(obj),null,'civilians and objectives are never marked');
 hero.hit({unit:a},9999,'ninja-slash');assert.equal(m.size,0,'marks clear on death');}
// --- cap: elites/bosses survive, then most recent ---
{const units=Array.from({length:15},(_,i)=>place(unit('u'+i,{x:i*3})));const boss=place(unit('boss',{hp:9000,boss:true}));const hero=makeHero([...units,boss]);const m=hero.ultimate.marks;
 m.add(boss,1);for(const u of units)m.add(u,1);
 assert.equal(m.size,12,'12 marked cap');assert.ok(m.get(boss),'boss kept');assert.ok(!m.get(units[0])&&m.get(units[14]),'oldest dropped, newest kept');}
// --- ultimate ---
{const hero=makeHero([]);assert.equal(hero.ultimate.activate(),false);assert.equal(hero.ultimate.cooldown>0,true);hero.ultimate.cooldown=0;
 assert.equal(hero.ultimate.activate(),false,'no marks: refuses');assert.equal(hero.ultimate.cooldown,0,'no marks: ultimate not consumed');assert.ok(hero.notices.at(-1).includes('NO MARKS'));}
{const near=place(unit('n',{x:0,z:6})),mid=place(unit('m',{x:0,z:20})),far=place(unit('f',{x:0,z:40,hp:3000}));const hero=makeHero([far,near,mid]);const u=hero.ultimate;
 hero.root.position.set(0,0,0);u.marks.add(far,3);u.marks.add(near,2);u.marks.add(mid,1);u.cooldown=0;
 assert.ok(u.activate());assert.equal(u.run.sequence.length,6,'one slash per stack');
 assert.deepEqual(u.run.sequence.map(s=>s.unit.id),['n','n','m','f','f','f'],'nearest-neighbour order');
 assert.ok(u.hooks&&u.active&&hero.canInput()===false);
 let t=0;while(u.active&&t<10){u.step(1/60);t+=1/60;if(u.run?.phase==='cut'&&u.run.index<u.run.sequence.length)assert.equal(hero.hits.length,0,'damage is deferred while cutting');}
 assert.ok(t>.8&&t<4,'sequence takes about slashes*0.12 s plus windup/detonate '+t);
 const det=hero.hits.filter(h=>h.kind==='thousand-cuts');assert.equal(det.length,3,'every target detonates');
 assert.deepEqual(Object.fromEntries(det.map(h=>[h.unit.id,h.power])),{n:300,m:150,f:450},'stored damage = slashes × damagePerSlash');
 assert.equal(u.marks.size,0,'marks cleared after firing');assert.ok(u.cooldown>=THOUSAND_CUTS.cooldown-.01,'cooldown starts');
 assert.ok(hero.root.position.distanceTo(new THREE.Vector3(0,0,0))<1e-6,'returns to the start position');
 assert.equal(far.alive,true,'450 of 3000 hp does not kill the elite');}

// --- edge cases ---
{// a target dies mid-sequence: skipped, no beat wasted, others still detonate
 const a=place(unit('a',{z:6})),b=place(unit('b',{z:12}));const hero=makeHero([a,b]);const u=hero.ultimate;u.marks.add(a,3);u.marks.add(b,2);u.cooldown=0;u.activate();
 for(let i=0;i<12;i++)u.step(1/60);a.alive=false;let t=0;while(u.active&&t<10){u.step(1/60);t+=1/60;}
 assert.ok(!u.active);assert.ok(hero.hits.every(h=>h.unit!==a),'dead target takes no detonation');assert.ok(hero.hits.some(h=>h.unit===b&&h.kind==='thousand-cuts'));}
{// out of bounds target: skipped
 const a=place(unit('a',{z:6})),b=place(unit('b',{x:500,z:6}));const hero=makeHero([a,b]);const u=hero.ultimate;u.marks.add(a,1);u.marks.add(b,2);u.cooldown=0;u.activate();
 let t=0;while(u.active&&t<10){u.step(1/60);t+=1/60;}assert.ok(hero.hits.every(h=>h.unit!==b),'out-of-bounds target is skipped');assert.equal(hero.hits.length,1);}
{// interrupted (hero exits): pays out what it stored, returns home, starts cooldown, clears marks
 const a=place(unit('a',{z:6}));const hero=makeHero([a]);const u=hero.ultimate;hero.root.position.set(1,0,2);u.marks.add(a,3);u.cooldown=0;u.activate();
 for(let i=0;i<40;i++)u.step(1/60);u.finish('interrupted');
 assert.ok(!u.active&&u.marks.size===0&&u.cooldown>0);assert.ok(hero.root.position.distanceTo(new THREE.Vector3(1,0,2))<1e-6);assert.ok(hero.hits.length===1);}
{// ragdoll mid-run
 const a=place(unit('a',{z:6}));const hero=makeHero([a]);const u=hero.ultimate;u.marks.add(a,3);u.cooldown=0;u.activate();for(let i=0;i<30;i++)u.step(1/60);hero.ragdoll.active=true;u.step(1/60);assert.ok(!u.active,'ragdoll ends the run');}
{// reset: no payout
 const a=place(unit('a',{z:6}));const hero=makeHero([a]);const u=hero.ultimate;u.marks.add(a,3);u.cooldown=0;u.activate();for(let i=0;i<30;i++)u.step(1/60);u.reset();assert.ok(!u.active&&hero.hits.length===0&&u.marks.size===0);}
{// charge: cooldown ticks, kills refund
 const hero=makeHero([]);const u=hero.ultimate;assert.equal(u.charge,0);assert.equal(u.cooldown,30,'30 s cooldown');u.step(15);assert.ok(Math.abs(u.charge-.5)<.01);u.onKill();assert.equal(u.cooldown,15,'kills do not shorten the cooldown');u.step(15);assert.equal(u.cooldown,0);assert.ok(u.ready);}
{// hooks: +slashes per mark, basic attack bonus, marks spread on death
 const a=place(unit('a',{z:6})),b=place(unit('b',{z:9}));const hero=makeHero([a,b]);const u=hero.ultimate;
 u.use({slashesPerStack:()=>2,basicAttackBonus:(unit,p)=>p*1.5,onMarkedDeath:(dead,mark,{marks})=>marks.add(b,mark.stacks)});
 hero.ultimate.marks.add(a,2);assert.equal(hero.ultimate.marks.bonus({unit:a},100,'ninja-slash'),150);assert.equal(hero.ultimate.marks.bonus({unit:a},100,'thousand-cuts'),100);
 u.cooldown=0;u.activate();assert.equal(u.run.sequence.length,4,'+slashes per mark hook');u.reset();
 u.marks.add(a,2);a.alive=false;u.marks.step(0);assert.equal(u.marks.stacks(b),2,'spread-on-death hook');}
console.log('PASS thousand cuts: stacking, 8 s expiry/refresh, 12-mark cap with elite priority, civilian/objective exclusion, nearest-neighbour sequence, deferred damage, simultaneous detonation, return, no-mark refusal, dead/out-of-bounds/interrupt/ragdoll/reset edge cases, kill charge and upgrade hooks');
{// loadout gating: not equipped = no marks, no ultimate, no debug marks; the catalog lists it as a Kage ultimate
 const catalogSource=fs.readFileSync(new URL('../dist/loadout-catalog.js',import.meta.url),'utf8');
 assert.ok(/id:'thousand-cuts',hero:'ninja',slot:'ultimate'/.test(catalogSource),'Thousand Cuts is a Kage ultimate choice');
 const a=place(unit('a',{z:6}));const hero=makeHero([a]);hero.liberation.loadout.allows=id=>id!=='thousand-cuts';const u=hero.ultimate;
 assert.equal(u.marks.add(a,1),null,'no marks when not equipped');u.cooldown=0;assert.equal(u.activate(),false);assert.ok(hero.notices.at(-1).includes('NOT IN YOUR LOADOUT'));assert.equal(u.debugMarkAll(),0);hero.liberation=null;assert.equal(u.marks.add(a,1),null,'no loadout at all is not equipped');hero.liberation={loadout:{allows:()=>false}};
 hero.liberation.loadout.allows=()=>true;assert.ok(u.marks.add(a,1),'marks again once equipped');}
console.log('PASS thousand cuts loadout gating');
