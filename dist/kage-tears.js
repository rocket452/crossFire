import * as THREE from './vendor/three.module.js';
import {TEAR_VERTEX,TEAR_FRAGMENT} from './kage-slash-tear.js?v=r366x';

// Kage's movement abilities tear the code too. The same rip as the slash (a jagged lens with scrolling 0s and 1s, glitching
// lips) is used as a pooled building block:
//  - Dash: a long rip lies along the path he ran, stretching as he moves and stitching shut behind him.
//  - Teleport: a tall rip opens where he vanishes and another where he arrives.
//  - Kunai: each flying kunai drags a thin rip behind it; a small hole pops where it ends.
export const KAGE_TEARS=Object.freeze({pool:16,segments:28,openSeconds:.14,holdSeconds:.45,closeSeconds:.3,steps:6});
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const UP=new THREE.Vector3(0,1,0);

class CodeTear {
 constructor(group,config){
  this.config=config;const S=config.segments;
  this.positions=new Float32Array((S+1)*2*3);const uvs=[],indices=[];
  for(let i=0;i<=S;i++){const t=i/S;uvs.push(t,-1,t,1);if(i>0){const j=i*2;indices.push(j-2,j-1,j,j-1,j+1,j);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(this.positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);
  this.material=new THREE.ShaderMaterial({vertexShader:TEAR_VERTEX,fragmentShader:TEAR_FRAGMENT,side:THREE.DoubleSide,depthWrite:false,toneMapped:false,
   uniforms:{uSweep:{value:1.02},uOpen:{value:0},uTime:{value:0},uStep:{value:0},uColumns:{value:20},uRows:{value:8}}});
  this.mesh=new THREE.Mesh(g,this.material);this.mesh.frustumCulled=false;this.mesh.renderOrder=5;this.mesh.visible=false;group.add(this.mesh);
  this.a=new THREE.Vector3();this.b=new THREE.Vector3();this.side=new THREE.Vector3();this.active=false;
 }
 open({a,b,side,hold=false,openSeconds=this.config.openSeconds,holdSeconds=this.config.holdSeconds,closeSeconds=this.config.closeSeconds}){
  this.a.copy(a);this.b.copy(b);this.side.copy(side);this.age=0;this.hold=hold;this.openSeconds=openSeconds;this.holdUntil=openSeconds+holdSeconds;this.closeSeconds=closeSeconds;this.releasedAt=Infinity;
  this.active=true;this.mesh.visible=true;this.rebuild();return this;
 }
 setAxis(a,b,side){if(a)this.a.copy(a);if(b)this.b.copy(b);if(side)this.side.copy(side);this.rebuild();}
 release(){if(!this.active)return;this.hold=false;this.holdUntil=Math.max(this.age,this.openSeconds);}
 rebuild(){
  const S=this.config.segments,p=new THREE.Vector3(),pos=this.positions;
  for(let i=0;i<=S;i++){p.lerpVectors(this.a,this.b,i/S);
   pos[i*6]=p.x-this.side.x;pos[i*6+1]=p.y-this.side.y;pos[i*6+2]=p.z-this.side.z;pos[i*6+3]=p.x+this.side.x;pos[i*6+4]=p.y+this.side.y;pos[i*6+5]=p.z+this.side.z;}
  this.mesh.geometry.attributes.position.needsUpdate=true;
  // Digits stay roughly square: columns follow the length, rows follow the height.
  const u=this.material.uniforms;u.uColumns.value=Math.max(3,Math.round(this.a.distanceTo(this.b)*5));u.uRows.value=Math.max(2,Math.round(this.side.length()*2*5));
 }
 openAmount(){
  if(this.age<this.openSeconds)return smooth(0,this.openSeconds,this.age);
  if(this.hold||this.age<this.holdUntil)return 1;
  const k=Math.min(1,(this.age-this.holdUntil)/this.closeSeconds);return 1-Math.floor(k*this.config.steps)/this.config.steps;
 }
 update(dt,time){
  if(!this.active)return;this.age+=dt;
  const open=this.openAmount();
  if(!this.hold&&this.age>=this.holdUntil+this.closeSeconds){this.active=false;this.mesh.visible=false;return;}
  const u=this.material.uniforms;u.uOpen.value=open;u.uTime.value=time;u.uStep.value=Math.floor(time*24);
 }
}

export class KageTearField {
 constructor(scene,config=KAGE_TEARS){
  this.config=config;this.group=new THREE.Group();this.group.name='Kage code tears';scene.add(this.group);
  this.tears=Array.from({length:config.pool},()=>new CodeTear(this.group,config));this.cursor=0;
 }
 reset(){for(const t of this.tears){t.active=false;t.mesh.visible=false;}}
 get live(){return this.tears.some(t=>t.active);}
 open(options){
  let tear=this.tears.find(t=>!t.active);
  if(!tear){tear=this.tears[this.cursor++%this.tears.length];}
  return tear.open(options);
 }
 // A direction to the camera on the ground plane, for tears that should face the viewer.
 facing(at,camera){const d=new THREE.Vector3().subVectors(camera?.position||new THREE.Vector3(0,0,1),at).setY(0);if(d.lengthSq()<1e-6)d.set(0,0,1);return new THREE.Vector3().crossVectors(UP,d.normalize()).normalize();}
 // A tall rip that stands facing the camera (teleport departure and arrival).
 portal(at,camera,{height=1.35,width=.85,hold=.45}={}){
  const side=this.facing(at,camera).multiplyScalar(width),a=at.clone().add(new THREE.Vector3(0,-.1,0)),b=at.clone().add(new THREE.Vector3(0,height*2-.1,0));
  // The lens is long along its axis (vertical) and `side` is its half-width.
  return this.open({a,b,side,holdSeconds:hold});
 }
 // A small hole where a kunai ends.
 pop(at,camera,size=.4){return this.portal(at.clone().add(new THREE.Vector3(0,-size,0)),camera,{height:size,width:size*.7,hold:.12});}
 update(dt,time){for(const t of this.tears)t.update(dt,time);}
}
