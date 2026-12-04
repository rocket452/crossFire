import * as THREE from './vendor/three.module.js';
import {desertStoneTexture,desertStoneMaterial} from './desert-stone.js?v=1';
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
// Spires: [x, z, base width, height], stepped tiers ending in a flat top. Flat rocks (mesas): [x, z, width, depth, height]. Kept off the approach road (|x| < 14)
// and clear of the hero start and the allied line.
export const MISSION2_FEATURES=Object.freeze({
 spires:[[-86,-94,8,30],[96,-82,7,26],[-62,-130,9,38],[54,-158,8,44],[-96,-214,10,34],[88,-246,9,40],[34,-322,10,46],[108,-120,7,28]],
 rocks:[[-48,-80,22,14,7.2],[54,-86,20,16,9],[-40,-112,26,18,9.6],[44,-104,22,16,7.8],[-74,-176,30,22,12.6],[34,-206,28,20,10.8],[90,-190,24,30,9],[-44,-238,22,18,7.2],[70,-292,32,22,14.4],[104,-350,22,18,8.4],]
});
// Desert ruins: sandstone structures built for the heroes' movement. Every piece is an axis-aligned box [x, z, sx, sz, y0, height, slab?].
// Vertical faces ('wall') can be wall-run and wall-jumped; flat tops ('slab') are landing and standing surfaces. Steps stay within a jump's reach.
const ruin=(x,z,sx,sz,y0,h,slab=false)=>({kind:'ruin',x,y:y0+h/2,z,sx,sy:h,sz,slab});
// Slot canyon: two long parallel cliffs a few metres apart, for zig-zag wall-runs and wall-jumps. Heights differ so each wall tops out at a different level.
const canyon=(x,z,length,gap,hA,hB)=>[ruin(x-gap/2-2,z,4,length,0,hA),ruin(x+gap/2+2,z,4,length,0,hB)];
// Natural arch: two pillars carrying a lintel you can run under, wall-run up, or land on.
const arch=(x,z,gap,h)=>[ruin(x-gap/2-3,z,6,6,0,h),ruin(x+gap/2+3,z,6,6,0,h),ruin(x,z,gap+14,7,h,4,true)];
// Stepped ziggurat: tiers that shrink by 6 m, each 2.6 m high — a jump-by-jump climb to a flat summit.
const ziggurat=(x,z,base,tiers)=>Array.from({length:tiers},(_,i)=>ruin(x,z,base-i*6,base-i*6,i*2.6,2.6,true));
// Hoodoo: a stem with a wide overhanging cap; wall-run the stem, then mantle onto the cap's rim.
const hoodoo=(x,z,h)=>[ruin(x,z,6,6,0,h),ruin(x,z,18,16,h,3.6,true)];
// Watchtower: stacked blocks of decreasing width, widest at the bottom, rising to a flat crown. Built taller than the Dreadnoughts' cruise
// altitude (46 m) so the fleet has to steer round them; reach them by flight, wall-runs on the block faces, or Solar Blink onto a ledge.
const tower=(x,z,h,base=20)=>{const widths=[1,.85,.7,.56,.42,.3],tier=h/widths.length;return widths.map((k,i)=>ruin(x,z,Math.round(base*k),Math.round(base*k),i*tier,tier,true));};
// Mountain range: two massive walls that form a straight valley on the map's west side (floor x -120 to -64, open to the north and to the
// battlefield at its south end z -250). Each wall keeps its valley face vertical (wall-runnable) and steps back on the far side; the segments
// differ in height. Far taller than the Dreadnoughts' cruise altitude, so a ship has to fly down the valley between them.
const mountain=(innerX,side,z0,z1,h,depth=70)=>{const widths=[1,.86,.72,.58,.44,.3],len=z1-z0,tier=h/widths.length;
 return widths.map((k,i)=>{const w=depth*k,l=len*(1-.05*i);return{kind:'spire',x:innerX+side*w/2,y:i*tier+tier/2,z:(z0+z1)/2,sx:w,sy:tier,sz:l,slab:true};});};
