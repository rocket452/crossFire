import * as THREE from './vendor/three.module.js';
const UP=new THREE.Vector3(0,1,0),geometryCache=new WeakMap(),materialCache=new WeakMap();
const palettes={prism:['#243d76','#56ddca','#e8b790'],ninja:['#172632','#c8424e','#354555'],mochi:['#b298ed','#ff89c8','#ffe0c3'],solara:['#a33712','#83ddff','#ff8e45'],north:['#335d5b','#8aada1','#e2b28c'],south:['#75503a','#d29a60','#c29474'],volt:['#183f55','#77e8ff','#315e73'],violet:['#482b6e','#be83f6','#69508c'],rift:['#285d4d','#eee1b1','#bba77c']};
function coloredGeometry(source,variant){let entries=geometryCache.get(source);if(!entries)geometryCache.set(source,entries=new Map());if(entries.has(variant))return entries.get(variant);const geometry=source.clone(),color=geometry.getAttribute('color').clone(),region=geometry.getAttribute('_region'),position=geometry.getAttribute('position'),[base,accent,skin]=palettes[variant].map(c=>new THREE.Color(c)),dark=new THREE.Color('#182b31');
 for(let i=0;i<color.count;i++){const r=region?.getX(i)||0,y=position.getY(i),x=position.getX(i);let c=r===1?skin:r===3?dark:r===2?base:base;if(r===1&&y>1.73)c=base;if(r===2&&(Math.abs(x)<.10||Math.abs(x)>.28))c=accent;const shade=.88+.12*Math.min(1,(color.getX(i)+color.getY(i)+color.getZ(i))/3);color.setXYZ(i,c.r*shade,c.g*shade,c.b*shade);}
 geometry.setAttribute('color',color);entries.set(variant,geometry);return geometry;
}
export function cloneSkinned(source){
 const clone=source.clone(true),map=new Map(),skeletons=new Map();
 const pair=(a,b)=>{map.set(a,b);for(let i=0;i<a.children.length;i++)pair(a.children[i],b.children[i]);};
 pair(source,clone);
 source.traverse(o=>{
  if(!o.isSkinnedMesh)return;
  // Multi-material armor uses one rig across all its primitives. Share the
  // bone texture within this actor, keeping each actor's pose independent.
  let skeleton=skeletons.get(o.skeleton);
  if(!skeleton){
   skeleton=new THREE.Skeleton(o.skeleton.bones.map(bone=>map.get(bone)),o.skeleton.boneInverses);
   skeletons.set(o.skeleton,skeleton);
  }
  map.get(o).bind(skeleton,o.bindMatrix);
 });
 return clone;
}
// A cool edge light and a warm reflected edge keep the silhouette legible
// against bright skies and dark streets. A subclass preserves the shader
// through the material clones used by hit flashes. No extra mesh or pass.
class HeroMaterial extends THREE.MeshStandardMaterial {
 onBeforeCompile(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   float edge=1.-saturate(dot(normal,normalize(vViewPosition)));
   vec3 rim=mix(vec3(.38,.12,.065),vec3(.095,.39,.66),smoothstep(-.6,.6,normal.x));
   outgoingLight+=rim*edge*edge*edge*(.7+.3*normal.y);
   #include <opaque_fragment>`);
 }
}
const locomotion=/^(Walk|Run(Left|Right|Back)?)$/;
const armStart=new THREE.Vector3(),elbow=new THREE.Vector3(),wrist=new THREE.Vector3();
const direction=new THREE.Vector3(),pole=new THREE.Vector3(),reach=new THREE.Vector3(),bend=new THREE.Vector3();
const origin=new THREE.Vector3(),axis=new THREE.Vector3(),goal=new THREE.Vector3();
const rotation=new THREE.Quaternion(),delta=new THREE.Quaternion(),parentRotation=new THREE.Quaternion();
const scale=new THREE.Vector3();

