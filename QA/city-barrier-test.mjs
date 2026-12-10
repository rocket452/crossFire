import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {addCityBarrier,cityBarrierSegments,cityBarrierSides,CITY_BARRIER} from '../dist/city-barrier.js';
import {MISSION1_MAP,mission1MovementBounds} from '../dist/evac-city-map.js';
import {MISSION2_MAP,MISSION2_CITY_EDGE,mission2MovementBounds} from '../dist/mission2-map.js';

const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-6,m+' ('+a+' vs '+b+')');
// Mission 1: every edge is city. The barrier's inner face sits just outside the movement bounds, never inside them.
{
 const b=mission1MovementBounds(CITY_BARRIER.inset),segs=cityBarrierSegments(MISSION1_MAP);
 assert.equal(new Set(segs.map(s=>s.side)).size,4,'Mission 1: all four edges walled');
 for(const s of segs){
  const face=s.side==='minX'?s.x+CITY_BARRIER.thickness/2:s.side==='maxX'?s.x-CITY_BARRIER.thickness/2:s.side==='minZ'?s.z+CITY_BARRIER.thickness/2:s.z-CITY_BARRIER.thickness/2;
  const bound={minX:b.minX,maxX:b.maxX,minZ:b.minZ,maxZ:b.maxZ}[s.side];
  const gap=s.side.startsWith('min')?bound-face:face-bound;
  assert.ok(gap>=.2&&gap<=.6,'inner face stands just outside the movement bound ('+gap+')');
  assert.ok(s.x>MISSION1_MAP.minX&&s.x<MISSION1_MAP.maxX&&s.z>MISSION1_MAP.minZ&&s.z<MISSION1_MAP.maxZ,'stays on the board');
 }
 // Continuous: each side's segments tile its span with no gaps or overlaps.
 for(const side of ['minX','maxX','minZ','maxZ']){
  const list=segs.filter(s=>s.side===side),axis=side.endsWith('X')?'z':'x',span=cityBarrierSides(MISSION1_MAP)[side];
  let at=span.from;for(const s of list){near(s[axis]-s.length/2,at,side+': segments abut');at+=s.length;}
  near(at,span.to,side+': reaches the corner');
 }
}
// Mission 2: only the south edge and the city part of west/east.
{
 const segs=cityBarrierSegments(MISSION2_MAP,cityBarrierSides(MISSION2_MAP,{cityEdgeZ:MISSION2_CITY_EDGE}));
 assert.ok(!segs.some(s=>s.side==='minZ'),'Mission 2: no barrier across the open desert to the north');
 assert.ok(segs.some(s=>s.side==='maxZ'),'Mission 2: south edge walled');
 for(const s of segs.filter(s=>s.side==='minX'||s.side==='maxX'))assert.ok(s.z-s.length/2>=MISSION2_CITY_EDGE-1e-6,'Mission 2: west/east barrier starts at the city line');
 const b=mission2MovementBounds(CITY_BARRIER.inset);
 for(const s of segs.filter(s=>s.side==='maxZ'))assert.ok(s.z-CITY_BARRIER.thickness/2>=b.maxZ,'Mission 2: south barrier outside the bounds');
}
// Cheap: one draw call per side, low-poly, no shadow casting, instance count bounded.
for(const [map,edge] of [[MISSION1_MAP,null],[MISSION2_MAP,MISSION2_CITY_EDGE]]){
 const scene=new THREE.Scene(),barrier=addCityBarrier(scene,{bounds:map,cityEdgeZ:edge});
 assert.ok(barrier.drawCalls<=4,'at most 4 draw calls ('+barrier.drawCalls+')');
 assert.ok(barrier.segments.length<600,'bounded instances ('+barrier.segments.length+')');
 barrier.group.traverse(o=>{if(o.isMesh){assert.equal(o.castShadow,false,'no shadow casting');assert.ok(o.geometry.attributes.position.count<=100,'low-poly profile');}});
}
console.log('city barrier: ok');
