import assert from 'node:assert/strict';
globalThis.document={getElementById:()=>null};
globalThis.__MISSION2_FULL_BADLANDS=true; // the test keeps covering the full badlands design
const THREE=await import('../dist/vendor/three.module.js');
const {MISSION2_MAP,MISSION2_HERO_START,MISSION2_ALLY_Z,MISSION2_CITY_EDGE,mission2CityBuildings,mission2Solids,MISSION2_VALLEY,addMission2Sections,RAMP_DEGREES}=await import('../dist/mission2-map.js');
const {BADLANDS_RAMPS}=await import('../dist/mission2-badlands.js');
const {Mission2Battle,MISSION2,Mission2Intro}=await import('../dist/mission2-battle.js');
// Map: a badlands of stratified sandstone formations, off the road and away from the start, all inside the board.
{const turned=s=>Math.abs(Math.sin(s.yaw||0))>.7,solids=mission2Solids().filter(s=>!s.border).map(s=>turned(s)?{...s,sx:s.sz,sz:s.sx}:s),strata=solids.filter(s=>!s.cap&&!s.ramp&&!s.filler);
 for(const s of solids){assert.ok(Math.abs(s.x)-s.sx/2>11||s.z>-46,'features stay off the approach road');assert.ok(Math.hypot(s.x-MISSION2_HERO_START.x,s.z-MISSION2_HERO_START.z)>20,'clear of the hero start');
  assert.ok(s.x-s.sx/2>=MISSION2_MAP.minX-.01&&s.x+s.sx/2<=MISSION2_MAP.maxX+.01&&s.z-s.sz/2>=MISSION2_MAP.minZ-.01&&s.z+s.sz/2<-60,'inside the map');assert.ok(s.y-s.sy/2>-.6||s.ramp,'resting on the desert floor');}
 assert.ok(solids.length<=420,'a bounded number of physics sections ('+solids.length+')');
 const top=s=>s.y+s.sy/2;
 // Monumental scale and variety: ridges well over 100 m, flat-topped buttes, mid-height mesas and low outcrops.
 assert.ok(strata.some(s=>top(s)>=140),'ridges rise well over 100 m');
 const heights=[...new Set(strata.map(s=>Math.round(top(s)/10)))].sort((a,b)=>a-b);assert.ok(heights.length>=10,'a wide spread of formation heights');
 assert.ok(strata.filter(s=>top(s)>=60&&s.sx<=26&&s.sz<=26).length>=8,'tall flat-topped buttes');
 assert.ok(solids.filter(s=>s.cap||s.capless).length>=strata.length-2,'every stratum ends in a flat cap');
 assert.ok(solids.filter(s=>s.type==='wall'&&s.sy>=8).length>=60,'cliff faces to wall-run');
 assert.ok(new Set(solids.map(s=>s.tone)).size===3,'red, orange and tan sandstone');
 // Arches: a pier pair with a lintel above a clear opening (run under, wall-run the piers, land on the lintel).
 assert.ok(strata.filter(s=>s.y-s.sy/2>=30&&s.sx>=40).length>=1,'a great arch lintel stands clear of the ground');
 // Rock bridges: spans with open ground beneath them.
 assert.ok(solids.filter(s=>!s.cap&&s.y-s.sy/2>=10&&s.sy<=5&&s.sx>=14).length>=2,'rock bridges with a passage under them');}
// Ramps are gone: no tilted slabs or ramp wedges remain in the map.
assert.equal(BADLANDS_RAMPS.length,0);assert.ok(!mission2Solids().some(s=>s.ramp||s.pitch),'no ramp slabs');
// The fleet's lanes stay open: nothing taller than a ship can climb over (cruise 46 + 10) stands in a lane between its start and its engage line.
{const {MISSION2}=await import('../dist/mission2-battle.js');
 for(const [x,z0,z1] of MISSION2.ships){const blockers=mission2Solids().filter(s=>!s.cap&&!s.ramp&&s.y+s.sy/2>56&&Math.abs(s.x-x)<s.sx/2+14&&s.z+s.sz/2>z0&&s.z-s.sz/2<z1);
  const valley=x>MISSION2_VALLEY.minX&&x<MISSION2_VALLEY.maxX;assert.equal(blockers.length,0,'lane x='+x+' is clear of tall formations'+(blockers[0]?' ('+blockers[0].x.toFixed(0)+','+blockers[0].z.toFixed(0)+')':''));}}