const shoulderParent=new THREE.Quaternion(),shoulderTurn=new THREE.Quaternion(),shoulderRoot=new THREE.Quaternion(),shoulderAxis=new THREE.Vector3();
export class HumanoidCharacter {
 constructor(gltf,{variant='north',height=1.86,phase=0}={}){
  this.metadata=gltf.scene.userData.character||{};this.root=new THREE.Group();this.body=cloneSkinned(gltf.scene);this.root.add(this.body);this.body.scale.setScalar(height/(this.metadata.nominalHeight||1.86));this.variant=variant;this.nodes={};this.meshes=[];this.clips=new Map(gltf.animations.map(c=>[c.name,c]));this.mixer=new THREE.AnimationMixer(this.body);this.actions={};this.phase=phase;this.seen=new Set();this.basePose=[];
  this.body.traverse(o=>{if(o.isBone)this.nodes[o.name]=o;if(o.isSkinnedMesh){if(!this.metadata.preserveMaterials){o.geometry=coloredGeometry(o.geometry,variant);let materials=materialCache.get(o.material);if(!materials)materialCache.set(o.material,materials=new Map());if(!materials.has(variant)){const material=o.material.clone();material.roughness=.84;materials.set(variant,material);}o.material=materials.get(variant);}else if(this.metadata.textured&&o.material.emissiveMap){
   // Textured models bake their glowing parts (Kage's eyes) into an emissive map; raise it so they read as lit under bloom.
   o.material=o.material.clone();o.material.emissiveIntensity=2.6;}
   if((this.metadata.preserveMaterials||!['north','south'].includes(variant))&&o.material.type==='MeshStandardMaterial'){
    const finish=new HeroMaterial().copy(o.material);
    if(!finish.roughnessMap&&!finish.metalnessMap&&finish.metalness>.05)finish.roughness=Math.min(.52,finish.roughness);
    o.material=finish;
   }
   o.castShadow=o.receiveShadow=true;
   // Animation/IK-safe local envelope: avoid drawing every off-screen skinned soldier.
   if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();o.boundingSphere=o.geometry.boundingSphere.clone();o.boundingSphere.radius=Math.max(o.boundingSphere.radius*3,(this.metadata.nominalHeight||1.86)*2.2);o.frustumCulled=true;this.meshes.push(o);}});
  this.triangles=this.meshes.reduce((sum,m)=>sum+(m.geometry.index?m.geometry.index.count:m.geometry.getAttribute('position').count)/3,0);this.bones=Object.values(this.nodes);this.rest=this.bones.map(b=>({p:b.position.clone(),q:b.quaternion.clone()}));this.reset();
 }
 reset(){this.mixer.stopAllAction();this.blends=[];this.current=null;this.elapsed=0;this.seen.clear();for(let i=0;i<this.bones.length;i++){this.bones[i].position.copy(this.rest[i].p);this.bones[i].quaternion.copy(this.rest[i].q);}this.capture();this.update('Idle',0);}
 capture(){for(let i=0;i<this.bones.length;i++){const bone=this.bones[i];if(!this.basePose[i])this.basePose[i]={p:bone.position.clone(),q:bone.quaternion.clone()};else{this.basePose[i].p.copy(bone.position);this.basePose[i].q.copy(bone.quaternion);}}}
 update(name,dt,{rate=1,time=null,loop=true}={}){
  if(!this.clips.has(name))name='Idle';for(let i=0;i<this.bones.length;i++){this.bones[i].position.copy(this.basePose[i].p);this.bones[i].quaternion.copy(this.basePose[i].q);}
  const step=Math.max(0,dt),clip=this.clips.get(name);
  const action=this.actions[name]??=this.mixer.clipAction(clip);
  if(name!==this.current){
   const old=this.actions[this.current],stride=locomotion.test(name)&&locomotion.test(this.current);
   // Carry the stride between strafing and forward motion. When input
   // interrupts a fade, start from the actual weights, never full strength.
   const start=stride?old.time/old.getClip().duration*clip.duration:old?0:this.phase;
   this.blends.length=0;
   for(const a of Object.values(this.actions))if(a.isScheduled()){
    this.blends.push({a,weight:a.getEffectiveWeight()});
   }
   const returning=this.blends.find(b=>b.a===action);
   if(returning&&action.paused&&!loop&&time===null){
    // Resume a recently interrupted one-shot from the start, even if it clamped.
    action.reset().setEffectiveWeight(returning.weight);
   }else if(!returning){
    action.reset().setEffectiveWeight(old?0:1).play();action.time=start;
    if(old)this.blends.push({a:action,weight:0});
   }
   action.setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1);
   action.clampWhenFinished=!loop;
   this.fadeSeconds=(locomotion.test(name)||name==='Jump') ? .085 : .14;
   this.current=name;this.elapsed=0;this.seen.add(name);
  }
  this.elapsed+=step;
  if(this.blends.length){
   const t=THREE.MathUtils.smoothstep(this.elapsed,0,this.fadeSeconds);
   for(const {a,weight} of this.blends){
    if(t===1&&a!==action)a.stop();
    else a.setEffectiveWeight(THREE.MathUtils.lerp(weight,a===action?1:0,t));
   }
   if(t===1)this.blends.length=0;
  }
  // Explicitly sampled poses (jump, fall, get-up) need only one evaluation.
  if(time!==null)action.time=THREE.MathUtils.clamp(time,0,clip.duration);
  action.setEffectiveTimeScale(time===null?rate:0);
  this.mixer.update(step);this.capture();this.root.updateWorldMatrix(true,true);this.relieveShoulders();
 }
 // Optional: turn both clavicles and upper arms outward/up (about the character's forward axis) so wide pauldrons clear the hood and chest.
 relieveShoulders(){const r=this.shoulderRelief;if(!r)return;
  for(const [name,angle] of[['B_L_Clavicle',r.clavicle],['B_R_Clavicle',-r.clavicle],['B_L_UpperArm',r.arm],['B_R_UpperArm',-r.arm]]){const b=this.nodes[name];if(!b||!angle)continue;b.parent.getWorldQuaternion(shoulderParent);shoulderTurn.setFromAxisAngle(shoulderAxis.set(0,0,1).applyQuaternion(this.root.getWorldQuaternion(shoulderRoot)),angle);b.quaternion.premultiply(shoulderParent.clone().invert().multiply(shoulderTurn).multiply(shoulderParent));}
  this.root.updateWorldMatrix(true,true);
 }
 world(name){return this.nodes[name].getWorldPosition(new THREE.Vector3());}
 point(bone,child,target){
  child.updateWorldMatrix(true,false);
  origin.setFromMatrixPosition(bone.matrixWorld);
  axis.setFromMatrixPosition(child.matrixWorld).sub(origin);goal.copy(target).sub(origin);
  if(axis.lengthSq()<1e-8||goal.lengthSq()<1e-8)return;
  bone.matrixWorld.decompose(origin,rotation,scale);
  bone.parent.matrixWorld.decompose(origin,parentRotation,scale);
  rotation.premultiply(delta.setFromUnitVectors(axis.normalize(),goal.normalize()));
  bone.quaternion.copy(parentRotation.invert()).multiply(rotation);
  bone.updateWorldMatrix(false,true);
 }
 arm(side,target){
  const upper=this.nodes['B_'+side+'_UpperArm'],lower=this.nodes['B_'+side+'_Forearm'],hand=this.nodes['B_'+side+'_Hand'];
  // Refresh only the chain being solved, including its ancestors. Reading
  // all three positions from that one walk avoids posing the entire crowd
  // again for each hand. point() updates attached geometry after each turn.
  hand.updateWorldMatrix(true,false);
  armStart.setFromMatrixPosition(upper.matrixWorld);
  elbow.setFromMatrixPosition(lower.matrixWorld);wrist.setFromMatrixPosition(hand.matrixWorld);
  const u=armStart.distanceTo(elbow),l=elbow.distanceTo(wrist);
  direction.copy(target).sub(armStart);
  const distance=THREE.MathUtils.clamp(direction.length(),Math.abs(u-l)+.001,u+l-.001);
  direction.normalize();
  pole.set(side==='L'?-1:1,.8,-.35).applyMatrix4(this.root.matrixWorld).sub(armStart);
  pole.addScaledVector(direction,-pole.dot(direction)).normalize();
  const along=(u*u-l*l+distance*distance)/(2*distance);
  bend.copy(armStart).addScaledVector(direction,along).addScaledVector(pole,Math.sqrt(Math.max(0,u*u-along*along)));
  reach.copy(armStart).addScaledVector(direction,distance);
  this.point(upper,lower,bend);this.point(lower,hand,reach);
 }
 syncArms(proxies){for(const[side,key]of [['L','l'],['R','r']]){const from=proxies['upperarm_'+key].getWorldPosition(new THREE.Vector3()),elbow=proxies['forearm_'+key].getWorldPosition(new THREE.Vector3()),hand=proxies['forearm_'+key].localToWorld(new THREE.Vector3(0,-.47,.05)),upper=this.nodes['B_'+side+'_UpperArm'],lower=this.nodes['B_'+side+'_Forearm'],end=this.nodes['B_'+side+'_Hand'];const origin=upper.getWorldPosition(new THREE.Vector3()),u=origin.distanceTo(lower.getWorldPosition(new THREE.Vector3())),l=lower.getWorldPosition(new THREE.Vector3()).distanceTo(end.getWorldPosition(new THREE.Vector3()));this.point(upper,lower,origin.clone().addScaledVector(elbow.clone().sub(from).normalize(),u));const at=lower.getWorldPosition(new THREE.Vector3());this.point(lower,end,at.addScaledVector(hand.sub(elbow).normalize(),l));}}
 hand(side='R'){return this.world('B_'+side+'_Hand');}
 rifle(matrix,{crouch=false,reload=false,recoil=0}={}){
  if(crouch){const feet=['B_L_Foot','B_R_Foot'].map(n=>this.world(n));this.nodes.B_Pelvis.position.y-=.22;this.root.updateWorldMatrix(true,true);for(let i=0;i<2;i++){const side=i?'R':'L',upper=this.nodes['B_'+side+'_Thigh'],lower=this.nodes['B_'+side+'_Calf'],foot=this.nodes['B_'+side+'_Foot'],a=this.world(upper.name),b=this.world(lower.name),end=this.world(foot.name),u=a.distanceTo(b),l=b.distanceTo(end),target=feet[i],delta=target.clone().sub(a),d=THREE.MathUtils.clamp(delta.length(),Math.abs(u-l)+.001,u+l-.001),dir=delta.normalize(),pole=this.root.localToWorld(new THREE.Vector3(0,.5,1)).sub(a);pole.addScaledVector(dir,-pole.dot(dir)).normalize();const along=(u*u-l*l+d*d)/(2*d),knee=a.clone().addScaledVector(dir,along).addScaledVector(pole,Math.sqrt(Math.max(0,u*u-along*along)));this.point(upper,lower,knee);this.point(lower,foot,target);}}
  if(recoil){this.nodes.B_Spine2.rotateZ(recoil*.025);this.root.updateWorldMatrix(true,true);}
  const right=new THREE.Vector3(-.10,1.29,.31).applyMatrix4(matrix),left=new THREE.Vector3(.025,reload?1.12:1.325,reload ? .40 : .53).applyMatrix4(matrix);this.arm('R',right);this.arm('L',left);
  // Keep the original rifle and muzzle in the supplied model's actual reach.
  const correction=this.hand('R').sub(right);if(correction.length()>.002){matrix.elements[12]+=correction.x;matrix.elements[13]+=correction.y;matrix.elements[14]+=correction.z;this.arm('R',right.add(correction));this.arm('L',left.add(correction));}

 }
 diagnostics(){return{source:this.metadata.source||'Explosive LLC',variant:this.variant,triangles:this.triangles,bones:this.bones.length,weighted:true,clip:this.current,seen:[...this.seen],hands:{left:this.hand('L').toArray(),right:this.hand('R').toArray()}};}
}
