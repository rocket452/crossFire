import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from '../dist/vendor/three.module.js';
import {buildPyroclast} from '../dist/pyroclast-model.js';
import {PyroclastRig} from '../dist/pyroclast-rig.js';
import {PYROCLAST} from '../dist/pyroclast-config.js';
import {texturedMaterial} from '../dist/textured-body.js';
import {applyTexturedPyroclast} from '../dist/pyroclast-textured.js';
import {PYROCLAST_JOINTS,NOMINAL_HEIGHT} from '../source/build_pyroclast_glb.mjs';

function makeSyntheticTexturedGltf({withEmissiveMap=true}={}){
 const names=Object.keys(PYROCLAST_JOINTS);
 const bones=names.map(name=>({name,matrixInverse:new THREE.Matrix4().makeTranslation(...PYROCLAST_JOINTS[name][1]).invert()}));
 // Include vertices at mask/eye level (y=1.48), flame crown tip (y=1.78), chest, arms, legs, coat
 const coords=[
  0,1.48,0.16,  // helmet / eyes (original mask)
  0.08,1.78,0.10, // flame tip above HAIR_LINE (full height)
  0,1.15,0.15,  // chest
  0.55,1.20,0.10, // left wrist
  -0.55,1.20,0.10, // right wrist
  0.16,0.50,0.10, // left leg
  -0.25,0.45,-0.12, // coat
 ];
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
 geo.setIndex([0,1,2,2,3,4,4,5,6]);
 const skeleton={bones:bones.map(b=>({name:b.name})),boneInverses:bones.map(b=>b.matrixInverse)};
 const tex=new THREE.DataTexture(new Uint8Array([255,140,20,255]),1,1);
 const mat=new THREE.MeshStandardMaterial({
  map:tex,
  ...(withEmissiveMap?{emissiveMap:new THREE.DataTexture(new Uint8Array([255,180,30,255]),1,1)}:{})
 });
 const skinned=new THREE.SkinnedMesh(geo,mat);
 skinned.name='Synthetic Pyroclast';
 skinned.skeleton=skeleton;
 const scene=new THREE.Group();
 scene.add(skinned);
 return {scene,mesh:skinned};
}

test('texturedMaterial preserves selective emissiveMap and supports fallback diffuse emissive', () => {
 const map=new THREE.DataTexture(new Uint8Array([100,100,100,255]),1,1);
 const selectiveEmissive=new THREE.DataTexture(new Uint8Array([255,120,20,255]),1,1);

 const mSelective=texturedMaterial(new THREE.MeshStandardMaterial({map,emissiveMap:selectiveEmissive}),{glow:1.15});
 assert.equal(mSelective.emissiveMap,selectiveEmissive);
 assert.equal(mSelective.userData.selectiveEmissive,true);
 assert.equal(mSelective.emissive.r,1);
 assert.equal(mSelective.emissiveIntensity,1.15);

 const mFallback=texturedMaterial(new THREE.MeshStandardMaterial({map}),{glow:.35});
 assert.equal(mFallback.emissiveMap,map);
 assert.equal(mFallback.userData.selectiveEmissive,false);
 assert.ok(Math.abs(mFallback.emissive.r-.35)<1e-6);
});