export const MISSION2_VALLEY=Object.freeze({minX:-120,maxX:-64,minZ:-462,maxZ:-250});
// Broken colonnade: a curving chain of columns of varied height, spaced to be crossed by jumps, dashes or flight.
const colonnade=pts=>pts.map(([x,z,h])=>ruin(x,z,5,5,0,h,true));
// Stair of broken blocks descending from a mesa's face: 2.4 m risers.
const stairs=(x,z,dir,steps)=>Array.from({length:steps},(_,i)=>ruin(x+dir*i*4,z,4,10,0,2.4*(steps-i),true));
export const MISSION2_RUINS=Object.freeze([
 ...arch(26,-135,8,15),...arch(-31,-185,8,15),
 ...canyon(126,-175,44,7,20,16),...canyon(-138,-205,44,7,18,22),
 ...ziggurat(-120,-120,30,5),
 ...hoodoo(74,-132,10),...hoodoo(-96,-150,12),...hoodoo(30,-236,9),
 ...colonnade([[16,-250,5],[26,-262,8],[38,-270,11],[52,-264,8],[62,-252,6],[74,-258,10]]),
 ...stairs(-91,-176,-1,4),
 ...mountain(-120,-1,-462,-355,140,58),...mountain(-120,-1,-355,-250,108,56),...mountain(-64,1,-462,-335,118,40),...mountain(-64,1,-335,-250,150,38),
 ...tower(-60,-215,72),...tower(100,-290,84),...tower(60,-330,90),...tower(40,-420,70),...tower(130,-400,78)
]);
// Collision/visual boxes for every feature: {kind, x, y (centre), z, sx, sy, sz}. Spires are tapering stacks;
// flat rocks are a wide slab with a smaller cap so their tops read as layered stone.
export function mission2Solids(F=MISSION2_FEATURES){
 const out=[];
 for(const [x,z,w,h] of F.spires){
  const tiers=4;let y=0;
  for(let i=0;i<tiers;i++){const th=h*(i===0?.34:i===1?.28:i===2?.22:.16),s=w*(1-i*.2);out.push({kind:'spire',x:x+(i%2?.6:-.4),y:y+th/2,z:z+(i%2?-.5:.3),sx:s,sy:th,sz:s*.92});y+=th;}
 }
 for(const [x,z,w,d,h] of F.rocks){
  out.push({kind:'rock',x,y:h*.35,z,sx:w,sy:h*.7,sz:d});
  out.push({kind:'rock',x:x+w*.06,y:h*.85,z:z-d*.05,sx:w*.78,sy:h*.3,sz:d*.74});
 }
 for(const r of MISSION2_RUINS)out.push({...r});
 return out;
}
// Spire tips (visual only, above the top tier).
export function mission2Tips(F=MISSION2_FEATURES){
 return F.spires.map(([x,z,w,h])=>({x,z,radius:w*.32,height:h*.32,base:h}));
}
export class Mission2Terrain{
 constructor(scene,physics){
  this.group=new THREE.Group();this.group.name='Mission 2 outskirts';scene.add(this.group);
  // Rural ground: dusty earth from the city's edge northward, out past the board to the horizon (it lies just over
  // the city ground and the backdrop apron, under the roads).
  const earth=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshStandardMaterial({color:'#4e473f',roughness:1}));
  const reachX=MISSION2_MAP.maxX+720,far=MISSION2_MAP.minZ-720;earth.rotation.x=-Math.PI/2;earth.scale.set(reachX*2,MISSION2_CITY_EDGE-far,1);
  earth.position.set(0,.012,(MISSION2_CITY_EDGE+far)/2);earth.receiveShadow=true;earth.name='Mission 2 rural ground';this.group.add(earth);
  const solids=mission2Solids(),box=new THREE.BoxGeometry(1,1,1),dummy=new THREE.Object3D();
  const stone=desertStoneTexture(),plain=color=>new THREE.MeshStandardMaterial({color,roughness:1,flatShading:true});
  const materials={spire:desertStoneMaterial('#8a817a',stone,{metersPerTile:9}),rock:desertStoneMaterial('#a39382',stone,{metersPerTile:8}),ruin:desertStoneMaterial('#d2ac72',stone,{metersPerTile:6})};
  for(const kind of ['spire','rock','ruin']){
   const list=solids.filter(s=>s.kind===kind),mesh=new THREE.InstancedMesh(box,materials[kind],list.length);mesh.castShadow=mesh.receiveShadow=true;mesh.name='Mission 2 '+kind+'s';
   list.forEach((s,i)=>{dummy.position.set(s.x,s.y,s.z);dummy.scale.set(s.sx,s.sy,s.sz);dummy.rotation.set(0,0,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
   this.group.add(mesh);
  }
  // Scattered pebbles and scrub for scale (visual only).
  const pebbles=[],rand=mulberry(7);for(let i=0;i<220;i++){const x=MISSION2_MAP.minX+rand()*(MISSION2_MAP.maxX-MISSION2_MAP.minX),z=MISSION2_MAP.minZ+rand()*(MISSION2_CITY_EDGE-6-MISSION2_MAP.minZ);if(Math.abs(x)<12)continue;pebbles.push([x,z,.4+rand()*1.4]);}
  const pebbleMesh=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),plain('#837a70'),pebbles.length);pebbleMesh.receiveShadow=true;
  pebbles.forEach(([x,z,s],i)=>{dummy.position.set(x,s*.3,z);dummy.scale.set(s,s*.55,s*.9);dummy.rotation.set(0,x*.7,0);dummy.updateMatrix();pebbleMesh.setMatrixAt(i,dummy.matrix);});
  this.group.add(pebbleMesh);
  // Collision: indestructible physics sections, like the Liberation arcology.
  this.solids=solids;
  this.sections=physics?solids.map((s,i)=>{const c=physics.addChunk({type:s.kind==='rock'||s.slab?'slab':'wall',building:'MISSION-2-'+s.kind.toUpperCase()+'-'+i,floor:0,x:s.x,y:s.y,z:s.z,yaw:0,size:[s.sx,s.sy,s.sz],scale:[1,1,1],tint:'#ffffff',indestructible:true,visualKey:'mission2'});
   c.bounds=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(s.x,s.y,s.z),new THREE.Vector3(s.sx,s.sy,s.sz));return c;}):[];
 }
 // Flat tops the Luxmancer's Solar Blink can land on: every solid's upper face.
 tops(){return this._tops??=this.solids.map(s=>({minX:s.x-s.sx/2,maxX:s.x+s.sx/2,minZ:s.z-s.sz/2,maxZ:s.z+s.sz/2,top:s.y+s.sy/2,kind:s.kind}));}
 // Footprints with heights, for the Dreadnoughts' flight avoidance.
 boxes(){return MISSION2_FEATURES.spires.map(([x,z,w,h],i)=>({id:'MISSION-2-SPIRE-'+i,minX:x-w/2,maxX:x+w/2,minZ:z-w/2,maxZ:z+w/2,top:h}))
  .concat(MISSION2_RUINS.map((s,i)=>({id:'MISSION-2-RUIN-'+i,minX:s.x-s.sx/2,maxX:s.x+s.sx/2,minZ:s.z-s.sz/2,maxZ:s.z+s.sz/2,top:s.y+s.sy/2})))
  .concat(MISSION2_FEATURES.rocks.map(([x,z,w,d,h],i)=>({id:'MISSION-2-ROCK-'+i,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,top:h})));}
}
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
