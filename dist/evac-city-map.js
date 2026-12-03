import * as THREE from './vendor/three.module.js';
import {ESCORT_APPROACH} from './evac-approach.js?v=compact-evac-237';
import {evacuationBuildingAllowed} from './evacuation-config.js?v=evac-centered-215';

// Preserve the exposed civilian crossing and the entire Chinook/Bruiser boulevard.
// New city blocks use the existing destructible 10m building kit.
export function evacuationCityBuildings(original){
 const buildings=original.filter(evacuationBuildingAllowed).map(b=>({...b}));
 const blocks=[];
 for(const x of[-180,-132,-84,84])for(const z of[-84,-36,12,84,132,180])blocks.push({x,z});
 for(const x of[-12,36])for(const z of[132,180])blocks.push({x,z});
 const tints=['#a5a99b','#879b9c','#a29d8c','#8b9692'];
 blocks.forEach((b,i)=>buildings.push({...b,id:'EVAC-'+String(i+1).padStart(2,'0'),floors:2+i%4,tint:tints[i%tints.length],name:'Outer district'}));
 const towers=[];for(const x of[-156,-108,60,108])for(const z of[-60,156])towers.push({x,z});
 towers.forEach((b,i)=>buildings.push({...b,id:'EVAC-TOWER-'+(i+1),floors:10+i%5,tint:tints[(i+1)%tints.length],name:'Evacuation district tower'}));
 // Keep all additions on the perimeter, at least 150m from the central Chinook.
 const outerTowers=[];for(const x of[-156,-108,-12,36])for(const z of[-108,204])outerTowers.push({x,z});
 outerTowers.forEach((b,i)=>buildings.push({...b,id:'EVAC-OUTER-TOWER-'+(i+1),floors:10+i%4,tint:tints[(i+2)%tints.length],name:'Perimeter skyline tower'}));
 // Route-side skyline south of the civilian crossing; keep the Walker and flight lane open.
 for(const [i,p]of [[-12,60],[12,60],[60,60],[-12,84],[12,84],[60,84]].entries())buildings.push({id:'EVAC-ROUTE-TOWER-'+(i+1),x:p[0],z:p[1],floors:10+i%5,tint:tints[i%tints.length],name:'Evacuation route tower'});
 return buildings.filter(b=>b.x-6>=ESCORT_APPROACH.minX&&b.x+6<=ESCORT_APPROACH.maxX&&b.z-6>=ESCORT_APPROACH.minZ&&b.z+6<=ESCORT_APPROACH.maxZ);
}

export const MISSION1_HERO_START=Object.freeze({x:0,y:.08,z:96});

export function mission1CityBuildings(original){
 const towers=[
  [-108,-36,16],[-108,12,12],[-108,84,19],[-108,108,14],
  [-60,12,17],[-60,60,15],[-60,108,20],[-36,12,13],
  [-132,60,15],[-108,60,18],[36,36,14],[-156,84,16]
 ];
 return evacuationCityBuildings(original).concat(towers.map(([x,z,floors],i)=>({
  id:'MISSION-1-TOWER-'+(i+1),x,z,floors,tint:['#9ba7b4','#898ea5','#b6a093'][i%3],name:'Mission 1 high-rise'
 })));
}

// Mission 1's northern lane (where the Astra Ronin and the second force arrive) is lined with buildings: an inner row of
// mid-rises close beside the road and a taller outer row behind it, staggered so the street reads as a canyon. The
// centre of the lane stays clear (the inner row's edge is 22 m from the road's centre line).
export function mission1LaneBuildings(){
 const tints=['#9ba7b4','#898ea5','#b6a093','#a29d8c'],out=[];
 const inner=[-84,-114,-144,-174,-204,-234,-264,-292],outer=[-99,-159,-219,-279];
 inner.forEach((z,i)=>{for(const side of [-1,1])out.push({id:'MISSION-1-LANE-IN-'+(side<0?'W':'E')+(i+1),x:side*27,z,floors:6+(i+(side<0?0:2))%5,tint:tints[(i+(side<0?0:1))%tints.length],name:'Lane building'});});
 outer.forEach((z,i)=>{for(const side of [-1,1])out.push({id:'MISSION-1-LANE-OUT-'+(side<0?'W':'E')+(i+1),x:side*51,z,floors:14+(i*2+(side<0?0:3))%7,tint:tints[(i+(side<0?2:3))%tints.length],name:'Lane tower'});});
 return out;
}