// City edge: only blocks south of the edge stay; the player and the soldiers start right on it.
{const kept=mission2CityBuildings([{x:0,z:-36},{x:-27,z:-84},{x:60,z:-60},{x:36,z:-12},{x:-60,z:12}]);
 assert.deepEqual(kept.map(b=>b.z),[-36,-12],'only city blocks behind the edge');
 assert.ok(MISSION2_HERO_START.z<MISSION2_CITY_EDGE&&MISSION2_CITY_EDGE-MISSION2_HERO_START.z<15,'player starts on the edge');
 assert.ok(MISSION2_ALLY_Z<MISSION2_CITY_EDGE&&MISSION2_CITY_EDGE-MISSION2_ALLY_Z<8,'soldiers line the edge');}
// The fleet is spread wide across the front.
{const xs=MISSION2.ships.map(s=>s[0]).sort((a,b)=>a-b);assert.ok(xs[3]-xs[0]>=240&&xs.every((x,i)=>!i||x-xs[i-1]>=70),'ships well spread');
 // One ship flies down the mountain valley: its lane sits inside the valley floor, walled by mountains far taller than the Dreadnoughts' cruise altitude.
 {const V=MISSION2_VALLEY,lane=MISSION2.ships.find(s=>s[0]>V.minX&&s[0]<V.maxX);assert.ok(lane&&lane[1]<=V.minZ+10&&lane[2]<=V.maxZ,'a ship flies down the valley');
  assert.ok(lane[0]-V.minX>=25&&V.maxX-lane[0]>=25,'hull clears both valley walls');
  const walls=mission2Solids().filter(s=>s.z>V.minZ&&s.z<V.maxZ&&(s.x+s.sx/2<=V.minX+.01||s.x-s.sx/2>=V.maxX-.01));
  const top=side=>Math.max(0,...walls.filter(s=>side<0?s.x<V.minX:s.x>V.maxX).map(s=>s.y+s.sy/2));assert.ok(top(-1)>=100&&top(1)>=100,'valley walls tower over the fleet cruise height (46 m)');}
 assert.ok(MISSION2.ships.every(s=>MISSION2_HERO_START.z-s[1]>=320&&Math.abs(s[0])<MISSION2_MAP.maxX-15),'the fleet starts far out, inside the board');
 assert.ok(MISSION2.intro.turnAt<3,'camera pans to the fleet right after the opening line');}
// Fleet flow with stand-in ships.
const fake=()=>({root:new THREE.Object3D(),vel:new THREE.Vector3(),config:{move:{}},ship:{setThrust(){},update(){}},mode:'inactive',combatUnit:null,reset(){this.mode='inactive';},stationHeight:()=>46,
 spawn(){this.mode='active';this.combatUnit={alive:true,health:MISSION2.health,maxHealth:MISSION2.health};},update(){},destroy(){this.mode='dying';}});
let completed=0,reported=0,lines=[];
const battle=new Mission2Battle(new THREE.Scene(),{units:[]},{onMissionComplete:()=>completed++,onMissionReport:()=>reported++});
assert.deepEqual([battle.bunker.root.position.x,battle.bunker.root.position.z],[MISSION2.bunker.x,MISSION2.bunker.z],'evacuation bunker stands on the city side');
for(const color of ['#c5dbec','#192437','#30244d','#7e9cb8'])assert(battle.bunker.root.children.some(o=>o.material?.color?.equals(new THREE.Color(color))),'bunker uses the Mission 4 rocket palette '+color);
assert.equal(MISSION2.missile.first,10,'the first heavy missile keeps its 10-second trigger');assert.equal(MISSION2.missile.prep,5,'the heavy missile spends five seconds preparing in its opened bay');assert.equal(MISSION2.missile.interval,60,'heavy missile preparation repeats on the doubled 60-second cadence');
battle.ships=MISSION2.ships.map(spot=>{
 const ship=fake(),group=new THREE.Group();group.scale.setScalar(3.2);ship.root.add(group);
 Object.assign(ship.ship,{scale:3.2,hangar:{group},setMissileBay(k){this.missileBay=k;}});
 return {ship,spot,engaged:false};
});battle.showDialogue=t=>lines.push(t);battle.intro.onLine=t=>lines.push(t);
battle.reset();battle.random=()=>0; // deterministic: the first eligible ship launches
assert.equal(battle.phase,'waiting');assert.ok(battle.ships.every(s=>!s.ship.root.visible));
{const base=new THREE.Vector3(),direction=new THREE.Vector3(0,0,1),mesh=new THREE.Group();mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction);
 const missile={id:'mission2-bunker-missile-qa',alive:true,health:420,position:base,previous:base.clone(),direction,mesh,radius:1.05,materials:[],hitFlash:0};battle.missiles.push(missile);
 const hit=battle.traceMissile(new THREE.Vector3(-5,0,7),new THREE.Vector3(5,0,7));assert.equal(hit?.missile,missile,'the long missile hitbox covers the warhead, not only its tail');
 assert.equal(battle.hurtMissile(missile,100),100);assert.equal(missile.health,320);assert(missile.hitFlash>0,'damage triggers a visible hit flash');battle.missiles.length=0;}