test('applyTexturedPyroclast preserves mask/helmet geometry, toggles looks, modulates heat & flash, and constrains pose limits', () => {
 const model=buildPyroclast(PYROCLAST.height);
 const gltf=makeSyntheticTexturedGltf({withEmissiveMap:true});
 const t=applyTexturedPyroclast(model,gltf,PYROCLAST.height);

 assert.ok(t.body.visible,'textured body becomes active');
 assert.ok(t.hidden.every(m=>!m.visible),'rigid procedural parts hide when textured is active');
 assert.ok(model.hitShapes&&model.hitShapes.length===3,'custom hitShapes applied');

 // Each spawn must preserve the source crown and use the actual segment
 // lengths in world space rather than applying the body scale twice.
 const pos=t.body.geometry.attributes.position;
 const expectedScale=PYROCLAST.height/NOMINAL_HEIGHT;
 assert.ok(Math.abs(pos.getY(0)-1.48*expectedScale)<1e-4);
 assert.ok(Math.abs(pos.getY(1)-1.78*expectedScale)<1e-4);
 assert.ok(Math.abs(gltf.mesh.geometry.attributes.position.getY(1)-1.78)<1e-5);
 for(const key of ['elbowL','handL','kneeL','ankleL','elbowR','handR','kneeR','ankleR']){
  const [parent,end]=PYROCLAST_JOINTS[key];
  const start=PYROCLAST_JOINTS[parent][1];
  const expected=new THREE.Vector3(...start).distanceTo(new THREE.Vector3(...end))*expectedScale;
  const world=k=>model.parts[k].getWorldPosition(new THREE.Vector3());
  assert.ok(Math.abs(world(key).distanceTo(world(parent))-expected)<1e-5,key+' length');
 }

 // Verify heat modulation dims during burnout & brightens during dash/fury, and hit flash turns red
 t.updateHeat(0.28);
 const burnoutIntensity=t.body.material.emissiveIntensity;
 t.updateHeat(1.45);
 const furyIntensity=t.body.material.emissiveIntensity;
 assert.ok(furyIntensity>burnoutIntensity*1.8,`fury glow (${furyIntensity.toFixed(2)}) brighter than burnout (${burnoutIntensity.toFixed(2)})`);
 t.flash(1);
 assert.ok(t.body.material.emissive.g<t.body.material.emissive.r*.5,'hit flash tints emissive red');
 t.flash(0);
 assert.ok(Math.abs(t.body.material.emissive.g-1)<1e-6,'clearing flash restores neutral white emissive multiplier');

 // Verify set(false) restores original procedural body and hitShapes
 t.set(false);
 assert.equal(t.body.visible,false);
 assert.equal(model.hitShapes,null);
 assert.ok(t.hidden.some(m=>m.visible),'original parts restore visibility');
 t.set(true);
 assert.equal(t.body.visible,true);

 // Drive all attack/motion states with PyroclastRig + limitLegs and ensure clean athletic bounds
 const rig=new PyroclastRig(model);
 const ctxs=[
  {name:'hover',state:{name:'pause',t:0.5,duration:2},attack:null,localVel:new THREE.Vector3(0,0,10)},
  {name:'fireball_cock',state:{name:'windup',t:0.9,duration:1},attack:'fireballs',throw:{last:null,next:'R',untilNext:.2,remaining:3}},
  {name:'fireball_thrust',state:{name:'attack',t:0.2,duration:1.5},attack:'fireballs',throw:{last:{hand:'R',time:0.15},next:'L',untilNext:.3,remaining:2}},
  {name:'tornado_raise',state:{name:'windup',t:0.9,duration:1},attack:'tornadoes',throw:{last:null,next:'R',untilNext:Infinity,remaining:0}},
  {name:'tornado_slam',state:{name:'attack',t:0.4,duration:1.2},attack:'tornadoes',throw:{last:null,next:'R',untilNext:Infinity,remaining:0}},
  {name:'meteor_gather',state:{name:'attack',t:PYROCLAST.meteors.spawnSeconds+PYROCLAST.meteors.gatherSeconds*.8,duration:9},attack:'meteors',meteors:PYROCLAST.meteors,throw:{last:null,next:'R',untilNext:Infinity,remaining:0}},
  {name:'burnout',state:{name:'pause',t:0,duration:1e9},attack:null,burnedOut:true,stunned:true},
 ];
 for(const c of ctxs){
  rig.reset();
  for(let i=0;i<24;i++){
   rig.update(1/60,{
    t:i/60,mode:'flying',stunned:false,burnedOut:false,dashing:false,dashPending:0,dashLocalDir:null,reignite:0,
    localVel:new THREE.Vector3(),localAccel:new THREE.Vector3(),thrust:.7,look:{pitch:.1,yaw:0},...c,
   });
  }
  t.limitLegs();
  for(const s of ['L','R']){
   const sh=model.parts['shoulder'+s],el=model.parts['elbow'+s],hd=model.parts['hand'+s];
   assert.ok(Number.isFinite(sh.rotation.x)&&Number.isFinite(el.rotation.x)&&Number.isFinite(hd.rotation.z),`${c.name} ${s} finite rotations`);
   assert.ok(el.rotation.x>=-1.55-1e-6,`${c.name} elbow${s} clamped (${el.rotation.x.toFixed(2)})`);
   if(sh.rotation.x<-1.8)assert.ok(Math.abs(sh.rotation.z)>=.3-1e-6,`${c.name} overhead shoulder${s} clears crown`);
  }
 }
});

