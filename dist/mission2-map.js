import * as THREE from './vendor/three.module.js';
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
// Spires: [x, z, base width, height]. Flat rocks: [x, z, width, depth, height]. Kept off the approach road (|x| < 14)
// and clear of the hero start and the allied line.
export const MISSION2_FEATURES=Object.freeze({
 spires:[[-86,-94,8,30],[96,-82,7,26],[-62,-130,9,38],[54,-158,8,44],[-96,-214,10,34],[88,-246,9,40],[-30,-276,7,30],[34,-322,10,46],[-78,-338,8,36],[108,-120,7,28],[-118,-290,9,42]],
 rocks:[[-48,-80,22,14,2.4],[54,-86,20,16,3],[-40,-112,26,18,3.2],[44,-104,22,16,2.6],[-74,-176,30,22,4.2],[34,-206,28,20,3.6],[90,-190,24,30,3],[-44,-238,22,18,2.4],[70,-292,32,22,4.8],[-100,-262,20,26,3.4],[-36,-366,26,18,4],[104,-350,22,18,2.8],[-60,-300,18,14,2.2]]
});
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
  const materials={spire:new THREE.MeshStandardMaterial({color:'#6f6a66',roughness:.95,flatShading:true}),rock:new THREE.MeshStandardMaterial({color:'#837a70',roughness:1,flatShading:true})};
  for(const kind of ['spire','rock']){
   const list=solids.filter(s=>s.kind===kind),mesh=new THREE.InstancedMesh(box,materials[kind],list.length);mesh.castShadow=mesh.receiveShadow=true;mesh.name='Mission 2 '+kind+'s';
   list.forEach((s,i)=>{dummy.position.set(s.x,s.y,s.z);dummy.scale.set(s.sx,s.sy,s.sz);dummy.rotation.set(0,0,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
   this.group.add(mesh);
  }
  const tips=mission2Tips(),cone=new THREE.ConeGeometry(1,1,6),tipMesh=new THREE.InstancedMesh(cone,materials.spire,tips.length);tipMesh.castShadow=true;
  tips.forEach((t,i)=>{dummy.position.set(t.x,t.base+t.height/2,t.z);dummy.scale.set(t.radius,t.height,t.radius);dummy.updateMatrix();tipMesh.setMatrixAt(i,dummy.matrix);});
  this.group.add(tipMesh);
  // Scattered pebbles and scrub for scale (visual only).
  const pebbles=[],rand=mulberry(7);for(let i=0;i<220;i++){const x=MISSION2_MAP.minX+rand()*(MISSION2_MAP.maxX-MISSION2_MAP.minX),z=MISSION2_MAP.minZ+rand()*(MISSION2_CITY_EDGE-6-MISSION2_MAP.minZ);if(Math.abs(x)<12)continue;pebbles.push([x,z,.4+rand()*1.4]);}
  const pebbleMesh=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),materials.rock,pebbles.length);pebbleMesh.receiveShadow=true;
  pebbles.forEach(([x,z,s],i)=>{dummy.position.set(x,s*.3,z);dummy.scale.set(s,s*.55,s*.9);dummy.rotation.set(0,x*.7,0);dummy.updateMatrix();pebbleMesh.setMatrixAt(i,dummy.matrix);});
  this.group.add(pebbleMesh);
  // Collision: indestructible physics sections, like the Liberation arcology.
  this.solids=solids;
  this.sections=physics?solids.map((s,i)=>{const c=physics.addChunk({type:s.kind==='rock'?'slab':'wall',building:'MISSION-2-'+s.kind.toUpperCase()+'-'+i,floor:0,x:s.x,y:s.y,z:s.z,yaw:0,size:[s.sx,s.sy,s.sz],scale:[1,1,1],tint:'#ffffff',indestructible:true,visualKey:'mission2'});
   c.bounds=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(s.x,s.y,s.z),new THREE.Vector3(s.sx,s.sy,s.sz));return c;}):[];
 }
 // Footprints with heights, for the Dreadnoughts' flight avoidance.
 boxes(){return MISSION2_FEATURES.spires.map(([x,z,w,h],i)=>({id:'MISSION-2-SPIRE-'+i,minX:x-w/2,maxX:x+w/2,minZ:z-w/2,maxZ:z+w/2,top:h*1.32}))
  .concat(MISSION2_FEATURES.rocks.map(([x,z,w,d,h],i)=>({id:'MISSION-2-ROCK-'+i,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,top:h})));}
}
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
