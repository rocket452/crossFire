import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
const root=new URL('../dist/',import.meta.url).href;
const T=await import(root+'vendor/three.module.js');
const {LavaSpawn,LAVA_MONSTER,MAGMA_BALL_MATERIAL,skinLavaMonsterGeometry,makeBasaltSpawn}=await import(root+'mission3-volcano.js?v=bombfx-1');
const {UnitDamage}=await import(root+'combat-collision.js');
const damage=new UnitDamage(),scene=new T.Scene();
const spawn=new LavaSpawn(scene,damage,{id:'s',position:{x:0,y:0,z:0},getTargets:()=>[],hurtHeroes:()=>{}});
// Without the model file (public checkouts, node) the glowing-orb placeholder is used.
assert.equal(spawn.model,undefined);assert.equal(spawn.placeholder.length,3);assert.equal(spawn.hitY,1.5);assert.equal(spawn.root.scale.x,1.5,'magma spawn is 50% bigger');
assert.equal(spawn.combatUnit.shapes,spawn.shapes,'the registered combat unit uses the lava spawn hit collider');
assert.equal(damage.hurt(spawn.combatUnit,25,new T.Vector3()),25,'the combat system can damage the lava spawn');assert.equal(spawn.combatUnit.health,975);
// Rigging adds normalized weights to the real mesh geometry and binds it to the procedural bone hierarchy.
const model={...skinLavaMonsterGeometry(new T.BoxGeometry(1,.8,1,10,10,10)),material:new T.MeshBasicMaterial()};
assert(Math.abs(model.geometry.boundingBox.getSize(new T.Vector3()).y-LAVA_MONSTER.height)<1e-5);
assert.equal(model.geometry.attributes.skinIndex.count,model.geometry.attributes.position.count);
assert.equal(model.geometry.attributes.skinWeight.count,model.geometry.attributes.position.count);
for(let i=0;i<model.geometry.attributes.skinWeight.count;i++){
const weights=model.geometry.attributes.skinWeight,indices=model.geometry.attributes.skinIndex;
const total=weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i);
assert(Math.abs(total-1)<1e-5,'vertex weights normalize');for(let k=0;k<4;k++)assert(indices.getComponent(i,k)<27,'skin index addresses a real rig joint');
}
spawn.useModel(model);
assert(spawn.model?.isSkinnedMesh&&spawn.model.geometry===model.geometry&&spawn.model.material===model.material,'actual geometry is skinned and shared');
assert.equal(spawn.placeholder.length,0);assert.equal(spawn.model.scale.y,1);
assert.equal(spawn.shapes[0].half.y,LAVA_MONSTER.height/2*1.5);
spawn.useModel(model);assert.equal(spawn.root.children.length,2,'a second swap is ignored (rig root and model)');
// Updating keeps the hit box centred on the model and it still faces the player.
spawn.update(.1,1,{x:10,y:0,z:0});
assert(Math.abs(spawn.shapes[0].center.y-(spawn.root.position.y+LAVA_MONSTER.height/2*1.5))<1e-9);
assert(Math.abs(spawn.root.rotation.y-Math.PI/2)<1e-9);
assert(Math.abs(spawn.rig.upperLegL.rotation.x)>0,'walking animates the weighted leg bones');
const headIndex=spawn.model.skeleton.bones.findIndex(b=>b.name==='head'),skinIndex=spawn.model.geometry.attributes.skinIndex,skinWeight=spawn.model.geometry.attributes.skinWeight;
let weightedVertex=-1,weightedAmount=0;for(let i=0;i<skinIndex.count;i++)for(let k=0;k<4;k++)if(skinIndex.getComponent(i,k)===headIndex&&skinWeight.getComponent(i,k)>weightedAmount){weightedVertex=i;weightedAmount=skinWeight.getComponent(i,k);}
assert(weightedVertex>=0&&weightedAmount>.1,'head vertices are weighted to a moving bone');
const before=new T.Vector3(),after=new T.Vector3();spawn.model.skeleton.update();spawn.model.getVertexPosition(weightedVertex,before);
spawn.rig.head.rotation.x+=.2;spawn.root.updateWorldMatrix(true,true);spawn.model.skeleton.update();spawn.model.getVertexPosition(weightedVertex,after);
assert(before.distanceTo(after)>.01,'posing deforms a weighted mesh vertex');
const oldHand=spawn.handAttachments.R.getWorldPosition(new T.Vector3());
spawn.throwFireball({x:10,y:0,z:0});
const fireball=spawn.fireballs[0],newHand=spawn.handAttachments.R.getWorldPosition(new T.Vector3());
assert(fireball.mesh.position.distanceTo(newHand)<.36,'fireball launches from the animated weighted hand attachment');
assert(oldHand.distanceTo(newHand)>.1,'throw pose moves the real hand attachment');
spawn.recordHit();spawn.update(.01,1.1,{x:10,y:0,z:0});assert(spawn.root.scale.x>1.5&&spawn.root.scale.x<1.8,'hit flash pulses gently on the model');
spawn.destroy();assert.equal(spawn.dead,true);
console.log('PASS lava spawn weighted rig, walk/throw animation, hand attachment, hit box and flash');
{ // Magma balls: twice the old 0.34 radius, rolling along the ground toward the player, tumbling, scorching heroes they pass through.
 const hits=[],sc=new T.Scene(),groundHeight=(x,z)=>x*.1,s2=new LavaSpawn(sc,{add:()=>({alive:true})},{id:'m',position:{x:0,y:0,z:0},groundHeight,getTargets:()=>[],hurtHeroes:(p,r,d)=>hits.push([p.clone(),r,d])});
 s2.throwFireball({x:20,y:0,z:0});const b=s2.fireballs[0];
 assert(b.mesh.geometry.parameters.radius*b.mesh.scale.x>=.68-1e-9,'magma ball is twice the old fireball radius');
 const r0=b.mesh.quaternion.clone();for(let i=0;i<30;i++)s2.update(1/60,i/60,{x:20,y:0,z:0});
 assert(b.mesh.position.x>5&&Math.abs(b.mesh.position.y-(groundHeight(b.mesh.position.x,b.mesh.position.z)+.68))<1e-6,'it follows the terrain at its rolling radius instead of floating above the ground');
 assert(b.mesh.quaternion.angleTo(r0)>.5,'and tumbles as it rolls');assert(hits.length>=1,'it scorches while rolling through');
 for(let i=0;i<400;i++)s2.update(1/60,10+i/60,{x:20,y:0,z:0});assert.equal(s2.fireballs.length,s2.fireballs.filter(f=>f.life>0).length,'burnt-out balls are removed');
 console.log('PASS rolling magma balls');
}
{const sc=new T.Scene(),u={alive:true,health:1000,maxHealth:1000},s3=new LavaSpawn(sc,{add:(id,k,e,hp)=>{u.maxHealth=u.health=hp;return u;}},{id:'h',position:{x:0,y:0,z:0},getTargets:()=>[],hurtHeroes:()=>{}});
 assert.equal(u.maxHealth,1000,'a lava spawn has a Bruiser\'s 1000 HP');s3.update(1/60,0,{x:10,y:0,z:0});
 assert(!s3.barFill&&!s3.barBack,'a lava spawn has no health bar object');assert(!s3.root.children.some(c=>c.isSprite),'and no sprites in its hierarchy');console.log('PASS lava spawn HP and no health bar');}
 {
  const asset=new URL('../dist/city-assets/licensed-robots/magma-ball-material.glb',import.meta.url);
  if(!existsSync(asset)){console.log('SKIP private magma-ball material validation; runtime asset is absent');}
  else{
   const glb=readFileSync(asset);assert.equal(glb.toString('ascii',0,4),'glTF');
   const jsonLength=glb.readUInt32LE(12),gltf=JSON.parse(glb.toString('utf8',20,20+jsonLength)),material=gltf.materials[0],primitive=gltf.meshes[0].primitives[0];
   assert(MAGMA_BALL_MATERIAL.url.includes('licensed-robots/magma-ball-material.glb'),'runtime loads the generated private material');
   assert(material.emissiveTexture&&material.normalTexture,'magma material includes baked emissive and normal maps');
   assert(gltf.extensionsUsed?.includes('KHR_materials_emissive_strength'),'the source emission strength is preserved');
   assert(primitive.attributes.POSITION!==undefined&&primitive.attributes.TEXCOORD_0!==undefined,'rolling ball mesh has positions and baked UVs');
   assert.equal(gltf.images.length,2,'the private GLB embeds both baked textures');
   console.log('PASS private baked magma-ball material');
  }
 }
{
 const asset=new URL('../dist/city-assets/licensed-robots/lava-monster.glb',import.meta.url);
 if(!existsSync(asset)){console.log('SKIP private lava monster GLB validation; runtime asset is absent');}
 else{
  const glb=readFileSync(asset);assert.equal(glb.toString('ascii',0,4),'glTF');
  const jsonLength=glb.readUInt32LE(12),gltf=JSON.parse(glb.toString('utf8',20,20+jsonLength)),binaryStart=28+jsonLength;
  const primitive=gltf.meshes[0].primitives[0],readAccessor=(index,read,size)=>{
   const accessor=gltf.accessors[index],view=gltf.bufferViews[accessor.bufferView],offset=binaryStart+(view.byteOffset||0)+(accessor.byteOffset||0),components=accessor.type==='VEC3'?3:1,values=new Array(accessor.count*components);
   for(let i=0;i<values.length;i++)values[i]=read.call(glb,offset+i*size);
   return values;
  };
  const positionAccessor=gltf.accessors[primitive.attributes.POSITION],positions=readAccessor(primitive.attributes.POSITION,Buffer.prototype.readFloatLE,4);
  const indexAccessor=gltf.accessors[primitive.indices],indices=readAccessor(primitive.indices,Buffer.prototype.readUInt16LE,2);
  assert.equal(positionAccessor.type,'VEC3');assert.equal(indexAccessor.componentType,5123);
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(new T.Uint16BufferAttribute(indices,1));
  // Match the orientation applied by GLTFLoader before weighting.
  const node=gltf.nodes.find(n=>n.mesh===0);
  if(node.rotation)geometry.applyQuaternion(new T.Quaternion().fromArray(node.rotation));
  const model={...skinLavaMonsterGeometry(geometry),material:new T.MeshBasicMaterial()},sc=new T.Scene(),actor=new LavaSpawn(sc,{add:()=>({alive:true})},{id:'private-model',position:{x:0,y:0,z:0},getTargets:()=>[],hurtHeroes:()=>{}});
  actor.useModel(model);assert(actor.model.isSkinnedMesh);assert.equal(actor.model.geometry.attributes.position.count,positionAccessor.count);
  assert.equal(actor.model.skeleton.bones.length,27);
  const bone=actor.model.skeleton.bones.findIndex(b=>b.name==='upperLegR'),skinI=actor.model.geometry.attributes.skinIndex,skinW=actor.model.geometry.attributes.skinWeight;
  const pos=model.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
    if(pos.getY(i)>.06*LAVA_MONSTER.height)continue;
    const foot=pos.getX(i)>0?'footR':'footL';
    assert.equal(actor.model.skeleton.bones[skinI.getX(i)].name,foot,'all sole vertices follow their own ankle');
    assert.equal(skinW.getX(i),1);
  }
  let vertex=-1,weight=0;for(let i=0;i<skinI.count;i++)for(let k=0;k<4;k++)if(skinI.getComponent(i,k)===bone&&skinW.getComponent(i,k)>weight){vertex=i;weight=skinW.getComponent(i,k);}
  assert(vertex>=0&&weight>.1,'supplied mesh has vertices weighted to the moving leg');
  const before=new T.Vector3(),after=new T.Vector3();actor.model.skeleton.update();actor.model.getVertexPosition(vertex,before);
  actor.walkBlend=1;actor.walkPhase=.7;actor.animateRig();actor.root.updateWorldMatrix(true,true);actor.model.skeleton.update();actor.model.getVertexPosition(vertex,after);
  assert(before.distanceTo(after)>.005,'walking deforms a weighted vertex in the supplied mesh');
  for(const side of ['R','L']){actor.nextThrowSide=side;actor.throwFireball({x:10,y:0,z:0});const hand=actor.handAttachments[side].getWorldPosition(new T.Vector3());assert(actor.handAttachments[side].parent===actor.rig['hand'+side]);assert(actor.fireballs[actor.fireballs.length-1].mesh.position.distanceTo(hand)<.36,'projectile launches from each weighted hand attachment');}
  actor.destroy();console.log('PASS private lava monster GLB rig, deformation and both hand attachments');
 }
}

