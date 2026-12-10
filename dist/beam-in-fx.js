import * as THREE from './vendor/three.module.js';
// Beam-in effect: a column of light drops from the sky onto a spawn point, flashes at the moment the unit appears, then narrows and fades.
// Simple and cheap: two additive open cylinders and one ground ring per unit, no lights.
export const BEAM_IN=Object.freeze({height:190,life:1.3,radius:2.4,coreScale:.38,ringScale:2.6,color:'#8fd9ff',coreColor:'#ffffff'});
export class BeamInFX{
 constructor(scene,config=BEAM_IN){
  this.scene=scene;this.config=config;this.items=[];
  this.beamGeo=new THREE.CylinderGeometry(1,1,1,20,1,true);this.ringGeo=new THREE.RingGeometry(.55,1,40);
 }
 mat(color,opacity){return new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,fog:false});}
 // position: where the unit appears (ground point); radius: width of the column.
 spawn(position,{radius=this.config.radius,height=this.config.height}={}){
  const c=this.config,group=new THREE.Group(),beam=new THREE.Mesh(this.beamGeo,this.mat(c.color,.85)),core=new THREE.Mesh(this.beamGeo,this.mat(c.coreColor,1)),
   ring=new THREE.Mesh(this.ringGeo,this.mat(c.color,.9));
  beam.frustumCulled=core.frustumCulled=ring.frustumCulled=false;
  beam.position.y=core.position.y=height/2;ring.rotation.x=-Math.PI/2;ring.position.y=.12;
  group.add(beam,core,ring);group.position.set(position.x,position.y||0,position.z);this.scene.add(group);
  const item={group,beam,core,ring,radius,height,t:0};this.items.push(item);this.apply(item);return item;
 }
 apply(item){
  const c=this.config,u=Math.min(1,item.t/c.life),fade=(1-u)*(1-u),width=item.radius*(1-.85*u);
  item.beam.scale.set(width,item.height,width);item.core.scale.set(width*c.coreScale,item.height,width*c.coreScale);
  item.beam.material.opacity=.85*fade;item.core.material.opacity=fade;
  const e=1-Math.pow(1-u,3),r=item.radius*c.ringScale*(.3+.7*e);item.ring.scale.set(r,r,r);item.ring.material.opacity=.9*(1-u);
 }
 update(dt){
  for(let i=this.items.length-1;i>=0;i--){
   const item=this.items[i];item.t+=dt;
   if(item.t>=this.config.life){this.remove(item);this.items.splice(i,1);continue;}
   this.apply(item);
  }
 }
 remove(item){item.group.removeFromParent();for(const m of [item.beam,item.core,item.ring])m.material.dispose();}
 clear(){for(const item of this.items)this.remove(item);this.items.length=0;}
 dispose(){this.clear();this.beamGeo.dispose();this.ringGeo.dispose();}
}
