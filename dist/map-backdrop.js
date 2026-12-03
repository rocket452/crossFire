import * as THREE from './vendor/three.module.js';
// Scenery past the edge of the playable map, so Mission 1 and Mission 2 read as part of a larger world instead of a board
// that stops at an invisible wall. It is purely visual and kept cheap:
//  - a flat apron of the same ground material running out to the far plane (no step down to the haze floor),
//  - the approach road carried on past the edge,
//  - silhouettes (boxes and a few cones) drawn as InstancedMeshes, a handful per side so a side behind the camera is
//    frustum-culled, with Lambert shading, no shadows, no physics and no per-frame work. Lit windows come from the
//    world position in the shader, so towers of any size share one geometry and one material.
// City blocks ring Mission 1. Mission 2 has the city to its south and open rock country (mesas, spires) elsewhere.
export const BACKDROP=Object.freeze({
 margin:12,       // gap between the playable edge and the first silhouette row
 depth:190,       // how far the scenery band reaches; fog has hidden almost everything by then
 apron:720,       // ground apron reach from the edge (camera far plane is 700)
 cell:20,         // city grid pitch (blocks + street gaps)
 wildCell:34,     // rock-country grid pitch
 roadClear:18     // half-width kept free around a continued road
});
export const BACKDROP_SIDES=Object.freeze(['north','south','west','east']);

// Deterministic layout, so the skyline is the same every visit (and testable without WebGL).
// Returns {apron:[{x,z,w,d}], blocks:[{side,shape,x,z,w,d,h}], road:{x,fromZ,toZ}|null}.
export function backdropLayout(kind,bounds,{roadX=null,seed=23}={}){
 const B=BACKDROP,rand=mulberry(seed),out={apron:[],blocks:[],road:null};
 const {minX,maxX,minZ,maxZ}=bounds,A=B.apron;
 // Four non-overlapping apron strips around the board (north/south span the full width including corners).
 out.apron.push({x:(minX+maxX)/2,z:minZ-A/2,w:maxX-minX+2*A,d:A},{x:(minX+maxX)/2,z:maxZ+A/2,w:maxX-minX+2*A,d:A},
  {x:minX-A/2,z:(minZ+maxZ)/2,w:A,d:maxZ-minZ},{x:maxX+A/2,z:(minZ+maxZ)/2,w:A,d:maxZ-minZ});
 if(roadX!=null)out.road={x:roadX,fromZ:minZ,toZ:minZ-A};
 const side=(x,z)=>z<minZ?'north':z>maxZ?'south':x<minX?'west':'east';
 const outside=(x,z,pad)=>x<minX-pad||x>maxX+pad||z<minZ-pad||z>maxZ+pad;
 const reach=(x,z)=>Math.max(minX-x,x-maxX,minZ-z,z-maxZ); // distance beyond the nearest edge
 const nearRoad=(x,z,half)=>out.road&&z<minZ&&Math.abs(x-out.road.x)<half+B.roadClear;
 const cityAt=(x,z)=>kind==='city'||(kind==='outskirts'&&z>maxZ-56); // Mission 2's city edge
 const pad=B.margin,D=B.depth;
 // City: a street grid of towers, taller further out so the skyline still shows over the nearer rows.
 for(let x=minX-D;x<=maxX+D;x+=B.cell)for(let z=minZ-D;z<=maxZ+D;z+=B.cell){
  if(!cityAt(x,z))continue;
  const w=9+rand()*8,d=9+rand()*8,cx=x+(rand()-.5)*3,cz=z+(rand()-.5)*3,r=reach(cx,cz);
  if(!outside(cx,cz,pad+Math.max(w,d)/2)||r>D||nearRoad(cx,cz,w/2))continue;
  if(rand()<.16)continue; // the odd plaza or low lot breaks up the grid
  const h=14+rand()*(26+r*.32)+(rand()<.12?40:0);
  out.blocks.push({side:side(cx,cz),shape:'tower',x:cx,z:cz,w,d,h});
  if(rand()<.35)out.blocks.push({side:side(cx,cz),shape:'tower',x:cx+(rand()-.5)*2,z:cz+(rand()-.5)*2,w:w*.62,d:d*.62,h:h+6+rand()*18});
 }
 // Rock country: sparse mesas and spires matching Mission 2's terrain, growing into ridges further out.
 if(kind==='outskirts')for(let x=minX-D;x<=maxX+D;x+=B.wildCell)for(let z=minZ-D;z<=maxZ+D;z+=B.wildCell){
  if(cityAt(x,z))continue;
  const cx=x+(rand()-.5)*B.wildCell*.8,cz=z+(rand()-.5)*B.wildCell*.8,r=reach(cx,cz),roll=rand();
  if(roll<.38)continue;
  if(roll<.72){const w=18+rand()*30,d=14+rand()*24,h=4+rand()*6+r*.06;
   if(!outside(cx,cz,pad+Math.max(w,d)/2)||r>D||nearRoad(cx,cz,w/2))continue;
   out.blocks.push({side:side(cx,cz),shape:'mesa',x:cx,z:cz,w,d,h});
   out.blocks.push({side:side(cx,cz),shape:'mesa',x:cx+w*.07,z:cz-d*.06,w:w*.74,d:d*.7,h:h*1.45});
  }else{const w=7+rand()*6,h=26+rand()*30+r*.12;
   if(!outside(cx,cz,pad+w)||r>D||nearRoad(cx,cz,w))continue;
   let y=0;for(let i=0;i<3;i++){const th=h*(i===0?.42:i===1?.33:.25),s=w*(1-i*.22);out.blocks.push({side:side(cx,cz),shape:'spire',x:cx+(i%2?.5:-.3),z:cz,w:s,d:s*.9,h:th,y});y+=th;}
   out.blocks.push({side:side(cx,cz),shape:'tip',x:cx,z:cz,w:w*.36,d:w*.36,h:h*.3,y});
  }
 }
 return out;
}