// The public creature uses the same articulated gait and alternating throw cycle.
{
 const model=makeBasaltSpawn();
 const actor=new LavaSpawn(new T.Scene(),new UnitDamage(),{
  id:'basalt',position:{x:3,y:2,z:-7},groundHeight:()=>2
 });
 actor.useModel(model);
 const target={x:3,z:80};
 actor.throwClock=10;
 actor.walkBlend=1;
 const ankle=()=>actor.rig.footL.getWorldPosition(new T.Vector3());
 actor.animateRig();
 const start=ankle();
 for(let i=0;i<16;i++){
  actor.update(1/60,i/60,target);
  assert(ankle().distanceTo(start)<.002,'support foot stays planted through stance');
 }
 assert.equal(actor.root.position.y,2);
 actor.throwClock=.5;
 for(let i=0;i<12;i++)actor.update(1/60,i/60,target);
 assert(actor.windup>.4&&actor.fireballs.length===0,'anticipation precedes release');
 for(let i=0;i<19;i++)actor.update(1/60,i/60,target);
 assert.equal(actor.fireballs.length,1);
 assert.equal(actor.throwSide,'R');
 const q=actor.rig.shoulderR.quaternion.clone();
 for(let i=0;i<50;i++)actor.animateRig();
 assert(q.angleTo(actor.rig.shoulderR.quaternion)<1e-6,'reapplying the pose never compounds shoulder roll');
 for(let i=0;i<40;i++)actor.update(1/60,i/60,target);
 assert.equal(actor.attackStrength,0);
 assert(Math.abs(actor.rig.shoulderR.rotation.z)<.04);
 actor.throwFireball(target);
 assert.equal(actor.throwSide,'L');
 assert.equal(actor.fireballs.length,2);
 actor.destroy();
 console.log('PASS public basalt model, stance, windup, alternating release and recovery');
}
