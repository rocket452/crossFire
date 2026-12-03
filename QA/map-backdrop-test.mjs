import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {MapBackdrop,backdropLayout,BACKDROP} from '../dist/map-backdrop.js';
import {MISSION1_MAP} from '../dist/evac-city-map.js';
import {MISSION2_MAP} from '../dist/mission2-map.js';
import {skyUv,paintSky,MISSION_SKY} from '../dist/mission-sky.js';

for(const [kind,bounds] of [['city',MISSION1_MAP],['outskirts',MISSION2_MAP]]){
 const layout=backdropLayout(kind,bounds,{roadX:-48});
 assert.deepEqual(layout,backdropLayout(kind,bounds,{roadX:-48}),kind+': layout is deterministic');
 assert.ok(layout.blocks.length>150,kind+': enough scenery to read as a continuing world');
 for(const b of layout.blocks){
  const r=Math.max(b.w,b.d)/2;
  assert.ok(b.x+r<bounds.minX||b.x-r>bounds.maxX||b.z+r<bounds.minZ||b.z-r>bounds.maxZ,kind+': every silhouette stands outside the playable map');
  if(b.z<bounds.minZ)assert.ok(Math.abs(b.x+48)>r+9,kind+': the continued road stays clear');
 }
 // The apron strips cover the area around the board without overlapping it (no z-fighting with the board ground).
 for(const a of layout.apron)assert.ok(a.x+a.w/2<=bounds.minX+1e-6||a.x-a.w/2>=bounds.maxX-1e-6||a.z+a.d/2<=bounds.minZ+1e-6||a.z-a.d/2>=bounds.maxZ-1e-6,kind+': apron stays off the board');
 assert.ok(layout.apron.every(a=>Math.max(a.w,a.d)>=BACKDROP.apron),kind+': apron reaches the far plane');
 const scene=new THREE.Scene(),backdrop=new MapBackdrop(scene,{kind,bounds,roadX:-48});
 assert.ok(backdrop.drawCalls<=16,kind+': a handful of draw calls ('+backdrop.drawCalls+')');
 assert.ok(backdrop.instances<1400,kind+': bounded instance count ('+backdrop.instances+')');
 backdrop.group.traverse(o=>{if(o.isMesh){assert.equal(o.castShadow,false,kind+': no shadow casting');assert.ok(o.geometry.attributes.position.count<=40,kind+': low-poly geometry');}});
}
const m2=backdropLayout('outskirts',MISSION2_MAP);
assert.ok(m2.blocks.some(b=>b.shape==='tower'&&b.z>MISSION2_MAP.maxZ),'Mission 2: city continues to the south');
assert.ok(m2.blocks.some(b=>b.shape==='mesa'&&b.z<MISSION2_MAP.minZ)&&m2.blocks.some(b=>b.shape==='spire'),'Mission 2: rock country to the north');
assert.ok(!m2.blocks.some(b=>b.shape==='tower'&&b.z<MISSION2_MAP.minZ),'Mission 2: no towers in the open country');
// Skybox: horizon row is v=0 (fog colour), zenith v=1, azimuth wraps; painting is plain 2D canvas work done once.
assert.equal(skyUv(1,0,0).v,0);assert.ok(Math.abs(skyUv(0,1,0).v-1)<1e-9);assert.equal(skyUv(0,-1,0).v,0,'below the horizon clamps to the fog colour');
assert.ok(Math.abs(skyUv(-1,0,1e-9).u-1)<1e-6&&Math.abs(skyUv(-1,0,-1e-9).u)<1e-6,'azimuth wraps at the seam');
assert.ok(MISSION_SKY.moon.elevation>.3,'moon sits well above the skyline');
let fills=0;const grad={addColorStop(){}},ctx=new Proxy({},{get:(t,k)=>k==='createLinearGradient'||k==='createRadialGradient'?()=>grad:k==='fillRect'||k==='fill'?()=>{fills++;}:()=>{},set:()=>true});
paintSky(ctx,'#738dbb');assert.ok(fills>MISSION_SKY.stars,'sky painted: gradient, glow, stars, moon and clouds');
console.log('map backdrop + mission sky: ok');