const TOWER_COLORS=['#2c3150','#343a5c','#262b45','#3b3f60','#30354f'];
export class MapBackdrop{
 // ground/road: the board's own ground and road materials, so the apron joins without a seam.
 constructor(scene,{kind='city',bounds,roadX=null,ground,road,pavement}={}){
  const layout=this.layout=backdropLayout(kind,bounds,{roadX});
  const group=this.group=new THREE.Group();group.name='Map backdrop';group.matrixAutoUpdate=false;scene.add(group);
  const box=new THREE.BoxGeometry(1,1,1),cone=new THREE.ConeGeometry(1,1,6),dummy=new THREE.Object3D();
  this.meshes=[];
  const add=(geometry,material,items,place,name,colors)=>{
   if(!items.length)return;
   const mesh=new THREE.InstancedMesh(geometry,material,items.length);mesh.name=name;mesh.castShadow=false;mesh.receiveShadow=false;mesh.matrixAutoUpdate=false;
   items.forEach((item,i)=>{place(item);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);if(colors)mesh.setColorAt(i,colors(item,i));});
   mesh.computeBoundingSphere();group.add(mesh);this.meshes.push(mesh);return mesh;
  };
  // Ground apron and road continuation (top surfaces flush with the board's).
  const groundMaterial=ground??new THREE.MeshLambertMaterial({color:'#393d54'});
  add(box,groundMaterial,layout.apron,a=>{dummy.position.set(a.x,-.5,a.z);dummy.scale.set(a.w,1,a.d);},'Backdrop ground');
  if(layout.road){const r=layout.road,len=Math.abs(r.toZ-r.fromZ),mid=(r.fromZ+r.toZ)/2;
   add(box,road??groundMaterial,[{x:r.x,z:mid,w:18,d:len}],a=>{dummy.position.set(a.x,.02,a.z);dummy.scale.set(a.w,.035,a.d);},'Backdrop road');
   if(pavement)add(box,pavement,[{x:r.x-10,z:mid,w:2,d:len},{x:r.x+10,z:mid,w:2,d:len}],a=>{dummy.position.set(a.x,.05,a.z);dummy.scale.set(a.w,.1,a.d);},'Backdrop kerb');
  }
  const tower=windowMaterial(),rockMaterial=new THREE.MeshLambertMaterial({color:'#837a70',flatShading:true}),spireMaterial=new THREE.MeshLambertMaterial({color:'#6f6a66',flatShading:true});
  const color=new THREE.Color();
  for(const s of BACKDROP_SIDES){
   const of=shape=>layout.blocks.filter(b=>b.side===s&&b.shape===shape);
   add(box,tower,of('tower'),b=>{dummy.position.set(b.x,b.h/2,b.z);dummy.scale.set(b.w,b.h,b.d);},'Backdrop towers '+s,(b,i)=>color.set(TOWER_COLORS[(i*7+Math.abs(Math.round(b.x)))%TOWER_COLORS.length]));
   add(box,rockMaterial,of('mesa'),b=>{dummy.position.set(b.x,b.h/2,b.z);dummy.scale.set(b.w,b.h,b.d);},'Backdrop mesas '+s);
   add(box,spireMaterial,of('spire'),b=>{dummy.position.set(b.x,b.y+b.h/2,b.z);dummy.scale.set(b.w,b.h,b.d);},'Backdrop spires '+s);
   add(cone,spireMaterial,of('tip'),b=>{dummy.position.set(b.x,b.y+b.h/2,b.z);dummy.scale.set(b.w,b.h,b.d);},'Backdrop spire tips '+s);
  }
  group.updateMatrixWorld(true);
 }
 get drawCalls(){return this.meshes.length;}
 get instances(){return this.meshes.reduce((n,m)=>n+m.count,0);}
 dispose(){this.group.removeFromParent();}
}

// Lambert with a procedural window grid from the world position: one material for every tower, nothing to load.
function windowMaterial(){
 const material=new THREE.MeshLambertMaterial({color:'#ffffff'});
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 bdPos;\nvarying vec3 bdNormal;')
   .replace('#include <fog_vertex>',`#include <fog_vertex>
 mat4 bdModel=modelMatrix;
 #ifdef USE_INSTANCING
  bdModel=modelMatrix*instanceMatrix;
 #endif
 bdPos=(bdModel*vec4(position,1.)).xyz;
 bdNormal=normalize(mat3(bdModel)*normal);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 bdPos;\nvarying vec3 bdNormal;')
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
 if(abs(bdNormal.y)<.5&&bdPos.y>3.){
  float u=abs(bdNormal.x)>.5?bdPos.z:bdPos.x;
  vec2 cell=vec2(u/3.2,bdPos.y/3.8);vec2 f=fract(cell);
  float pane=step(.22,f.x)*step(f.x,.78)*step(.28,f.y)*step(f.y,.78);
  float lit=step(.62,fract(sin(dot(floor(cell),vec2(12.9898,78.233)))*43758.5453));
  totalEmissiveRadiance+=pane*mix(vec3(.05,.06,.1),vec3(.95,.72,.42),lit)*.55;
 }`);
 };
 material.customProgramCacheKey=()=>'map-backdrop-windows';
 return material;
}
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