assert.ok(battle.start('volt',null));assert.equal(battle.ships.length,4);assert.ok(battle.ships.every(s=>s.ship.root.visible),'four ships appear');assert.ok(battle.intro.active);
const step=(sec)=>{for(let i=0;i<sec*30;i++)battle.update(1/30,0);};
step(1);assert.equal(lines[0].text,"We can't let them destroy the bunker! There are civilians inside!",'the soldiers speak first');
const z0=battle.ships[0].ship.root.position.z;step(3);assert.ok(battle.ships[0].ship.root.position.z>z0,'the fleet approaches the city');
const bunkerPose=battle.intro.pose(0),early=battle.intro.pose(2.5),late=battle.intro.pose(MISSION2.intro.seconds-.1);
assert.equal(bunkerPose.look.z,MISSION2.bunker.z,'opens looking at the evacuation bunker');assert.ok(early.look.z>-80,'moves across the soldiers at the city edge');assert.ok(late.look.z<-240&&late.look.y>20&&late.eye.z<early.eye.z-40,'turns to the fleet in the sky');
step(MISSION2.intro.seconds);assert.ok(!battle.intro.active);assert.deepEqual(lines.slice(0,3).map(line=>line.text),["We can't let them destroy the bunker! There are civilians inside!",'But what about—','Focus, soldier!']);
step(.2);assert.ok(battle.ships.every(s=>s.engaged&&s.ship.mode==='active'&&!s.arrived&&!s.ship.hold&&s.ship.scriptedFlight),'damageable once the cinematic ends, on the scripted approach but targeting and firing normally');assert.ok(MISSION2.cruiseSpeed<=6,'slow approach');
{const hp=battle.bunker.health;assert.ok(battle.preparing&&battle.preparing.time>2.5,'first heavy missile has begun preparing on its original schedule');
 assert.equal(lines.filter(line=>line.text==="The Shield is holding! Their weapons can't damage it!").length,1,'soldiers react once as the dreadnoughts first shoot the shield');
 assert.ok(!lines.some(line=>line.text==='That missile is huge! That thing can damage the shield for sure!'),'missile warning waits until launch, not preparation');
 const {ship,mesh}=battle.preparing;
 assert.equal(mesh.parent,ship.ship.hangar.group);
 assert.equal(ship.ship.missileBay,1);
 assert(mesh.visible&&!mesh.userData.halo.visible);
 step(2.2);assert.ok(battle.preparing,'large missile is still preparing before it launches');
 assert.ok(!lines.some(line=>line.text==='That missile is huge! That thing can damage the shield for sure!'),'launch warning has not played before launch');
 step(.2);assert.ok(battle.missiles.length>0,'large missile has launched');assert.ok(lines.some(line=>line.text==='That missile is huge! That thing can damage the shield for sure!'),'soldiers warn after the first large missile launches');
 assert.equal(battle.bunker.health,hp,'nothing damages the bunker before a heavy missile arrives');
 const {MissionDialogue}=await import('../dist/mission-dialogue.js');assert.equal(MissionDialogue.line('m2.missile.first').text,'That missile is huge! That thing can damage the shield for sure!');
 const launched=battle.missiles[0],entry=launched.materials.find(material=>material.material.color);
 assert(entry,'heavy missile has a colored hull material');const undamaged=entry.material.color.clone();
 {// The planned route flies over high ground instead of diving through it.
  const was=battle.options.groundHeight;battle.options.groundHeight=(x,z)=>(Math.abs(x)<30&&z<-100&&z>-300)?60:0;
  const probe={position:launched.position.clone(),route:null};probe.position.set(0,90,-440);battle.planMissileFlight(probe);
  const low=probe.route.filter((p,i)=>i<probe.route.length-1&&p.y<battle.missileFloor(p.x,p.z)-1e-6);assert.equal(low.length,0,'no route point below the terrain floor');
  battle.options.groundHeight=was;}
 assert.equal(battle.hurtMissile(launched,1),1);battle.updateMissiles(1/60);
 assert(entry.material.color.r>undamaged.r&&entry.material.color.g<undamaged.g&&entry.material.color.b<undamaged.b,'damaged heavy missile flashes red');
 assert.equal(launched.mesh,mesh);
 const releaseY=launched.position.y;
 battle.updateMissiles(.28);
 assert(launched.falling&&launched.position.y<releaseY&&!mesh.userData.flames[0].visible);
 assert(!launched.smokeCarry);
 battle.updateMissiles(.45);
 assert(!launched.falling&&mesh.userData.halo.visible&&mesh.userData.flames.every(f=>f.visible));
 assert(launched.position.y<releaseY-4);
 const terrain=mission2Solids();let checkedFrames=0;
 for(;checkedFrames<1200&&launched.alive;checkedFrames++){
  for(const s of terrain){const c=Math.cos(s.yaw||0),si=Math.sin(s.yaw||0),hx=Math.abs(c)*s.sx/2+Math.abs(si)*s.sz/2+6,hz=Math.abs(si)*s.sx/2+Math.abs(c)*s.sz/2+6;
   const overlaps=Math.abs(launched.position.x-s.x)<hx&&Math.abs(launched.position.z-s.z)<hz&&launched.position.y-launched.radius<s.y+s.sy/2&&launched.position.y+launched.radius>s.y-s.sy/2;
   assert.ok(!overlaps,'guided missile stays clear of the desert terrain');}
  battle.updateMissiles(1/30);
 }
 assert.ok(checkedFrames<1200&&!launched.alive,'guided missile reaches the bunker shield without crossing terrain');
 const shieldHealth=battle.bunker.health,impactStart=battle.bunker.root.position.clone().add(new THREE.Vector3(0,3.5,20));let impactPoint=null;
 battle.options.onMissileDestroyed=point=>{impactPoint=point.clone();};launched.position.copy(impactStart);launched.previous.copy(impactStart);launched.direction.set(0,0,-1);launched.shieldHit=false;launched.alive=true;launched.age=1;launched.scale=1;
 battle.updateMissiles(1);assert.equal(launched.alive,false,'the missile detonates when it reaches the shield');
 assert(impactPoint&&impactPoint.distanceTo(battle.bunker.root.position)>10,'the missile explosion is at the shield surface, not the bunker');
 assert.equal(battle.bunker.health,shieldHealth-1800,'the shield absorbs the missile impact damage');assert(battle.bunker.shield.hitPulse>0,'the shield shows the heavy impact');}