test('PYROCLAST_JOINTS match source/build_textured_procedural.py Pyroclast config', () => {
 const pySrc=fs.readFileSync(new URL('../source/build_textured_procedural.py',import.meta.url),'utf8');
 for(const name of ['shoulderL','elbowL','handL','hipL','kneeL','ankleL']){
  const m=pySrc.match(new RegExp(`'${name}':\\s*\\([^,]+,\\s*\\(([^)]+)\\)`));
  assert.ok(m,`Python PYRO_LEFT defines ${name}`);
  const coords=m[1].split(',').map(v=>Number(v.trim()));
  const expected=PYROCLAST_JOINTS[name][1];
  for(let i=0;i<3;i++)assert.ok(Math.abs(coords[i]-expected[i])<1e-6,`${name}[${i}] matches (${coords[i]} vs ${expected[i]})`);
 }
});

const privateGlbPath=path.resolve(process.cwd(),'dist/city-assets/licensed-characters/pyroclast-model.glb');
test('packaged private pyroclast-model.glb (if present) has calibrated rig, textures, and independent coat and plume weights', {skip:!fs.existsSync(privateGlbPath)}, () => {
 const buf=fs.readFileSync(privateGlbPath);
 assert.equal(buf.toString('ascii',0,4),'glTF');
 const jsonLen=buf.readUInt32LE(12);
 const gltf=JSON.parse(buf.subarray(20,20+jsonLen).toString('utf8'));
 const bin=buf.subarray(28+jsonLen);

 assert.equal(gltf.skins.length,1);
 const jointNames=gltf.skins[0].joints.map(i=>gltf.nodes[i].name);
 assert.deepEqual(jointNames,Object.keys(PYROCLAST_JOINTS));
 const prim=gltf.meshes[0].primitives[0];
 const posAcc=gltf.accessors[prim.attributes.POSITION];
 assert.ok(Math.abs(posAcc.max[1]-NOMINAL_HEIGHT)<0.02,`mesh height normalized (${posAcc.max[1].toFixed(3)} m)`);
 assert.ok(Math.abs(posAcc.min[1])<0.02,`feet rest at y=0 (${posAcc.min[1].toFixed(3)} m)`);

 const mat=gltf.materials[0];
 assert.ok(mat.pbrMetallicRoughness?.baseColorTexture,'has baseColorTexture');
 assert.ok(mat.emissiveTexture,'has baked selective emissiveTexture');
 assert.equal(mat.extensions?.KHR_materials_specular,undefined,'no boosted specular extension');

 // Verify every vertex has normalized weights summing to 1 and the coat remains independent of the legs
 const readVec=(accIdx)=>{
  const acc=gltf.accessors[accIdx],bv=gltf.bufferViews[acc.bufferView];
  const off=(bv.byteOffset||0)+(acc.byteOffset||0);
  const Ctor=acc.componentType===5126?Float32Array:Uint16Array;
  return new Ctor(bin.buffer,bin.byteOffset+off,acc.count*4);
 };
 const readPos=(accIdx)=>{
  const acc=gltf.accessors[accIdx],bv=gltf.bufferViews[acc.bufferView];
  const off=(bv.byteOffset||0)+(acc.byteOffset||0);
  return new Float32Array(bin.buffer,bin.byteOffset+off,acc.count*3);
 };
 const pos=readPos(prim.attributes.POSITION);
 const jnt=readVec(prim.attributes.JOINTS_0);
 const wgt=readVec(prim.attributes.WEIGHTS_0);
 const pelvisIdx=jointNames.indexOf('pelvis');
 const coatBones=new Set(['pelvis','hemL','hemR'].map(name=>jointNames.indexOf(name)));
 let backCoatPinned=0,backCoatTotal=0,legTotal=0,legPinnedWrongly=0;
 for(let i=0;i<posAcc.count;i++){
  const wSum=wgt[i*4]+wgt[i*4+1]+wgt[i*4+2]+wgt[i*4+3];
  assert.ok(Math.abs(wSum-1)<1e-3,`vertex ${i} weights normalized (${wSum})`);
  const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2];
  if(y>0.28&&y<0.80&&z<-0.14){
   backCoatTotal++;
   let cloth=0;
   for(let k=0;k<4;k++)if(coatBones.has(jnt[i*4+k]))cloth+=wgt[i*4+k];
   if(cloth>.999)backCoatPinned++;
  }
  if(y>0.22&&y<0.65&&z>-0.04&&z<0.19&&Math.abs(x)<0.19){
   legTotal++;
   if(jnt[i*4]===pelvisIdx&&wgt[i*4]>0.90)legPinnedWrongly++;
  }
 }
 for(const name of ['hemL','hemR','plume']){
  const idx=jointNames.indexOf(name);
  assert.ok(jnt.some((j,i)=>j===idx&&wgt[i]>.9),name+' drives the mesh');
 }
 assert.ok(backCoatTotal>200&&backCoatPinned===backCoatTotal,`coat uses only independent hem and belt weights (${backCoatPinned}/${backCoatTotal})`);
 assert.ok(legTotal>1000&&legPinnedWrongly===0,`zero leg/knee/shin vertices pinned to pelvis (${legPinnedWrongly}/${legTotal})`);
});

