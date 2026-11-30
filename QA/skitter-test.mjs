// Skitter: chase, claw strike, pounce, climbing to a rooftop hero, mantling, leaping down after them, climbing
// over a building in the way, stun on a wall, falling when a roof disappears, death and reset, at 30/60/120Hz.
// The robo-spider model is procedural (dist/skitter-model.js), so no asset is needed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');
const {Skitter}=await import('../dist/skitter.js');const {SKITTER:C}=await import('../dist/skitter-config.js');const {UnitDamage}=await import('../dist/combat-collision.js');
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const BUILDING={id:'B1',minX:10,maxX:22,minZ:-6,maxZ:6,top:20,bottom:0};
function make({hero=V(-4,0,6),boxes=[BUILDING],spawn={x:-14,y:0,z:-10},count=1}={}){
 const damage=new UnitDamage(),hits=[],heroes=[],units=[];const scene=new THREE.Scene();let list=[...boxes];
 const h={root:new THREE.Group(),motion:{velocity:V()}};h.root.position.copy(hero);const unit={id:'hero',kind:'hero',alive:true,entity:h,shapes:[{center:hero.clone().add(V(0,1.4,0)),half:{x:.5,y:1,z:.5}}]};
 const skitters=[];for(let i=0;i<count;i++)skitters.push(new Skitter(scene,damage,{id:'skitter-'+i,getTargets:()=>[unit].filter(u=>u.alive),visible:()=>true,isPathClear:()=>true,getBuildingBoxes:()=>list,groundHeight:()=>0,
  bounds:{minX:-100,maxX:100,minZ:-100,maxZ:100},onHeroHit:(u,p,d)=>hits.push(d),peers:()=>skitters,spawnPosition:{x:spawn.x+i*6,y:0,z:spawn.z}}));
 for(const s of skitters){s.reset();s.spawn();}
 const world={skitters,s:skitters[0],hits,unit,hero:h,damage,setBoxes:b=>{list=b;for(const s of skitters)s.boxCache=null;},moveHero(p){h.root.position.copy(p);unit.shapes[0].center.copy(p).add(V(0,1.4,0));},
  tick(dt,seconds,each){for(let t=0;t<seconds;t+=dt){for(const s of skitters)s.update(dt,s.age+dt);each?.();}}};
 return world;
}
const m=make().s.model;
// Four legs, one per gait slot, each a hip-knee-ankle chain with twin pincer blades; a simple blocky build.
assert.equal(m.legs.length,4);assert(m.legs.every(l=>l.members.length===1&&l.fingers.length===2&&l.l1>1.5&&l.l2>1.5),'four legs with twin blades');
const stats=m.stats();assert(stats.legs===4&&stats.triangles<2500&&stats.meshes<=5&&stats.bones>=25,'simple rigid-skinned crawler '+JSON.stringify(stats));
// Rest pose: feet on the surface, knees arched above the body, the head ahead of the body; slots ordered front/back x side.
{const r=m.root,w=n=>r.worldToLocal(n.getWorldPosition(new THREE.Vector3()));
 for(const g of m.members){const tip=w(g.ankle).add(g.tarsus);assert(Math.abs(tip.y)<1e-3,'foot on the ground');assert(w(g.knee).y>w(g.hip).y+.8,'knee arched');}
 assert.deepEqual(m.legs.map(l=>[l.front,l.side]),[[true,1],[false,1],[false,-1],[true,-1]]);assert(w(m.turret).z>w(m.body).z+1,'head in front');}
// Every part is rigidly skinned to one bone; claws and fangs have their own bones so they open and snap.
for(const mesh of m.meshes){const sw=mesh.geometry.attributes.skinWeight;for(let i=0;i<sw.count;i+=7)assert.equal(sw.getX(i),1);}
assert(m.materials.lens.emissiveIntensity>1.6&&m.materials.core.emissiveIntensity>1.6,'neon eye and core reach the city bloom');assert(m.materials.limbs.userData.flare,'claw edges glow');

