import assert from 'node:assert/strict';
globalThis.document={getElementById:()=>null};
const THREE=await import('../dist/vendor/three.module.js');
const {MISSION2_MAP,MISSION2_HERO_START,MISSION2_ALLY_Z,MISSION2_CITY_EDGE,mission2CityBuildings,mission2Solids,MISSION2_VALLEY,addMission2Sections,RAMP_DEGREES}=await import('../dist/mission2-map.js');
const {BADLANDS_RAMPS}=await import('../dist/mission2-badlands.js');
const {Mission2Battle,MISSION2,Mission2Intro}=await import('../dist/mission2-battle.js');
// Map: a badlands of stratified sandstone formations, off the road and away from the start, all inside the board.
{const turned=s=>Math.abs(Math.sin(s.yaw||0))>.7,solids=mission2Solids().filter(s=>!s.border).map(s=>turned(s)?{...s,sx:s.sz,sz:s.sx}:s),strata=solids.filter(s=>!s.cap&&!s.ramp&&!s.filler);
 for(const s of solids){assert.ok(Math.abs(s.x)-s.sx/2>11||s.z>-46,'features stay off the approach road');assert.ok(Math.hypot(s.x-MISSION2_HERO_START.x,s.z-MISSION2_HERO_START.z)>20,'clear of the hero start');
  assert.ok(s.x-s.sx/2>=MISSION2_MAP.minX-.01&&s.x+s.sx/2<=MISSION2_MAP.maxX+.01&&s.z-s.sz/2>=MISSION2_MAP.minZ-.01&&s.z+s.sz/2<-60,'inside the map');assert.ok(s.y-s.sy/2>-.6||s.ramp,'resting on the desert floor');}
 assert.ok(solids.length<=560,'a bounded number of physics sections ('+solids.length+')');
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
// Ramps: every climb is a run, not a jump (20 degrees), starts on the ground or the terrace below, and ends flush with the level it serves.
assert.ok(BADLANDS_RAMPS.length>=7&&RAMP_DEGREES<=22,'ramps are walkable');
// Walk every ramp with the real hero motion (and the real physics sections) at several frame rates, with and without boost.
{const {DestructionWorld}=await import('../dist/destruction.js');const {RunnerMotion}=await import('../dist/runner-motion.js');
 const world=new DestructionWorld();addMission2Sections(world);
 for(const r of BADLANDS_RAMPS)for(const dt of [1/30,1/60]){for(const boost of [false,true]){
  const f=r.foot,cx=(f.minX+f.maxX)/2,cz=(f.minZ+f.maxZ)/2,dir={S:[0,-1],N:[0,1],E:[-1,0],W:[1,0]}[r.side],start={x:cx-dir[0]*(f.maxX-f.minX>f.maxZ-f.minZ?0:0),z:cz};
  const alongX=r.side==='S'||r.side==='N',len=r.length,from={x:alongX?cx:r.side==='E'?f.maxX+6:f.minX-6,y:r.yBottom+.08,z:alongX?(r.side==='S'?f.maxZ+6:f.minZ-6):cz};
  const m=new RunnerMotion();m.bounds={minX:-190,maxX:190,minZ:-480,maxZ:20};m.reset(from);m.yaw=Math.atan2(dir[0],dir[1]);
  for(let i=0;i<Math.ceil((len+40)/(boost?46:14)/dt);i++)m.step({forward:1,boost,player:true},dt,world.chunks);
  assert.ok(m.position.y>=r.yTop-.7,'a hero runs up the '+r.side+' ramp (rise '+r.yTop.toFixed(0)+') at dt '+dt.toFixed(3)+(boost?' boosted':'')+' and reaches y '+m.position.y.toFixed(1));}}
}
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
const fake=()=>({root:new THREE.Object3D(),ship:{setThrust(){},update(){}},mode:'inactive',combatUnit:null,reset(){this.mode='inactive';},stationHeight:()=>46,
 spawn(){this.mode='active';this.combatUnit={health:MISSION2.health,maxHealth:MISSION2.health};},update(){},destroy(){this.mode='dying';}});
let completed=0,reported=0,lines=[];
const battle=new Mission2Battle(new THREE.Scene(),{units:[]},{onMissionComplete:()=>completed++,onMissionReport:()=>reported++});
battle.ships=MISSION2.ships.map(spot=>({ship:fake(),spot,engaged:false}));battle.showDialogue=t=>lines.push(t);battle.intro.onLine=t=>lines.push(t);
battle.reset();assert.equal(battle.phase,'waiting');assert.ok(battle.ships.every(s=>!s.ship.root.visible));
assert.ok(battle.start('volt',null));assert.equal(battle.ships.length,4);assert.ok(battle.ships.every(s=>s.ship.root.visible),'four ships appear');assert.ok(battle.intro.active);
const step=(sec)=>{for(let i=0;i<sec*30;i++)battle.update(1/30,0);};
step(1);assert.equal(lines[0],MISSION2.openingLine,'the soldiers speak first');
const z0=battle.ships[0].ship.root.position.z;step(3);assert.ok(battle.ships[0].ship.root.position.z>z0,'the fleet approaches the city');
const early=battle.intro.pose(1),late=battle.intro.pose(MISSION2.intro.seconds-.1);
assert.ok(early.look.z>-80,'opens on the soldiers at the city edge');assert.ok(late.look.z<-240&&late.look.y>20&&late.eye.z<early.eye.z-40,'turns to the fleet in the sky');
step(MISSION2.intro.seconds);assert.ok(!battle.intro.active);assert.ok(lines.includes(MISSION2.revealLine));
step(.2);assert.ok(battle.ships.every(s=>s.engaged&&s.ship.mode==='active'&&!s.arrived&&s.ship.hold),'damageable once the cinematic ends, still flying the scripted approach');assert.ok(MISSION2.cruiseSpeed<=6,'slow approach');
step(60);assert.ok(battle.ships.every(s=>s.engaged&&s.ship.mode==='active'),'every ship engages at its line');assert.equal(battle.fleetHud().remaining,4);
{const r=lines.findIndex(l=>/in range/.test(l)),t=lines.indexOf(MISSION2.tipLine);assert.ok(r>=0&&t>r&&lines.filter(l=>l===MISSION2.tipLine).length===1,'the weapons tip follows the in-range line once');assert.equal(MISSION2.tipDelay,8);}
for(const s of battle.ships.slice(0,3))battle.disable(s.ship.combatUnit);step(1);assert.equal(completed,0);assert.equal(battle.fleetHud().remaining,1);
// A Bruiser still alive after the fleet falls: the mission waits, says so once, and ends when it is dead.
const straggler={spawned:true,dead:false,combatUnit:{alive:true},update(){},reset(){},destroy(){this.combatUnit.alive=false;this.dead=true;}};battle.carrierDrones.push(straggler);
battle.disable(battle.ships[3].ship.combatUnit);step(1);assert.equal(completed,0,'not won while an enemy remains');step(3);assert.equal(lines.filter(l=>l===MISSION2.mopUpLine).length,1,'"Defeat remaining enemies!" shown once');assert.equal(battle.enemiesLeft(),1);
straggler.combatUnit.alive=false;step(1);assert.equal(completed,1,'won when all four are down and the stragglers are dead');step(MISSION2.reportDelay+1);assert.equal(reported,1);
// No rock structure stands on the highway (x = 0, 22 m wide with pavement), on the board or in the backdrop beyond it.
{const {mission2Solids,MISSION2_MAP}=await import('../dist/mission2-map.js');const {backdropLayout}=await import('../dist/map-backdrop.js');
 const onRoad=(x,w)=>Math.abs(x)-w/2<11;
 assert.equal(mission2Solids().filter(s=>!s.border&&s.z<-46&&onRoad(s.x,Math.abs(Math.sin(s.yaw||0))>.7?s.sz:s.sx)).length,0,'no desert structure on the highway');
 assert.equal(backdropLayout('outskirts',MISSION2_MAP,{roadX:0}).blocks.filter(b=>b.shape!=='tower'&&b.z<MISSION2_MAP.minZ&&onRoad(b.x,b.w)).length,0,'no backdrop rock on the highway');}
// Enter skips the fleet-reveal intro (skip() is what the Enter key calls) and still delivers the reveal line.
{const {Mission2Intro}=await import('../dist/mission2-battle.js');const lines=[];const intro=new Mission2Intro({getFleetCenter:()=>({clone:()=>({add:()=>({})})}),onLine:t=>lines.push(t)});
 intro.start();assert(intro.active);assert.equal(intro.skip(),true);assert.equal(intro.active,false,'skip ends the intro');assert.equal(lines.length,1,'the reveal line is still spoken');assert.equal(intro.skip(),false,'nothing to skip afterwards');}
console.log('PASS Mission 2: open map with spires and flat rocks, soldiers line then fleet reveal, four Dreadnoughts approach and engage, win on all four down');
{const b=mission2Solids().filter(s=>s.border&&!s.cap),M=MISSION2_MAP;
 assert.ok(b.length>20,'border wall built');
 const cover=(x,z)=>b.some(s=>Math.abs(x-s.x)<=s.sx/2&&Math.abs(z-s.z)<=s.sz/2);
 for(let z=M.minZ;z<=MISSION2_CITY_EDGE;z+=3){assert.ok(cover(M.minX-1,z),'west rock wall at z='+z);assert.ok(cover(M.maxX+1,z),'east rock wall at z='+z);}
 for(let x=M.minX;x<=M.maxX;x+=3)if(Math.abs(x)>13)assert.ok(cover(x,M.minZ-1),'north rock wall at x='+x);
 assert.ok(b.every(s=>s.sy>=69),'wall is tall');assert.ok(!b.some(s=>s.sx===20&&s.x<0&&s.x+s.sx/2>M.minX+4.01),'wall stays outside the playable area');
 console.log('border wall PASS');}

const BOOST=process.env.BOOST!=='0';{const {DestructionWorld}=await import('../dist/destruction.js');const {RunnerMotion}=await import('../dist/runner-motion.js');const {mission2MovementBounds}=await import('../dist/mission2-map.js');
 const world=new DestructionWorld();addMission2Sections(world);const B=mission2MovementBounds();
 for(const [name,from,yaw,vx] of [['west',{x:-120,z:-200},-Math.PI/2],['east',{x:120,z:-200},Math.PI/2],['north',{x:150,z:-380},Math.PI]])for(const dt of [1/30,1/60]){
  const m=new RunnerMotion();m.bounds=B;m.reset({x:from.x,y:.08,z:from.z});m.yaw=yaw;let peak=0;
  for(let i=0;i<Math.ceil(9/dt);i++){m.step({forward:1,boost:BOOST,player:true},dt,world.chunks);peak=Math.max(peak,m.position.y);}
  assert.ok(peak>40,'Volt boost-runs up the '+name+' rock wall (peak '+peak.toFixed(1)+') at dt '+dt.toFixed(3));}
 console.log('border wall climbable PASS');}
{const {DestructionWorld}=await import('../dist/destruction.js');const {RunnerMotion}=await import('../dist/runner-motion.js');const {SLOPE_DEGREES}=await import('../dist/mission2-badlands.js');
 const slopes=mission2Solids().filter(s=>s.slope&&s.type==='slab');assert.ok(slopes.length>20,'terraces have slopes ('+slopes.length+')');
 assert.ok(slopes.every(s=>Math.abs(s.pitch-SLOPE_DEGREES*Math.PI/180)<1e-9),'every terrace slope is 45 degrees');
 const world=new DestructionWorld();addMission2Sections(world);let climbed=0,tried=0;
 for(const s of slopes.filter(s=>s.sx>6).slice(0,12)){const dir=Math.abs(Math.sin(s.yaw))>.7?{x:Math.sign(Math.sin(s.yaw)),z:0}:{x:0,z:Math.sign(Math.cos(s.yaw))},half=s.sz/2*Math.cos(s.pitch),rise=s.sz*Math.sin(s.pitch)-1;
  const foot=s.y-s.sz/2*Math.sin(s.pitch),from={x:s.x+dir.x*(half-.6),z:s.z+dir.z*(half-.6)};
  const m=new RunnerMotion();m.bounds={minX:-190,maxX:190,minZ:-480,maxZ:20};m.reset({x:from.x,y:foot+.7,z:from.z});m.yaw=Math.atan2(-dir.x,-dir.z);let peak=0;
  for(let i=0;i<60*3;i++){m.step({forward:1,boost:false,player:true},1/60,world.chunks);peak=Math.max(peak,m.position.y);}tried++;if(peak>=foot+rise*.8)climbed++;}
 assert.ok(climbed>=tried*.5,'Volt runs up 45-degree terrace slopes ('+climbed+'/'+tried+')');console.log('slopes PASS',climbed+'/'+tried);}
{const {LEGACY_TOWER}=await import('../dist/mission2-badlands.js');const L=mission2Solids().filter(s=>s.legacy);
 assert.equal(L.length,LEGACY_TOWER.levels.length*2,'old-design test tower present');assert.ok(L.every(s=>!s.pitch),'the old tower has only square steps (no slopes)');
 assert.ok(!mission2Solids().some(s=>s.slope&&Math.hypot(s.x-LEGACY_TOWER.x,s.z-LEGACY_TOWER.z)<20),'no slopes were added to the old tower');console.log('legacy tower PASS');}
{const {RunnerMotion}=await import('../dist/runner-motion.js');const {DestructionWorld}=await import('../dist/destruction.js');const {LEGACY_TOWER}=await import('../dist/mission2-badlands.js');
 const world=new DestructionWorld();addMission2Sections(world);
 // Wall-run the old tower's first face: at the lip the view glides instead of popping, and the climb speed carries over.
 const m=new RunnerMotion();m.bounds={minX:-190,maxX:190,minZ:-480,maxZ:20};m.reset({x:LEGACY_TOWER.x,y:.08,z:-70});m.yaw=Math.PI;
 let crest=null,prev=null,maxJump=0,maxRenderJump=0;
 for(let i=0;i<60*8&&!crest;i++){const before={...m.position},roofs=m.roofs;m.step({forward:1,boost:true,player:true},1/60,world.chunks);
  if(m.roofs>roofs){crest={before,after:{...m.position}};const g=m.glideOffset();const pop=Math.hypot(crest.after.x-before.x,crest.after.y-before.y,crest.after.z-before.z);
   assert.ok(pop>.5,'the crest relocates the body ('+pop.toFixed(2)+' m)');assert.ok(Math.hypot(before.x-(crest.after.x+g.x),before.y-(crest.after.y+g.y),before.z-(crest.after.z+g.z))<1.5,'the rendered position starts where he was');
   assert.ok(Math.hypot(m.velocity.x,m.velocity.z)>=7,'climb speed carries forward over the lip');
   for(let j=0;j<30;j++){m.step({forward:1,boost:true,player:true},1/60,world.chunks);}
   const g2=m.glideOffset();assert.ok(Math.hypot(g2.x,g2.y,g2.z)<1e-6&&!m.glide,'the glide has ended after 0.3 s');}}
 assert.ok(crest,'Volt wall-runs over the lip of the old tower');console.log('crest glide PASS');}
