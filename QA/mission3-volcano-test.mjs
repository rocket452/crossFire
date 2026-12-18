import assert from 'node:assert/strict';
// Deterministic randomness so the scattered lava targets repeat between runs.
let seed = 12345; Math.random = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822507) + 1013904223 >>> 0) / 4294967296);
globalThis.Path2D=class{moveTo(){}bezierCurveTo(){}closePath(){}};
const gradient=()=>({addColorStop(){}}),context={createLinearGradient:gradient,createRadialGradient:gradient,fill(){},fillRect(){}};
globalThis.document = { getElementById: () => null,createElement:()=>({getContext:()=>context}) };
const root = new URL('../dist/', import.meta.url).href;
const T = await import(root + 'vendor/three.module.js');
const { Volcano,CityFire } = await import(root + 'mission3-volcano.js');
const {DestructionWorld}=await import(root+'destruction.js');

const cityFire=new CityFire(new T.Scene(),[{id:'burning-building',x:4,z:-3,footprint:12,floors:10}]);
cityFire.update(1/60,2);
assert.equal(cityFire.groundGlows.count,1,'each burning building has an animated ground glow');
assert.equal(cityFire.fireTips[0].count,8,'instanced flame tongues layer above the main fire sprites');
assert(cityFire.groundGlows.instanceColor,'firelight flicker is stored per building');
const firstFlame=cityFire.flames[0],flamePoint={x:firstFlame.x,y:firstFlame.baseY+firstFlame.height/2,z:firstFlame.z};
// Compare direct instance writes against the Three.js transform path.
const reference=new T.Object3D(),actual=new T.Matrix4();
for(const time of [0,.35,2]){
 cityFire.update(1/60,time);
 for(const [i,f] of cityFire.flames.entries()){
  const flicker=.75+.25*Math.sin(time*9+f.phase)+.12*Math.sin(time*23+f.phase*2);
  const sway=Math.sin(time*3.7+f.phase)*f.width*.12;
  reference.position.set(f.x+sway,f.baseY+f.height*.5,f.z-sway*.35);
  reference.scale.set(f.width*flicker,f.height*(.94+.06*flicker),1);
  for(const side of [0,1]){
   reference.rotation.set(0,side*Math.PI/2+Math.sin(time*2+f.phase)*.12,0);
   reference.updateMatrix();
   cityFire.fireLayers[side].getMatrixAt(i,actual);
   assert(actual.elements.every((v,j)=>v===Math.fround(reference.matrix.elements[j])));
  }
 }
}
assert(cityFire.flameAt(flamePoint),'the standing building flame is active');
cityFire.removeBuilding('burning-building');
assert.equal(cityFire.flameAt(flamePoint),null,'collapsed buildings no longer have damaging flame columns');
const hiddenMatrix=new T.Matrix4(),hiddenScale=new T.Vector3();
for(const mesh of [...cityFire.fireLayers,...cityFire.fireCores,...cityFire.fireTips,...cityFire.smokeLayers,...cityFire.emberLayers,cityFire.groundGlows]){
  mesh.getMatrixAt(0,hiddenMatrix);assert.equal(hiddenScale.setFromMatrixScale(hiddenMatrix).length(),0,'all visual fire effects are hidden for a collapsed building');
}
cityFire.reset();cityFire.update(1/60,3);
assert(cityFire.flameAt(flamePoint),'reset restores the building fire effects');
const fireDestruction=new DestructionWorld({onBuildingDestroyed:id=>cityFire.removeBuilding(id)});
const fireChunks=Array.from({length:4},(_,i)=>fireDestruction.addChunk({type:'wall',building:'burning-building',floor:0,x:i*3,y:12,z:0,size:[2.5,2.72,.32]}));
for(const chunk of fireChunks.slice(0,2))fireDestruction.damageChunk(chunk,100,{source:'pyroclast'});
assert(cityFire.flameAt(flamePoint),'flames remain while most of the building is still intact');
fireDestruction.damageChunk(fireChunks[2],100,{source:'pyroclast'});
assert.equal(cityFire.flameAt(flamePoint),null,'flames are removed when structural destruction releases the building');
const sparseFires=new CityFire(new T.Scene(),Array.from({length:10},(_,i)=>({x:i*20,z:0,footprint:10,floors:8})));
assert.equal(sparseFires.glowSpots.length,5,'only half of the standing buildings start on fire');
assert.equal(sparseFires.flames.length,40,'initial facade and roof flames are limited to the five burning buildings');
assert.equal(sparseFires.smoke.length,30);assert.equal(sparseFires.embers.length,10);

const scene = new T.Scene();
const bounds = { minX: -80, maxX: 80, minZ: -80, maxZ: 80 };
const booms = [], rumbles = [], riseRumbles = [], impacts = [];
const vol = new Volcano(scene, {
  position: { x: 0, z: 0 }, bounds, groundY: .08, height: 38, maxBalls: 10, ballInterval: .62,
  riseSeconds: 9, rumbleSeconds: 4.5, sinkSeconds: 3.2,
  getPlayerPosition: () => ({ x: 24, y: 0, z: -18 }),
  onImpact: p => impacts.push(p), onRumble: (n,volcano) => {rumbles.push(n);if(volcano.stage==='rising')riseRumbles.push(n);}, onBoom: p => booms.push(p)
});