step(60);assert.ok(battle.ships.every(s=>s.engaged&&s.ship.mode==='active'),'every ship engages at its line');assert.equal(battle.fleetHud().remaining,4);
{const r=lines.findIndex(l=>/in range/.test(l.text)),t=lines.findIndex(l=>/Target the dreadnought weapons/.test(l.text));assert.ok(r>=0&&t>r&&lines.filter(l=>/Target the dreadnought weapons/.test(l.text)).length===1,'the weapons tip follows the in-range line once');assert.equal(MISSION2.tipDelay,8);}
for(const s of battle.ships.slice(0,3))battle.disable(s.ship.combatUnit);step(1);assert.equal(completed,0);assert.equal(battle.fleetHud().remaining,1);
// A Bruiser still alive after the fleet falls: the mission waits, says so once, and ends when it is dead.
const straggler={spawned:true,dead:false,combatUnit:{alive:true},update(){},reset(){},destroy(){this.combatUnit.alive=false;this.dead=true;}};battle.carrierDrones.push(straggler);
battle.disable(battle.ships[3].ship.combatUnit);step(1);assert.equal(completed,0,'not won while an enemy remains');step(3);assert.equal(battle.enemiesLeft(),1);
straggler.combatUnit.alive=false;step(1);assert.equal(completed,1,'won when all four are down and the stragglers are dead');step(MISSION2.reportDelay+1);assert.equal(reported,1);
// No rock structure stands on the highway (x = 0, 22 m wide with pavement), on the board or in the backdrop beyond it.
{const {mission2Solids,MISSION2_MAP}=await import('../dist/mission2-map.js');const {backdropLayout}=await import('../dist/map-backdrop.js');
 const onRoad=(x,w)=>Math.abs(x)-w/2<11;
 assert.equal(mission2Solids().filter(s=>!s.border&&s.z<-46&&onRoad(s.x,Math.abs(Math.sin(s.yaw||0))>.7?s.sz:s.sx)).length,0,'no desert structure on the highway');
 assert.equal(backdropLayout('outskirts',MISSION2_MAP,{roadX:0}).blocks.filter(b=>b.shape!=='tower'&&b.z<MISSION2_MAP.minZ&&onRoad(b.x,b.w)).length,0,'no backdrop rock on the highway');}
