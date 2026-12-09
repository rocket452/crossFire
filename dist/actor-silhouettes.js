import * as THREE from './vendor/three.module.js';
// Reserve stencil bit 2 for visible actors. GreaterDepth renders only the
// covered fragments, without tinting their visible faces or writing depth.
const BIT=2;
function material(color){return new THREE.MeshBasicMaterial({color,transparent:true,opacity:.88,depthTest:true,depthFunc:THREE.GreaterDepth,depthWrite:false,fog:false,toneMapped:false,stencilWrite:true,stencilRef:BIT,stencilFuncMask:BIT,stencilWriteMask:0,stencilFunc:THREE.NotEqualStencilFunc});}
function mark(source){source.renderOrder=10;for(const m of [].concat(source.material)){m.stencilWrite=true;m.stencilRef=BIT;m.stencilWriteMask=BIT;m.stencilFunc=THREE.AlwaysStencilFunc;m.stencilZPass=THREE.ReplaceStencilOp;}}
function setup(mesh){mesh.name='Through-cover actor silhouette';mesh.userData.actorSilhouette=true;mesh.renderOrder=101;mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=false;return mesh;}
export class ActorSilhouettes {
 constructor(options={}){this.perActor=!!options.perActor;this.actorMaterials=new Map();this.enemyMaterial=material('#791d26');this.civilianMaterial=material('#ffffff');this.registered=new WeakSet();this.occluders=new WeakSet();this.enemies=[];this.crowd=null;this.dark=new THREE.Color('#8c730c');this.warning=new THREE.Color('#d9a51b');this.flash=new THREE.Color('#b52d24');this.threatened=0;}
 // Visible opaque hero bodies block overlays; hidden bodies fail depth and do not mask buildings.
 occlude(actor){if(!actor?.root||this.occluders.has(actor.root))return;this.occluders.add(actor.root);actor.root.traverse(o=>{if(o.isMesh&&!o.userData.actorSilhouette&&[].concat(o.material).every(m=>!m.transparent&&m.depthWrite))mark(o);});}
 register(actor){if(!actor?.root||this.registered.has(actor))return;this.registered.add(actor);const sources=[];actor.root.traverse(o=>{if(o.isMesh&&!o.userData.actorSilhouette&&!o.material?.transparent)sources.push(o);});for(const source of sources){mark(source);const mat=this.materialFor(actor);const overlay=setup(source.isInstancedMesh?new THREE.InstancedMesh(source.geometry,mat,source.instanceMatrix.count):source.isSkinnedMesh?new THREE.SkinnedMesh(source.geometry,mat):new THREE.Mesh(source.geometry,mat));if(source.isSkinnedMesh){overlay.bind(source.skeleton,source.bindMatrix);overlay.bindMode=source.bindMode;}if(source.isInstancedMesh){overlay.instanceMatrix=source.instanceMatrix;overlay.count=source.count;}
  // A rigid overlay shares its source's geometry and transform, so it can be culled exactly like the source:
  // off-screen enemies then submit no overlay draws. Skinned and instanced overlays stay unculled.
  if(!source.isSkinnedMesh&&!source.isInstancedMesh)overlay.frustumCulled=source.frustumCulled;source.add(overlay);this.enemies.push({actor,source,overlay});}}
 // Per-actor materials (predator vision) let each enemy carry its own colour, e.g. by remaining health.
 materialFor(actor){if(!this.perActor)return this.enemyMaterial;let m=this.actorMaterials.get(actor);if(!m){m=this.enemyMaterial.clone();m.visible=this.enemyMaterial.visible;this.actorMaterials.set(actor,m);}return m;}
 tint(actor,color){this.actorMaterials.get(actor)?.color.set(color);}
 setEnemyVisibility(visible){this.enemyMaterial.visible=visible;for(const m of this.actorMaterials.values())m.visible=visible;}
 update(actors,evacuation,danger,time,occluders=[]){
  for(const actor of occluders)this.occlude(actor);
  this.enemies=this.enemies.filter(e=>{if(e.actor.faction==='argus'&&!e.actor.root.parent){e.overlay.removeFromParent();return false;}return true;});for(const actor of actors)this.register(actor);
  for(const e of this.enemies){let node=e.source;while(node&&node!==e.actor.root)node=node.parent;e.overlay.visible=!e.actor.dead&&e.actor.combatUnit?.alive!==false&&node===e.actor.root;}
  const source=evacuation?.people;if(source&&this.crowd?.source!==source){mark(source);const overlay=setup(new THREE.InstancedMesh(source.geometry,this.civilianMaterial,source.instanceMatrix.count));overlay.instanceMatrix=source.instanceMatrix;source.add(overlay);this.crowd={source,overlay};}
  this.threatened=0;if(!this.crowd)return;const {overlay}=this.crowd;let index=0;
  for(const c of evacuation.civilians){if(!c.unit.alive||c.unit.dashPhased)continue;const threat=danger.has(c.group||c);if(threat)this.threatened++;const color=threat?(Math.sin(time*Math.PI*6)>0?this.flash:this.warning):this.dark;for(let i=0;i<6;i++)overlay.setColorAt(index++,color);}
  // Keep one instanced draw and exactly the source's live/boarding/phase filtering.
  overlay.count=source.count;if(overlay.instanceColor)overlay.instanceColor.needsUpdate=true;
 }
 diagnostics(){return{enemyMeshes:this.enemyMaterial.visible?this.enemies.filter(e=>e.overlay.visible&&e.actor.root.visible).length:0,civilianInstances:this.crowd?.overlay.count||0,threatenedCivilians:this.threatened};}
}