test('the live gloves and boots follow the rig through releases at desktop frame rates', {skip:!fs.existsSync(privateGlbPath)},async()=>{
 const {Pyroclast}=await import('../dist/pyroclast.js');
 // Load the actual skin and geometry in Node without browser-only image decoding.
 const buf=fs.readFileSync(privateGlbPath),jsonLen=buf.readUInt32LE(12);
 const json=JSON.parse(buf.subarray(20,20+jsonLen));
 const prim=json.meshes[0].primitives[0];
 const read=(id,size)=>{
  const acc=json.accessors[id],view=json.bufferViews[acc.bufferView];
  const Type=acc.componentType===5126?Float32Array:Uint16Array;
  return new Type(buf.buffer,buf.byteOffset+28+jsonLen+(view.byteOffset||0)+(acc.byteOffset||0),acc.count*size);
 };
 const geo=new THREE.BufferGeometry();
 for(const [name,id,size] of [['position','POSITION',3],['skinIndex','JOINTS_0',4],['skinWeight','WEIGHTS_0',4]]){
  geo.setAttribute(name,new THREE.BufferAttribute(read(prim.attributes[id],size),size));
 }
 const mesh=new THREE.SkinnedMesh(geo,new THREE.MeshStandardMaterial());
 const skin=json.skins[0],matrices=read(skin.inverseBindMatrices,16);
 mesh.skeleton={bones:skin.joints.map(i=>({name:json.nodes[i].name})),
  boneInverses:skin.joints.map((_,i)=>new THREE.Matrix4().fromArray(matrices,i*16))};
 const target={id:'hero',team:'hero',alive:true,shapes:[{center:new THREE.Vector3(0,4,42)}]};
 const damage={units:[],add(id,team,entity,health){return {id,team,entity,health,maxHealth:health,alive:true,shapes:[]};}};
 const hero=new Pyroclast(new THREE.Scene(),damage,{texturedModel:{scene:mesh},getTargets:()=>[target]});
 const {body}=hero.model.textured,parts=hero.model.parts;
 const near=(bone,point)=>{
  const idx=body.skeleton.bones.indexOf(parts[bone]);
  let distance=Infinity;
  const v=new THREE.Vector3();
  for(let i=0;i<geo.attributes.position.count;i++){
   if(geo.attributes.skinIndex.getX(i)!==idx)continue;
   body.localToWorld(body.getVertexPosition(i,v));
   distance=Math.min(distance,v.distanceTo(point));
  }
  assert.ok(distance<.17,bone+' attachment distance '+distance);
 };
 for(const hz of [30,60,120]){
  hero.spawn(new THREE.Vector3(0,1,0));hero.target=target;hero.beginAttack('fireballs');
  const dt=1/hz,hands=[];
  for(let f=0;f<2.4*hz;f++){
   const key=hero.nextHand,previous=hero.fired;
   hero.time+=dt;hero.updateBrain(dt);
   if(hero.fired>previous){
    hands.push(key);
    const palm=hero.handPosition(key);
    assert.ok(palm.distanceTo(hero.fireballs.at(-1).position)<1e-5);
    const shoulder=parts['shoulder'+key].getWorldPosition(new THREE.Vector3());
    assert.ok(palm.z-shoulder.z>.75,'throwing arm extends by release at '+hz+' Hz');
    near('hand'+key,palm);
    for(const side of ['L','R'])near('ankle'+side,parts['ankle'+side].localToWorld(new THREE.Vector3(0,-.15,.04)));
   }
   hero.animate(dt);hero.sync();
  }
  assert.deepEqual(hands,['R','L','R']);
 }
});