for(const dt of[1/30,1/60,1/120]){
 // Chase and claw strike on the street.
 let w=make();w.tick(dt,4);assert(w.s.stats.strikes>=1&&w.hits.length>=1,'strikes a stationary hero on the street');assert(w.hits.every(d=>d===C.strike.damage||d===C.pounce.damage));
 const flat=Math.hypot(w.s.root.position.x+4,w.s.root.position.z-6);assert(flat<C.strike.range+.5,'closed to claw range '+flat.toFixed(2));
 // Hero on a roof: climb the wall, mantle onto the roof and strike there.
 w=make({hero:V(16,20,0)});const seen=new Set();w.tick(dt,9,()=>seen.add(w.s.surface.kind));
 assert(seen.has('wall')&&w.s.stats.climbs>=1&&w.s.stats.mantles>=1,'climbed and mantled: '+[...seen]);assert.equal(w.s.surface.kind,'roof');assert(Math.abs(w.s.root.position.y-20)<.01,'stands on the roof');
 assert(w.hits.length>=1,'attacks the hero on the roof');
 // Hero drops back to the street: walk to the edge and leap after them.
 w.moveHero(V(-8,0,-4));const before=w.hits.length;w.tick(dt,5);assert(w.s.stats.leaps>=1,'leapt off the roof');assert.equal(w.s.surface.kind,'ground');assert(w.hits.length>before,'resumes attacking on the street');
}
// A building between the Skitter and a hero on the street is climbed over, not walked around.
{const w=make({hero:V(34,0,0),spawn:{x:-6,y:0,z:0}});const kinds=new Set();w.tick(1/60,10,()=>kinds.add(w.s.surface.kind));
 assert(kinds.has('wall')&&kinds.has('roof')&&w.s.stats.leaps>=1,'over the building: '+[...kinds]);assert(w.s.root.position.x>22,'reached the far side');}
// Mid-range pounce with a telegraph ring, landing on a stationary hero.
{const w=make({hero:V(0,0,0),spawn:{x:-11,y:0,z:0}});w.s.pounceCooldown=0;let ring=false;w.tick(1/60,2.2,()=>{ring||=w.s.ring.visible&&w.s.ringFill.visible;});
 assert(w.s.stats.pounces>=1&&ring,'pounce telegraphed');assert(w.hits.includes(C.pounce.damage),'pounce lands on the hero');}
// Revision 503 doubled the leap and pounce reach and speed. A hero 20 m away (past the old 13 m reach) is pounced on
// at 36 m/s, and a roof leap after a hero 46 m away covers 44 m (old cap 30 m) at about twice the old 17 m/s.
{const w=make({hero:V(0,0,0),spawn:{x:-20,y:0,z:0}});w.s.pounceCooldown=0;let air=null;
 w.tick(1/60,2.5,()=>{if(!air&&w.s.air?.pounce)air={d:w.s.air.from.distanceTo(w.s.air.to),T:w.s.air.T};});
 assert(air&&air.d>16&&air.d<=C.pounce.max+.01,'pounces from 20 m ('+(air?air.d.toFixed(1):'no pounce')+' m flight)');
 assert(Math.abs(air.d/air.T-C.pounce.speed)<1,'pounce flies at '+(air.d/air.T).toFixed(1)+' m/s');assert(w.hits.includes(C.pounce.damage),'the long pounce lands');
 stats.longPounce={metres:+air.d.toFixed(1),speed:+(air.d/air.T).toFixed(1)};}
{const w=make({hero:V(-30,0,0)}),s=w.s;s.root.position.set(16,20,0);s.surface={kind:'roof',box:BUILDING};
 s.leapToward(V(-30,0,0),{kind:'ground'});const a=s.air,flat=Math.hypot(a.to.x-a.from.x,a.to.z-a.from.z),speed=a.from.distanceTo(a.to)/a.T;
 assert(flat>40&&flat<=C.leap.maxDistance,'roof leap covers '+flat.toFixed(1)+' m');assert(speed>=C.leap.speed*.95,'leap flies at '+speed.toFixed(1)+' m/s');
 stats.longLeap={metres:+flat.toFixed(1),speed:+speed.toFixed(1)};}
// Stun on a wall holds it there; it then resumes climbing.
{const w=make({hero:V(16,20,0)});w.tick(1/60,3.2);assert.equal(w.s.surface.kind,'wall');const y=w.s.root.position.y;w.s.stun(1);w.tick(1/60,.8);assert.equal(w.s.surface.kind,'wall');assert(Math.abs(w.s.root.position.y-y)<.01,'held on the wall');w.tick(1/60,2);assert(w.s.root.position.y>y+1||w.s.surface.kind==='roof','resumes');}
// The roof is destroyed under it: it falls to the street.
{const w=make({hero:V(16,20,0)});w.tick(1/60,7);assert.equal(w.s.surface.kind,'roof');w.setBoxes([]);w.tick(1/60,2.5);assert.equal(w.s.surface.kind,'ground');assert(w.s.root.position.y<.01&&w.s.stats.falls>=1,'fell');}
// Death on a wall: drops, lands on its back, sinks away; reset restores a fresh hunter.
{const w=make({hero:V(16,20,0)});w.tick(1/60,3.2);assert.equal(w.s.surface.kind,'wall');w.damage.hurt(w.s.combatUnit,1e6,w.s.aimPoint(),'hull');w.s.destroy();assert(w.s.dead&&!w.s.combatUnit.alive);
 w.tick(1/60,C.dying+C.fade+.5);assert(w.s.root.position.y<.01,'dropped to the street');assert(!w.s.root.visible,'faded out');
 w.s.reset();assert(!w.s.dead&&!w.s.spawned&&w.s.surface.kind==='ground'&&w.s.root.quaternion.equals(new THREE.Quaternion()));w.s.spawn();assert.equal(w.s.combatUnit.health,C.health);}
