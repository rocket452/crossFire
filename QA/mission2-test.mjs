import assert from 'node:assert/strict';
globalThis.document={getElementById:()=>null};
const THREE=await import('../dist/vendor/three.module.js');
const {MISSION2_MAP,MISSION2_FEATURES,MISSION2_HERO_START,mission2Solids}=await import('../dist/mission2-map.js');
const {Mission2Battle,MISSION2,Mission2Intro}=await import('../dist/mission2-battle.js');
// Map: mostly open ground beyond the city's edge, with spires and flat rocks off the road and away from the start.
const openDepth=-60-MISSION2_MAP.minZ,total=MISSION2_MAP.maxZ-MISSION2_MAP.minZ;assert.ok(openDepth/total>.75,'most of the map is open ground');
assert.ok(MISSION2_FEATURES.spires.length>=6&&MISSION2_FEATURES.rocks.length>=8);
for(const s of mission2Solids()){assert.ok(Math.abs(s.x)-s.sx/2>11,'features stay off the approach road');assert.ok(Math.hypot(s.x-MISSION2_HERO_START.x,s.z-MISSION2_HERO_START.z)>20,'clear of the hero start');
 assert.ok(s.x-s.sx/2>MISSION2_MAP.minX&&s.x+s.sx/2<MISSION2_MAP.maxX&&s.z-s.sz/2>MISSION2_MAP.minZ&&s.z+s.sz/2<-60,'inside the open ground');}
for(const r of mission2Solids().filter(s=>s.kind==='rock'))assert.ok(r.sx>=8&&r.sy<=5,'rocks are large and flat');
assert.ok(mission2Solids().filter(s=>s.kind==='spire').some(s=>s.y+s.sy/2>25),'spires are tall');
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
assert.ok(early.look.z>-80,'opens on the soldiers at the city edge');assert.ok(late.look.z<-300&&late.look.y>20,'turns to the fleet in the sky');
step(MISSION2.intro.seconds);assert.ok(!battle.intro.active);assert.ok(lines.includes(MISSION2.revealLine));
step(60);assert.ok(battle.ships.every(s=>s.engaged&&s.ship.mode==='active'),'every ship engages at its line');assert.equal(battle.fleetHud().remaining,4);
for(const s of battle.ships.slice(0,3))battle.disable(s.ship.combatUnit);step(1);assert.equal(completed,0);assert.equal(battle.fleetHud().remaining,1);
battle.disable(battle.ships[3].ship.combatUnit);step(1);assert.equal(completed,1,'won when all four are down');step(MISSION2.reportDelay+1);assert.equal(reported,1);
console.log('PASS Mission 2: open map with spires and flat rocks, soldiers line then fleet reveal, four Dreadnoughts approach and engage, win on all four down');
