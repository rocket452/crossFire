import assert from 'node:assert/strict';
globalThis.document={getElementById:()=>null};
const THREE=await import('../dist/vendor/three.module.js');
const {MISSION2_RUINS,MISSION2_MAP,MISSION2_FEATURES,MISSION2_HERO_START,MISSION2_ALLY_Z,MISSION2_CITY_EDGE,mission2CityBuildings,mission2Solids,MISSION2_VALLEY}=await import('../dist/mission2-map.js');
const {Mission2Battle,MISSION2,Mission2Intro}=await import('../dist/mission2-battle.js');
// Map: mostly open ground beyond the city's edge, with spires and flat rocks off the road and away from the start.
const openDepth=-60-MISSION2_MAP.minZ,total=MISSION2_MAP.maxZ-MISSION2_MAP.minZ;assert.ok(openDepth/total>.75,'most of the map is open ground');
assert.ok(MISSION2_FEATURES.spires.length>=6&&MISSION2_FEATURES.rocks.length>=8);
for(const s of mission2Solids()){assert.ok(Math.abs(s.x)-s.sx/2>11,'features stay off the approach road');assert.ok(Math.hypot(s.x-MISSION2_HERO_START.x,s.z-MISSION2_HERO_START.z)>20,'clear of the hero start');
 assert.ok(s.x-s.sx/2>MISSION2_MAP.minX&&s.x+s.sx/2<MISSION2_MAP.maxX&&s.z-s.sz/2>MISSION2_MAP.minZ&&s.z+s.sz/2<-60,'inside the open ground');}
for(const r of mission2Solids().filter(s=>s.kind==='rock'))assert.ok(r.sx>=8&&r.sx>r.sy*1.4,'rocks are broad flat-topped slabs');
assert.ok(MISSION2_FEATURES.rocks.every(r=>r[4]>=6),'flat rocks stand tall (mesas)');
{const spires=mission2Solids().filter(s=>s.kind==='spire');assert.ok(spires.every(s=>s.sx>2),'spires end in a flat top tier');}
assert.ok(mission2Solids().filter(s=>s.kind==='spire').some(s=>s.y+s.sy/2>25),'spires are tall');
// Desert ruins give the heroes' movement something to use: wall-runnable cliffs, flat landing tops and jump-sized steps.
{const walls=MISSION2_RUINS.filter(r=>!r.slab),slabs=MISSION2_RUINS.filter(r=>r.slab);assert.ok(walls.filter(r=>r.sy>=16).length>=4,'slot-canyon cliffs and pillars to wall-run');assert.ok(slabs.length>=15,'flat tops to land on');
 assert.ok(mission2Solids().some(s=>s.kind==='ruin'&&s.y-s.sy/2>=10),'overhanging caps and lintels stand clear of the ground');
 const steps=MISSION2_RUINS.filter(r=>r.slab&&r.y-r.sy/2===0&&r.sx===4);assert.ok(steps.length>=4&&steps.every((r,i,a)=>!i||Math.abs(r.sy-a[i-1].sy-0)<=2.4+1e-9),'stair risers are jump-sized');}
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
for(const s of battle.ships.slice(0,3))battle.disable(s.ship.combatUnit);step(1);assert.equal(completed,0);assert.equal(battle.fleetHud().remaining,1);
battle.disable(battle.ships[3].ship.combatUnit);step(1);assert.equal(completed,1,'won when all four are down');step(MISSION2.reportDelay+1);assert.equal(reported,1);
// No rock structure stands on the highway (x = 0, 22 m wide with pavement), on the board or in the backdrop beyond it.
{const {mission2Solids,MISSION2_MAP}=await import('../dist/mission2-map.js');const {backdropLayout}=await import('../dist/map-backdrop.js');
 const onRoad=(x,w)=>Math.abs(x)-w/2<11;
 assert.equal(mission2Solids().filter(s=>s.z<-46&&onRoad(s.x,s.sx)).length,0,'no desert structure on the highway');
 assert.equal(backdropLayout('outskirts',MISSION2_MAP,{roadX:0}).blocks.filter(b=>b.shape!=='tower'&&b.z<MISSION2_MAP.minZ&&onRoad(b.x,b.w)).length,0,'no backdrop rock on the highway');}
// Enter skips the fleet-reveal intro (skip() is what the Enter key calls) and still delivers the reveal line.
{const {Mission2Intro}=await import('../dist/mission2-battle.js');const lines=[];const intro=new Mission2Intro({getFleetCenter:()=>({clone:()=>({add:()=>({})})}),onLine:t=>lines.push(t)});
 intro.start();assert(intro.active);assert.equal(intro.skip(),true);assert.equal(intro.active,false,'skip ends the intro');assert.equal(lines.length,1,'the reveal line is still spoken');assert.equal(intro.skip(),false,'nothing to skip afterwards');}
console.log('PASS Mission 2: open map with spires and flat rocks, soldiers line then fleet reveal, four Dreadnoughts approach and engage, win on all four down');