// Street death: hops and rolls onto its back, its legs spasm and then stop, smoke rises from the wreck, then it sinks away.
{const w=make({hero:V(-30,0,30)}),s=w.s,wrecks=[],removed=[];s.onWreck=x=>wrecks.push(x);s.onRemoveDebris=b=>removed.push(b);w.tick(1/60,.5);
 s.damage.hurt(s.combatUnit,1e6,s.aimPoint(),'hull');s.destroy();const D=C.death,up=()=>V(0,1,0).applyQuaternion(s.root.quaternion).y;let peak=0;
 w.tick(1/60,D.flip*.5,()=>{peak=Math.max(peak,s.root.position.y);});assert(peak>.3,'hops off the street');
 w.tick(1/60,D.flip);assert(up()<-.99,'flipped onto its back');assert(s.corpse.landed);
 const legs=()=>s.model.legs.map(l=>l.members[0].ankle.getWorldPosition(V()).y),body=()=>s.model.point('body').y;
 assert(legs().every(y=>y>body()),'legs in the air above the belly');assert(body()<1.4&&body()>.2,'resting on its back near the street');
 let moves=0,last=legs();const before=s.corpse.twitches;w.tick(1/60,1,()=>{const now=legs();moves=Math.max(moves,...now.map((y,i)=>Math.abs(y-last[i])));last=now;});
 assert(s.corpse.twitches-before>=4&&moves>.02,'legs twitch');assert.equal(wrecks.length,2,'smoke starts (body and hull)');assert.deepEqual(wrecks[0].size,D.smokeSize);
 assert(Math.abs(wrecks[0].body.position.y-body())<1e-6,'smoke rises from the wreck');
 w.tick(1/60,D.twitch);const t0=s.corpse.twitches;w.tick(1/60,1);assert.equal(s.corpse.twitches,t0,'the spasms die out');assert(s.root.visible,'the wreck stays a while');
 w.tick(1/60,D.lie+D.sink);assert(!s.root.visible&&removed.includes(wrecks[0].body)&&removed.includes(wrecks[1].body),'sinks away and its smoke stops');
 s.reset();assert(!s.corpse&&s.model.glow.visible);
 // Reset mid-smoke stops the smoke.
 s.spawn();w.tick(1/60,.2);s.damage.hurt(s.combatUnit,1e6,s.aimPoint(),'hull');s.destroy();w.tick(1/60,D.smokeAt+.2);assert.equal(wrecks.length,4);s.reset();assert(removed.includes(wrecks[2].body)&&removed.includes(wrecks[3].body));}
// Pack: three Skitters keep apart while surrounding a hero; head shots hurt more.
{const w=make({count:3,hero:V(0,0,0),spawn:{x:-12,y:0,z:-12}});w.tick(1/60,4);const p=w.skitters.map(s=>s.root.position);
 for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)assert(Math.hypot(p[i].x-p[j].x,p[i].z-p[j].z)>C.separation*.7,'pack spacing');
 const s=w.s;assert.equal(s.modifyDamage(10,s.aimPoint(),'head'),10*C.headMultiplier);assert.equal(s.modifyDamage(10,s.aimPoint(),'hull'),10);s.sync();assert.deepEqual(s.combatUnit.shapes.map(x=>x.part),['hull','head']);}
// Posing: a raised front slot rears its leg; claws open; the death curl folds the legs over the body.
{const w=make();const s=w.s;w.tick(1/60,.5);const M=s.model,a=M.legs[0].members[0],b=M.legs[1].members[0],root=s.root;
 const feet=M.legs.map(l=>root.localToWorld(M.footLocal(l)));feet[0].y+=2.3;M.pose({feet,bodyOffset:[0,.55,0],claws:[.9,0,0,.9]});
 const y=n=>n.getWorldPosition(new THREE.Vector3()).y;assert(y(a.ankle)>y(b.ankle)+1.5,'the front leg rears');
 assert(Math.abs(a.claws[0].quaternion.angleTo(a.claws[1].quaternion)-.99)<.02,'blades splay');
 M.pose({feet:M.legs.map(l=>root.localToWorld(M.footLocal(l))),bodyOffset:[0,.55-.95,0],curl:1});const top=y(M.body);assert(M.members.every(g=>y(g.ankle)>top-.2),'legs curl over the body');}
console.log('PASS Skitter: rig/budget',JSON.stringify(stats),'| street strike, roof climb+mantle+strike, leap after the hero at 30/60/120Hz | climbs over buildings | telegraphed pounce | 2x leap and pounce reach and speed | wall stun hold | falls when the roof goes | wall death drop, fade, reset | pack spacing, head shots');