// Enter skips the camera intro while the scheduled story dialogue keeps its own timing.
{const {Mission2Intro}=await import('../dist/mission2-battle.js');const lines=[];const intro=new Mission2Intro({getFleetCenter:()=>({clone:()=>({add:()=>({})})}),onLine:t=>lines.push(t)});
 intro.start();assert(intro.active);assert.equal(intro.skip(),true);assert.equal(intro.active,false,'skip ends the intro');assert.equal(lines.length,0,'skip does not inject extra dialogue');assert.equal(intro.skip(),false,'nothing to skip afterwards');}
console.log('PASS Mission 2: open map with spires and flat rocks, soldiers line then fleet reveal, four Dreadnoughts approach and engage, win on all four down');
{const b=mission2Solids().filter(s=>s.border&&!s.cap),M=MISSION2_MAP;
 assert.ok(b.length>20,'border wall built');
 const cover=(x,z)=>b.some(s=>Math.abs(x-s.x)<=s.sx/2&&Math.abs(z-s.z)<=s.sz/2);
 for(let z=M.minZ;z<=MISSION2_CITY_EDGE;z+=3){assert.ok(cover(M.minX-1,z),'west rock wall at z='+z);assert.ok(cover(M.maxX+1,z),'east rock wall at z='+z);}
 for(let x=M.minX;x<=M.maxX;x+=3)if(Math.abs(x)>13)assert.ok(cover(x,M.minZ-1),'north rock wall at x='+x);
 {const top=s=>s.y+s.sy/2,hi=Math.max(...b.map(top));assert.ok(hi<=45&&hi>=30,'outcrops are low and ragged, not a tall fence (highest '+hi.toFixed(0)+' m)');assert.ok(new Set(b.map(s=>Math.round(top(s)))).size>20,'skyline varies');}
 {const {mission2MovementBounds}=await import('../dist/mission2-map.js');const Bd=mission2MovementBounds();assert.ok(!b.some(s=>Math.min(s.x+s.sx/2,Bd.maxX)-Math.max(s.x-s.sx/2,Bd.minX)>.02&&Math.min(s.z+s.sz/2,Bd.maxZ)-Math.max(s.z-s.sz/2,Bd.minZ)>.02),'rock stays outside the playable area');}
 console.log('border wall PASS');}