const dt = 1 / 60;
const seen = { geyser: false, lightning: false, burst: false, slabsHeaved: 0, crackSpread: 0 };
const step = seconds => {
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    vol.update(dt, i * dt);
    if (vol.geyser.some(drop => drop.alive)) seen.geyser = true;
    if (vol.lightning.some(bolt => bolt.life > 0)) seen.lightning = true;
    if (vol.bursts.some(burst => burst.alive)) seen.burst = true;
    seen.slabsHeaved = Math.max(seen.slabsHeaved, ...vol.slabs.map(slab => Math.abs(slab.pivot.rotation.z)));
    seen.crackSpread = Math.max(seen.crackSpread, ...vol.cracks.map(crack => crack.mesh.scale.x));
  }
};

vol.rise(9);
vol.startEruption(10);
assert.equal(vol.stage, 'rumble', 'the ground cracks before the rock moves');
assert.equal(vol.group.visible, true);
assert.equal(vol.raise, 0, 'nothing has risen yet');

step(2);
assert.equal(vol.stage, 'rumble');
assert.equal(vol.raise, 0, 'the mountain stays underground while the ground splits');
assert(vol.cracks.some(crack => crack.material.opacity > 0), 'the ground fissures glow during the rumble');
assert(vol.ruptureGlow.material.opacity > 0, 'magma light leaks through the street before breakthrough');
assert(booms.length >= 1, 'the rumble booms');

step(2.6);
assert.equal(vol.stage, 'rising', 'the rock breaks ground after the rumble');
assert(vol.raise > 0 && vol.raise < 1, 'the rise starts slowly');
const firstRaise = vol.raise;
step(2);
assert(vol.raise > firstRaise, 'the mountain keeps climbing');
assert(vol.raise < 1, 'it does not snap to full height');

step(4);
assert.equal(vol.erupting, true, 'the eruption starts while the mountain is still climbing');
assert(vol.raise >= .6, 'the eruption waits for the crater to clear the ground');
assert.equal(seen.burst, true, 'the eruption opens with an expanding fireball shell');
assert.equal(seen.geyser, true, 'molten geysers arc out of the crater');

step(6);
assert.equal(vol.raise, 1, 'the mountain finishes its slow climb');
assert.equal(vol.stage, 'risen');
assert(booms.length >= 4, 'booms punctuate the rise: ' + booms.length);
assert(rumbles.length > 100, 'camera rumble runs through the whole sequence');
assert(Math.max(...rumbles) <= 1, 'rumble strength is normalised');
assert(riseRumbles.length > 100 && Math.max(...riseRumbles) > .6, 'the rising volcano sustains a noticeable camera-rumble signal');
assert(seen.slabsHeaved > .3, 'tectonic crust slabs heave outward as the mountain climbs: ' + seen.slabsHeaved);
assert(seen.crackSpread > .8, 'fissures widen into the street: ' + seen.crackSpread);
assert(vol.veinMaterial.opacity > 0, 'magma rivers glow down the finished cone');
assert(vol.veinCoreMaterial.opacity > 0, 'the rivers carry white-hot cores');
assert(vol.moat.material.opacity > 0, 'a molten moat rings the base');
assert(vol.fountainCoreMat.opacity > 0 && vol.fountainMidMat.opacity > 0 && vol.fountainMaterial.opacity > 0, 'the layered lava fountain is lit');
assert.equal(seen.lightning, true, 'volcanic lightning flickers in the ash column');
assert(vol.ash.some(puff => puff.material.opacity > 0), 'the ash column is visible');
assert(vol.ashGlow.some(glow => glow.material.opacity > 0), 'the ash plume is underlit by magma');

step(4);
assert.equal(vol.erupting, false);
assert.equal(vol.stage, 'sinking', 'the eruption hands over to a slow sink');
const sinkingRaise = vol.raise;
step(1);
assert(vol.raise < sinkingRaise, 'the mountain keeps sinking');
step(3);
assert.equal(vol.raise, 0);
assert.equal(vol.group.visible, false, 'the volcano hides once it has sunk');
assert(vol.bursts.every(burst => !burst.alive), 'fireball shells clean themselves up');
assert(vol.rings.length === 0, 'shockwave rings clean themselves up');

assert(impacts.length >= 8, 'lava lands across the map: ' + impacts.length);
assert(impacts.every(p => p.x >= bounds.minX && p.x <= bounds.maxX && p.z >= bounds.minZ && p.z <= bounds.maxZ), 'impacts stay on the map');
console.log('PASS staged volcano: rumble, crust slabs, slow rise, eruption at 60% height, magma geysers, ash lightning, slow sink', JSON.stringify({
  booms: booms.length, rumbleFrames: rumbles.length, impacts: impacts.length,
  slabsHeaved: +seen.slabsHeaved.toFixed(2), crackSpread: +seen.crackSpread.toFixed(2)
}));
