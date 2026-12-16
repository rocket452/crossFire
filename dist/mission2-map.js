import * as THREE from './vendor/three.module.js';
import {desertStoneTexture,desertStoneMaterial,sandstoneMesh} from './desert-stone.js?v=mesa-1';
import {BADLANDS as BADLANDS_FULL,BADLANDS_SIMPLE,RAMP_DEGREES,BADLANDS_CRUISE} from './mission2-badlands.js?v=mesa-1';
// Mission 2 — the city's northern edge. The last row of the city stands at the south end (z > -60); everything north of
// it is open, flat ground broken only by tall rock spires and large flat-topped rocks. The Dreadnought fleet comes in
// from the north (-z) towards the city.
export const MISSION2_MAP=Object.freeze({minX:-180,maxX:180,minZ:-470,maxZ:10});
// The city stops at MISSION2_CITY_EDGE: a few blocks of it stand south of the line, rural ground runs north of it.
export const MISSION2_CITY_EDGE=-46;
// The player and the allied line start right on that edge, facing north, with the city at their backs.
export const MISSION2_HERO_START=Object.freeze({x:0,y:.08,z:-56});
export const MISSION2_ALLY_Z=-50;
// The city's buildings that stand on the Mission 2 board: only blocks wholly south of the edge and inside the map.
export function mission2CityBuildings(list,map=MISSION2_MAP){
 return list.filter(b=>b.z-6>=MISSION2_CITY_EDGE+4&&b.z+6<=map.maxZ&&b.x-6>=map.minX&&b.x+6<=map.maxX);
}
export const mission2MovementBounds=(inset=4)=>({minX:MISSION2_MAP.minX+inset,maxX:MISSION2_MAP.maxX-inset,minZ:MISSION2_MAP.minZ+inset,maxZ:MISSION2_MAP.maxZ-inset});
// The badlands: massive stratified sandstone formations (mission2-badlands.js). Every solid is {kind:'stone', tone, type, x, y (centre), z, sx, sy, sz,
// cap?, ramp?, pitch?, yaw?}; see that file for the geography.
export const MISSION2_VALLEY=Object.freeze({minX:-120,maxX:-64,minZ:-462,maxZ:-250});
export {RAMP_DEGREES,BADLANDS_CRUISE};
// The desert's outer edge (west, east, north) is a low, ragged run of weathered rock outcrops, not a fence: stratified formations of
// varying length and height (about 18-40 m), a broad lower shelf under a narrower upper course. Every inner face sits exactly on the
// movement bounds and runs flush across the joints, so a runner still meets the rock and can wall-run up it and over the top.
export const MISSION2_BORDER=Object.freeze({shelf:16,course:9,minHeight:18,maxHeight:40,minLength:18,maxLength:36});
function borderWalls(map=MISSION2_MAP){
 const B=MISSION2_BORDER,out=[],edge=MISSION2_CITY_EDGE;
 const hash=i=>((Math.sin(i*12.9898)*43758.5453)%1+1)%1;
 // One outcrop: lower shelf + upper course (+ an occasional spire), inner face flush at `face`.
 const outcrop=(axis,sign,face,c0,c1,k)=>{
  const len=c1-c0+1,mid=(c0+c1)/2,tall=hash(k+.5)>.82,H=B.minHeight+(B.maxHeight-B.minHeight)*hash(k)*(tall?1:.7)+(tall?4:0),h1=H*(.42+.16*hash(k+2)),h2=H-h1;
  const layer=(depth,y0,h,tone,l=len,cc=mid)=>{const off=sign*depth/2;
   out.push({kind:'stone',tone,type:'wall',border:true,capless:true,x:axis==='x'?face+off:cc,y:y0+h/2,z:axis==='x'?cc:face+off,sx:axis==='x'?depth:l,sy:h,sz:axis==='x'?l:depth});};
  layer(B.shelf*(.9+.2*hash(k+3)),0,h1,hash(k+4)>.5?0:1);
  layer(B.course*(.85+.3*hash(k+5)),h1,h2,hash(k+6)>.35?1:2);
 };
 const run=(axis,sign,face,from,to,seed)=>{let c=from,i=0;while(c<to-1){const len=Math.min(to-c,B.minLength+(B.maxLength-B.minLength)*hash(seed+i*3.1));outcrop(axis,sign,face,c,c+len,seed+i);c+=len;i++;}};
 run('x',-1,map.minX+4,map.minZ-24,edge,3);run('x',1,map.maxX-4,map.minZ-24,edge,401);
 // The north wall leaves the highway open (the road runs on through the pass; the movement bounds stop everyone short of it).
 run('z',-1,map.minZ+4,map.minX-24,-12,811);run('z',-1,map.minZ+4,12,map.maxX+24,1201);
 return out;
}
// Only a few simple large formations stand for now; the full badlands return by setting globalThis.__MISSION2_FULL_BADLANDS (the map test does).
export function mission2Solids(){return (globalThis.__MISSION2_FULL_BADLANDS?BADLANDS_FULL:BADLANDS_SIMPLE).map(s=>({...s})).concat(borderWalls());}
// Quaternion (x,y,z,w) of a tilted slab: pitch about its own X axis, then yaw (three's 'YXZ' Euler).
export function slabQuaternion(pitch=0,yaw=0){
 const cx=Math.cos(pitch/2),sx=Math.sin(pitch/2),cy=Math.cos(yaw/2),sy=Math.sin(yaw/2);
 return {x:sx*cy,y:cx*sy,z:-sx*sy,w:cx*cy};
}
// Adds every solid to a DestructionWorld as an indestructible section (ramps tilted). Returns the sections.
export function addMission2Sections(physics,solids=mission2Solids()){
 return solids.map((s,i)=>{
  const c=physics.addChunk({type:s.type,building:'MISSION-2-'+(s.ramp?'RAMP':s.cap?'CAP':'STONE')+'-'+i,floor:0,x:s.x,y:s.y,z:s.z,yaw:s.yaw&&!s.pitch?s.yaw:0,size:[s.sx,s.sy,s.sz],scale:[1,1,1],tint:'#ffffff',indestructible:true});
  if(s.pitch){const q=slabQuaternion(s.pitch,s.yaw||0);c.body.quaternion.set(q.x,q.y,q.z,q.w);c.body.aabbNeedsUpdate=true;}
  const ex=s.pitch?Math.abs(Math.cos(s.yaw||0))*s.sx/2+Math.abs(Math.sin(s.yaw||0))*(Math.abs(Math.cos(s.pitch))*s.sz/2+Math.abs(Math.sin(s.pitch))*s.sy/2):s.sx/2,
   ez=s.pitch?Math.abs(Math.sin(s.yaw||0))*s.sx/2+Math.abs(Math.cos(s.yaw||0))*(Math.abs(Math.cos(s.pitch))*s.sz/2+Math.abs(Math.sin(s.pitch))*s.sy/2):s.sz/2,
   ey=s.pitch?Math.abs(Math.sin(s.pitch))*s.sz/2+Math.abs(Math.cos(s.pitch))*s.sy/2:s.sy/2;
  c.bounds={min:{x:s.x-ex,y:s.y-ey,z:s.z-ez},max:{x:s.x+ex,y:s.y+ey,z:s.z+ez}};
  return c;
 });
}
// Sandstone tones: red at the foot, orange through the body, tan on the caprock.
const TONES=['#b9552f','#dc8340','#e4be86'];
export class Mission2Terrain{
 constructor(scene,physics){
  this.group=new THREE.Group();this.group.name='Mission 2 badlands';scene.add(this.group);
  // Sandy desert floor: from the city's edge northward, out past the board to the horizon (it lies just over the city ground and the
  // backdrop apron, under the roads).
  const earth=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshStandardMaterial({color:'#6a5640',roughness:1}));
  const reachX=MISSION2_MAP.maxX+720,far=MISSION2_MAP.minZ-720;earth.rotation.x=-Math.PI/2;earth.scale.set(reachX*2,MISSION2_CITY_EDGE-far,1);
  earth.position.set(0,.012,(MISSION2_CITY_EDGE+far)/2);earth.receiveShadow=true;earth.name='Mission 2 desert floor';this.group.add(earth);
  const solids=mission2Solids(),dummy=new THREE.Object3D();
  if(!globalThis.__MISSION2_FULL_BADLANDS)this.group.add(sandstoneMesh(solids));
  else {
   // The alternate map includes tilted ramps and filler wedges.
   const box=new THREE.BoxGeometry(1,1,1),tint=new THREE.Color();
   const stone=desertStoneTexture();
   const materials=TONES.map(c=>desertStoneMaterial(c,stone,{metersPerTile:11}));
   const rock=mulberry(31);
   TONES.forEach((_,tone)=>{
    const list=solids.filter(s=>s.tone===tone&&!s.filler||s.tone===tone&&s.filler);
    if(!list.length)return;
    const mesh=new THREE.InstancedMesh(box,materials[tone],list.length);mesh.castShadow=mesh.receiveShadow=true;mesh.name='Mission 2 sandstone '+tone;
    list.forEach((s,i)=>{dummy.position.set(s.x,s.y,s.z);dummy.scale.set(s.sx,s.sy,s.sz);dummy.rotation.set(s.pitch||0,s.yaw||0,0,'YXZ');dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
     const v=.9+rock()*.2;mesh.setColorAt(i,tint.setRGB(v,v*(.96+rock()*.08),v*(.92+rock()*.1)));});
    this.group.add(mesh);
   });
  }
  // Scattered pebbles and scrub for scale (visual only), kept clear of the formations' footprints.
  const pebbles=[],rand=mulberry(7);for(let i=0;i<260;i++){const x=MISSION2_MAP.minX+rand()*(MISSION2_MAP.maxX-MISSION2_MAP.minX),z=MISSION2_MAP.minZ+rand()*(MISSION2_CITY_EDGE-6-MISSION2_MAP.minZ);if(Math.abs(x)<12)continue;
   if(solids.some(s=>!s.ramp&&Math.abs(x-s.x)<s.sx/2+2&&Math.abs(z-s.z)<s.sz/2+2&&s.y-s.sy/2<1))continue;pebbles.push([x,z,.5+rand()*1.7]);}
  const pebbleMesh=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),new THREE.MeshStandardMaterial({color:'#8d6f52',roughness:1,flatShading:true}),pebbles.length);pebbleMesh.receiveShadow=true;
  pebbles.forEach(([x,z,s],i)=>{dummy.position.set(x,s*.3,z);dummy.scale.set(s,s*.55,s*.9);dummy.rotation.set(0,x*.7,0);dummy.updateMatrix();pebbleMesh.setMatrixAt(i,dummy.matrix);});
  this.group.add(pebbleMesh);
  // Collision: indestructible physics sections, like the Liberation arcology.
  this.solids=solids;
  this.sections=physics?addMission2Sections(physics,solids).map(c=>{c.bounds=new THREE.Box3(new THREE.Vector3(c.bounds.min.x,c.bounds.min.y,c.bounds.min.z),new THREE.Vector3(c.bounds.max.x,c.bounds.max.y,c.bounds.max.z));return c;}):[];
 }
 // Flat tops the Luxmancer's Solar Blink can land on: every stratum's upper face (caps), never a ramp.
 tops(){return this._tops??=this.solids.filter(s=>s.cap||s.capless).map(s=>({minX:s.x-s.sx/2,maxX:s.x+s.sx/2,minZ:s.z-s.sz/2,maxZ:s.z+s.sz/2,top:s.y+s.sy/2,kind:'stone'}));}
 // Footprints with heights, for the Dreadnoughts' flight avoidance (strata only: caps, ramps and their wedges are never taller than what they sit on).
 boxes(){return this._boxes??=this.solids.map((s,i)=>({s,i})).filter(({s})=>!s.cap&&!s.ramp&&!s.filler&&!s.border).map(({s,i})=>({id:'MISSION-2-STONE-'+i,minX:s.x-s.sx/2,maxX:s.x+s.sx/2,minZ:s.z-s.sz/2,maxZ:s.z+s.sz/2,top:s.y+s.sy/2+(s.type==='wall'?.5:0)}));}
}
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
