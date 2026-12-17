import * as THREE from './vendor/three.module.js';
import {Vec3} from './vendor/cannon-es.js';
import {sfx} from './sfx.js?v=rocket-2';

const V=THREE.Vector3;
const anchor={pelvis:'chest',handL:'forearmL',handR:'forearmR',footL:'shinL',footR:'shinR'};
const lifetime=10;

// This rig is rigidly weighted. Bake the visible triangles once in each
// fragment's local frame, keeping the replacement panels and their paint.
// Joining hands to gauntlets and boots to shins limits each crash to ten bodies.
function capture(titan){
 const parts=new Map(),v=new V();
 titan.root.updateMatrixWorld(true);
 titan.model.scene.traverseVisible(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  const {index,attributes:a}=mesh.geometry,indices=index?.array;
  const count=index?index.count:a.position.count;
  for(let i=0;i<count;i+=3){
   const first=indices?indices[i]:i;
   const bone=mesh.skeleton.bones[a.skinIndex.getX(first)].name;
   const name=anchor[bone]||bone;
   let part=parts.get(name);
   if(!part){
    const joint=titan.bones[name],rotation=joint.getWorldQuaternion(new THREE.Quaternion());
    part={name,rotation,inv:rotation.clone().invert(),origin:joint.getWorldPosition(new V()),positions:[],colors:[]};
    parts.set(name,part);
   }
   for(let j=i;j<i+3;j++){
    const k=indices?indices[j]:j;
    mesh.getVertexPosition(k,v).applyMatrix4(mesh.matrixWorld).sub(part.origin).applyQuaternion(part.inv);
    part.positions.push(v.x,v.y,v.z);
    const c=a.color;
    if(c)part.colors.push(c.getX(k),c.getY(k),c.getZ(k));
    else mesh.material.color.toArray(part.colors,part.colors.length);
   }
  }
 });
 return parts.values();
}

