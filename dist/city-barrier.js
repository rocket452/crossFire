import * as THREE from './vendor/three.module.js';
// A low concrete (jersey-style) barrier along the map edges that touch the city, so the movement bounds read as a
// physical wall instead of an invisible one. Purely visual: the movement bounds already stop everyone. One shared
// 8-vertex profile, one InstancedMesh per side, no shadow casting, no physics.
export const CITY_BARRIER=Object.freeze({
 inset:4,        // the movement bounds' inset from the map edge (battle.js districtMovementBounds default)
 gap:.4,         // clear space between the bounds line and the barrier's inner face (the barrier stands just outside the line)
 thickness:.6,   // base width
 height:1.05,
 segment:3       // target segment length (m); each side is divided evenly
});
const sideNames=['minX','maxX','minZ','maxZ'];
// Which sides get a barrier, and over what span of the map's other axis. Without cityEdgeZ the whole map is city;
// with it (Mission 2) only the south edge and the part of the west/east edges south of the city line are.
export function cityBarrierSides(map,{cityEdgeZ=null}={}){
 const c=CITY_BARRIER.inset-CITY_BARRIER.gap-CITY_BARRIER.thickness/2,t=CITY_BARRIER.thickness/2;
 const sides={
  minZ:{from:map.minX+c-t,to:map.maxX-c+t},maxZ:{from:map.minX+c-t,to:map.maxX-c+t},
  minX:{from:map.minZ+c+t,to:map.maxZ-c-t},maxX:{from:map.minZ+c+t,to:map.maxZ-c-t}
 };
 if(cityEdgeZ!==null){delete sides.minZ;sides.minX.from=sides.maxX.from=Math.max(sides.minX.from,cityEdgeZ);}
 return sides;
}
// Pure placement: [{side,x,z,yaw,length}] for every segment.
export function cityBarrierSegments(map,sides=cityBarrierSides(map)){
 const c=CITY_BARRIER.inset-CITY_BARRIER.gap-CITY_BARRIER.thickness/2,out=[];
 for(const side of sideNames){
  const span=sides[side];if(!span||span.to<=span.from)continue;
  const n=Math.max(1,Math.round((span.to-span.from)/CITY_BARRIER.segment)),len=(span.to-span.from)/n;
  const alongX=side==='minZ'||side==='maxZ',fixed=side==='minX'?map.minX+c:side==='maxX'?map.maxX-c:side==='minZ'?map.minZ+c:map.maxZ-c;
  for(let i=0;i<n;i++){const m=span.from+len*(i+.5);out.push({side,x:alongX?m:fixed,z:alongX?fixed:m,yaw:alongX?Math.PI/2:0,length:len});}
 }
 return out;
}
function profileGeometry(){
 const h=CITY_BARRIER.height,w=CITY_BARRIER.thickness/2;
 const shape=new THREE.Shape([[-w,0],[w,0],[w,.22*h],[w*.66,.52*h],[w*.4,h],[-w*.4,h],[-w*.66,.52*h],[-w,.22*h]].map(p=>new THREE.Vector2(...p)));
 const g=new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false});g.translate(0,0,-.5);return g;
}
export function addCityBarrier(scene,{bounds,cityEdgeZ=null,material}={}){
 const group=new THREE.Group();group.name='City edge barrier';group.matrixAutoUpdate=false;scene.add(group);
 const geometry=profileGeometry(),mat=material??new THREE.MeshLambertMaterial({color:'#9a9c9e'}),dummy=new THREE.Object3D(),color=new THREE.Color();
 const segments=cityBarrierSegments(bounds,cityBarrierSides(bounds,{cityEdgeZ})),meshes=[];
 for(const side of sideNames){
  const list=segments.filter(s=>s.side===side);if(!list.length)continue;
  const mesh=new THREE.InstancedMesh(geometry,mat,list.length);mesh.name='City barrier '+side;mesh.castShadow=false;mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;
  list.forEach((s,i)=>{dummy.position.set(s.x,0,s.z);dummy.rotation.set(0,s.yaw,0);dummy.scale.set(1,1,s.length);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
   mesh.setColorAt(i,color.setScalar(.88+.12*((i*37+side.length*11)%7)/6));});
  mesh.computeBoundingSphere();group.add(mesh);meshes.push(mesh);
 }
 group.updateMatrixWorld(true);
 return {group,meshes,segments,get drawCalls(){return meshes.length;},dispose(){group.removeFromParent();}};
}