const BOOST=process.env.BOOST!=='0';{const {DestructionWorld}=await import('../dist/destruction.js');const {RunnerMotion}=await import('../dist/runner-motion.js');const {mission2MovementBounds}=await import('../dist/mission2-map.js');
 const world=new DestructionWorld();addMission2Sections(world);const B=mission2MovementBounds();
 for(const [name,from,yaw,vx] of [['west',{x:-120,z:-200},-Math.PI/2],['east',{x:120,z:-200},Math.PI/2],['north',{x:150,z:-380},Math.PI]])for(const dt of [1/30,1/60]){
  const m=new RunnerMotion();m.bounds=B;m.reset({x:from.x,y:.08,z:from.z});m.yaw=yaw;let peak=0;
  for(let i=0;i<Math.ceil(9/dt);i++){m.step({forward:1,boost:BOOST,player:true},dt,world.chunks);peak=Math.max(peak,m.position.y);}
  assert.ok(peak>17,'Volt boost-runs up and over the '+name+' rock wall (peak '+peak.toFixed(1)+') at dt '+dt.toFixed(3));}
 console.log('border wall climbable PASS');}
{const {RunnerMotion}=await import('../dist/runner-motion.js');const {DestructionWorld}=await import('../dist/destruction.js');
 // Wall-run a plain two-level box tower: at the lip the view glides instead of popping and the climb speed carries over.
 const world=new DestructionWorld();
 world.addChunk({type:'wall',building:'T',floor:0,x:0,y:10,z:-100,yaw:0,size:[20,20,20],scale:[1,1,1],tint:'#fff',indestructible:true});
 world.addChunk({type:'slab',building:'T',floor:0,x:0,y:20.25,z:-100,yaw:0,size:[20,.5,20],scale:[1,1,1],tint:'#fff',indestructible:true});
 const m=new RunnerMotion();m.bounds={minX:-190,maxX:190,minZ:-480,maxZ:20};m.reset({x:0,y:.08,z:-70});m.yaw=Math.PI;
 let crest=null;
 for(let i=0;i<60*8&&!crest;i++){const before={...m.position},roofs=m.roofs;m.step({forward:1,boost:true,player:true},1/60,world.chunks);
  if(m.roofs>roofs){crest={before,after:{...m.position}};const g=m.glideOffset();const pop=Math.hypot(crest.after.x-before.x,crest.after.y-before.y,crest.after.z-before.z);
   assert.ok(pop>.5,'the crest relocates the body ('+pop.toFixed(2)+' m)');assert.ok(Math.hypot(before.x-(crest.after.x+g.x),before.y-(crest.after.y+g.y),before.z-(crest.after.z+g.z))<1.5,'the rendered position starts where he was');
   assert.ok(Math.hypot(m.velocity.x,m.velocity.z)>=7,'climb speed carries forward over the lip');
   for(let j=0;j<30;j++)m.step({forward:1,boost:true,player:true},1/60,world.chunks);
   const g2=m.glideOffset();assert.ok(Math.hypot(g2.x,g2.y,g2.z)<1e-6&&!m.glide,'the glide has ended after 0.3 s');}}
 assert.ok(crest,'Volt wall-runs over the lip of a box tower');console.log('crest glide PASS');}
 // Regression: a boosted air-caught (sticky) grab climbs the whole stratified valley face through every layer seam (each layer is its own section).
 {const {DestructionWorld}=await import('../dist/destruction.js');const {RunnerMotion}=await import('../dist/runner-motion.js');const world=new DestructionWorld();addMission2Sections(world);const B={minX:-176,maxX:176,minZ:-466,maxZ:6};let maxY=0,regrabs=0,last='';
  const m=new RunnerMotion();m.bounds=B;m.reset({x:-119.5,y:5,z:-300});m.mode='air';m.velocity={x:0,y:-12,z:0};m.support=null;m.airTime=.5;m.yaw=-Math.PI/2;
  for(let i=0;i<60*6;i++){m.step({forward:1,boost:true,player:true},1/60,world.chunks);maxY=Math.max(maxY,m.position.y);if(last==='wall'&&m.mode!=='wall'&&!regrabs)regrabs=m.position.y;last=m.mode;}
  assert.ok(maxY>95&&regrabs>95,'sticky wall run crosses the layer seams without dropping off (first release at '+regrabs.toFixed(0)+' m, top '+maxY.toFixed(0)+' m)');console.log('valley seams PASS');}

// The simple set currently in use: a few large flat-topped formations, off the road and clear of the start.
{delete globalThis.__MISSION2_FULL_BADLANDS;const {MISSION2}=await import('../dist/mission2-battle.js');const {BADLANDS_SIMPLE}=await import('../dist/mission2-badlands.js');
 assert.ok(BADLANDS_SIMPLE.length>0&&BADLANDS_SIMPLE.length<=80,'a few simple structures');
 for(const s of BADLANDS_SIMPLE){assert.ok(Math.abs(s.x)-s.sx/2>11,'off the road');assert.ok(s.y+s.sy/2<=72,'a bounded height');if(s.y+s.sy/2>56)assert.ok(!MISSION2.ships.some(([x,z0,z1])=>Math.abs(s.x-x)<s.sx/2+14&&s.z+s.sz/2>z0&&s.z-s.sz/2<z1),'a tall tower stands clear of every ship lane');}
 console.log('simple structures PASS');}