export class TitanWreck{
 constructor(titan,flight,hit){
  this.physics=titan.options.physics;
  this.fx=titan.fx;
  this.age=0;this.nextSmoke=0;this.parts=new Set();
  this.material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78,metalness:.25,flatShading:true});
  const random=titan.random;
  for(const part of capture(titan)){
   // Never displace a live actor when the debris budget is full.
   if(this.physics.wrecks.length>=this.physics.maxActiveDebris&&!this.physics.robotWrecks.size)break;
   const {rotation,inv,name}=part,geo=new THREE.BufferGeometry();
   geo.setAttribute('position',new THREE.Float32BufferAttribute(part.positions,3));
   geo.setAttribute('color',new THREE.Float32BufferAttribute(part.colors,3));
   geo.computeBoundingBox();
   const offset=geo.boundingBox.getCenter(new V()),size=geo.boundingBox.getSize(new V()).multiplyScalar(.81).max(new V(.5,.5,.5));
   const position=offset.clone().applyQuaternion(rotation).add(part.origin);
   geo.translate(-offset.x,-offset.y,-offset.z);
   geo.computeVertexNormals();
   const mesh=new THREE.Mesh(geo,this.material);
   mesh.name='Titan wreck '+name;
   const boot=name==='shinL'?0:name==='shinR'?1:null;
   const piece={mesh,name,boot};
   if(boot!==null){
    const foot=titan.bones[boot?'footR':'footL'].getWorldPosition(new V());
    piece.nozzle=foot.sub(position).applyQuaternion(inv);
    piece.axis=piece.nozzle.clone().normalize();
    piece.nozzle.addScaledVector(piece.axis,1.7);
    piece.axis.x+=boot ? .28 : -.28;
    piece.axis.normalize();
    piece.burn=boot===flight.lead?1.5:.95;
   }
   const arm=position.clone().sub(flight.center);
   const velocity=flight.ang.clone().cross(arm).add(flight.vel).multiplyScalar(.39);
   // Retain tangential motion, but scatter away from the surface we hit.
   const normal=hit.kind==='ground'?new V(0,1,0):flight.center.clone().sub(hit.point).normalize();
   const inward=velocity.dot(normal);
   if(inward<0)velocity.addScaledVector(normal,-1.35*inward);
   const impulse=name==='chest'?6:10+random()*7;
   velocity.addScaledVector(arm.normalize(),impulse);
   velocity.y=Math.max(velocity.y,5+random()*7);
   velocity.clampLength(0,36);
   position.y=Math.max(position.y,titan.groundAt(position.x,position.z)+size.y*.42);
   const body=piece.body=this.physics.addWreck({position,quaternion:rotation,size:size.toArray(),mass:name==='chest'?2600:450});
   // Neighbouring limb boxes can overlap on release. Collide with the world only.
   body.collisionFilterGroup=2;body.collisionFilterMask=~2;
   body.velocity.copy(velocity);
   body.angularVelocity.set(flight.ang.x+random()*7-3.5,flight.ang.y+random()*7-3.5,flight.ang.z+random()*7-3.5);
   body.angularDamping=.48;body.linearDamping=.19;
   // Give the first hard strike a little more rebound than settled rubble.
   piece.onHit=({contact})=>{
    if(piece.bounced||Math.abs(contact.getImpactVelocityAlongNormal())<5)return;
    piece.bounced=true;
    contact.restitution=name==='chest'?.19:.36;
    if(boot!==null||name==='head'||name==='chest')
     sfx.play('impactMetal',{at:body.position,rate:name==='chest'?.62:.87,volume:.6});
   };
   body.addEventListener('collide',piece.onHit);
   mesh.position.copy(position);mesh.quaternion.copy(rotation);titan.scene.add(mesh);
   this.parts.add(piece);
   this.physics.trackRobotWreck(body,()=>this.release(piece));
  }
 }
 release(piece){
  if(!this.parts.delete(piece))return;
  piece.body.removeEventListener('collide',piece.onHit);
  piece.mesh.removeFromParent();piece.mesh.geometry.dispose();
 }
 clear(){
  for(const piece of this.parts){
   this.physics.removeWreck(piece.body);
   this.release(piece);
  }
  this.fx.clearBoots();this.material.dispose();
 }
 update(dt){
  this.age+=dt;
  if(this.age>=lifetime||!this.parts.size)return false;
  const emit=this.age>=this.nextSmoke;
  if(emit)this.nextSmoke=this.age+.06;
  this.fx.clearBoots();
  for(const piece of this.parts){
   const {body,mesh,boot}=piece;
   mesh.position.copy(body.position);mesh.quaternion.copy(body.quaternion);
   if(boot!==null&&this.age<piece.burn){
    const power=(.9+.28*Math.sin(21*this.age+boot*3))*Math.min(1,(piece.burn-this.age)*4);
    const lever=piece.nozzle.clone().applyQuaternion(mesh.quaternion);
    const dir=piece.axis.clone().applyQuaternion(mesh.quaternion);
    this.fx.bootPlume(boot,mesh.position.clone().add(lever),dir,power,emit);
    // Off-centre, slightly bent nozzle pushes in the opposite direction.
    const impulse=dir.multiplyScalar(-body.mass*power*dt*26);
    body.applyImpulse(new Vec3().copy(impulse),new Vec3().copy(lever));
    if(!piece.ignited){piece.ignited=true;sfx.play('titanFist',{at:mesh.position,volume:.42});}
   }else if(emit&&this.age<6&&(boot!==null||piece.name==='chest')){
    this.fx.smoke(mesh.position,new V(0,3,0),3,.95,.24*(1-this.age/6));
   }
  }
  if(this.age>lifetime-1.5){
   this.material.transparent=true;this.material.depthWrite=false;
   this.material.opacity=(lifetime-this.age)/1.5;
  }
  return true;
 }
}