// Only new road segments; the original city grid and approach remain in place.
const roads=[],put=(x,z,width,depth)=>roads.push(Object.freeze({x,z,width,depth}));
const {minX,maxX,minZ,maxZ}=ESCORT_APPROACH;
for(let z=Math.ceil((minZ+6)/24)*24;z<=maxZ-6;z+=24){
 if(z>60){put((minX-57)/2,z,-57-minX,11);put((-39+maxX)/2,z,maxX+39,11);}
 else if(![-24,0,24].includes(z))put((minX+maxX)/2,z,maxX-minX,11);
 else{put((minX-55)/2,z,-55-minX,11);put((55+maxX)/2,z,maxX-55,11);}
}
for(let x=Math.ceil((minX+6)/24)*24;x<=maxX-6;x+=24){
 if(Math.abs(x)<48)put(x,(minZ-55)/2,11,-55-minZ);
 const start=Math.abs(x)<48?55:minZ,end=x===-48?54:maxZ;
 put(x,(start+end)/2,11,end-start);
}
export const EVAC_CITY_ROADS=Object.freeze(roads);
export const MISSION1_CITY_ROADS=Object.freeze([...EVAC_CITY_ROADS,...[-48,48].map(z=>Object.freeze({x:0,z,width:106,depth:9}))]);
export function addEvacuationDistrictRoads(scene,material=new THREE.MeshStandardMaterial({color:'#49565a',roughness:1}),districtRoads=EVAC_CITY_ROADS){
 const root=new THREE.Group();root.name='Evacuation district streets';scene.add(root);
 const geometry=new THREE.BoxGeometry(1,1,1),matrix=new THREE.Object3D();
 const road=new THREE.InstancedMesh(geometry,material,districtRoads.length);
 road.name='District asphalt';road.receiveShadow=true;
 districtRoads.forEach((r,i)=>{matrix.position.set(r.x,.02,r.z);matrix.scale.set(r.width,.035,r.depth);matrix.updateMatrix();road.setMatrixAt(i,matrix.matrix);});root.add(road);
 return root;
}

// Mission 1's own map: about the same length south of the Walker, but narrower (the west districts are gone, which saves
// buildings) and a long empty boulevard running north from the city to the far edge, where the second force arrives.
export const MISSION1_MAP=Object.freeze({minX:-72,maxX:72,minZ:-300,maxZ:165.6});
export const mission1MovementBounds=(inset=4)=>({minX:MISSION1_MAP.minX+inset,maxX:MISSION1_MAP.maxX-inset,minZ:MISSION1_MAP.minZ+inset,maxZ:MISSION1_MAP.maxZ-inset});
export const insideMission1Map=(b,margin=6)=>b.x-margin>=MISSION1_MAP.minX&&b.x+margin<=MISSION1_MAP.maxX&&b.z-margin>=MISSION1_MAP.minZ&&b.z+margin<=MISSION1_MAP.maxZ;
// Road rectangles {x,z,width,depth} trimmed to a map; ones that fall outside it are dropped.
export function clipRoads(roads,map=MISSION1_MAP){
 return Object.freeze(roads.map(r=>{
  const x0=Math.max(map.minX,r.x-r.width/2),x1=Math.min(map.maxX,r.x+r.width/2),z0=Math.max(map.minZ,r.z-r.depth/2),z1=Math.min(map.maxZ,r.z+r.depth/2);
  return x1-x0>.1&&z1-z0>.1?Object.freeze({...r,x:(x0+x1)/2,z:(z0+z1)/2,width:x1-x0,depth:z1-z0}):null;
 }).filter(Boolean));
}
