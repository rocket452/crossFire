// Bakes Quaternius' Universal Animation Library 2 sword clips (Standard pack, CC0) into Astra Ronin pose channels.
//   node source/ual2/bake_ronin_swords.mjs path/to/UAL2_Standard.glb > dist/astra-ronin-ual2.js
// The UAL2 rig (UE-mannequin bones, T-pose rest, facing +z, right hand at -x) is retargeted onto the Ronin's channel rig
// (identity binds, arms hanging down, its sword arm at +x) by world-space rotation deltas:
//   G_ronin(t) = mirrorX( G_src(t) * G_src(rest)^-1 ) * A,  A = the Ronin rest -> T-pose turn (arms +-90 deg about z),
// then each Ronin node's local rotation (its bind is identity) is stored as a quaternion, sign-continuous frame to
// frame. (Euler channels would flip through gimbal lock in the spins and overhead swings.)
// The blade needs no channel: the UAL2 grip axis (the pinky-to-index knuckle line, +z in the T-pose) and the Ronin's
// blade axis (+z with the arm down) coincide once the arm is turned out. The pelvis height drives frameP.
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
globalThis.self??=globalThis;
const THREE=await import('../../dist/vendor/three.module.js');const {GLTFLoader}=await import('../../dist/vendor/GLTFLoader.js');
const file=process.argv[2];if(!file){console.error('usage: node bake_ronin_swords.mjs UAL2_Standard.glb');process.exit(1);}
const bytes=fs.readFileSync(file),gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const FPS=30,scene=gltf.scene;
// Chains of source windows [clip, from, to] (seconds), baked contiguously so the Euler unwrap runs across them.
// The overhead is Regular_Combo's opening: the blade raised straight up, then cut down across the front and held low.
// (Heavy_Combo's leap holds the blade flat behind, and its slam folds the body over the blade, hiding it on the Ronin.)
const CHAINS={
 sweep:{windup:['Sword_Regular_A',0,.4],cut:['Sword_Regular_B',.06,.25],follow:['Sword_Regular_B',.25,.45]},
 overhead:{windup:['Sword_Regular_Combo',.1,.5],cut:['Sword_Regular_Combo',.5,.72],follow:['Sword_Regular_Combo',.72,.77]},
 wave:{windup:['Sword_Regular_Combo',.1,.5],cut:['Sword_Regular_Combo',.5,.75],back:['Sword_Regular_Combo',.75,1.45],cut2:['Sword_Regular_Combo',1.45,1.7],follow:['Sword_Regular_Combo',1.7,2]},
 dash:{coil:['Sword_Dash',0,.42],run:['Sword_Dash',.42,.9],slash:['Sword_Regular_B',.06,.25],skid:['Sword_Regular_B',.25,.45]}
};
const R='right-upper-arm',RF='right-lower-arm',RW='right-wrist',L='left-upper-arm',LF='left-lower-arm',LW='left-wrist';
export const JOINTS=['frameR','torso','neck','head',R,RF,RW,L,LF,LW];
// Ronin node -> [source bone, parent node, rest turn].
const zTurn=a=>new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),a),I=new THREE.Quaternion();
const MAP={frameR:['pelvis',null,I],torso:['spine_03','frameR',I],neck:['neck_01','torso',I],head:['Head','neck',I],
 [R]:['upperarm_r','torso',zTurn(Math.PI/2)],[RF]:['lowerarm_r',R,zTurn(Math.PI/2)],[RW]:['hand_r',RF,zTurn(Math.PI/2)],
 [L]:['upperarm_l','torso',zTurn(-Math.PI/2)],[LF]:['lowerarm_l',L,zTurn(-Math.PI/2)],[LW]:['hand_l',LF,zTurn(-Math.PI/2)]};
const bone=n=>{const b=scene.getObjectByName(n);if(!b)throw Error('UAL2 bone missing: '+n);return b;};
scene.updateMatrixWorld(true);
const rest={};for(const [,[b]] of Object.entries(MAP))rest[b]=bone(b).getWorldQuaternion(new THREE.Quaternion());
const pelvisRest=bone('pelvis').getWorldPosition(new THREE.Vector3());
// Check the grip axis claim: the pinky-to-index knuckle line in the T-pose runs along +z.
{const a=bone('index_01_r').getWorldPosition(new THREE.Vector3()).sub(bone('pinky_01_r').getWorldPosition(new THREE.Vector3())).normalize();if(a.z<.95)throw Error('UAL2 grip axis is not +z: '+a.toArray());}
const mirror=q=>new THREE.Quaternion(q.x,-q.y,-q.z,q.w);
const mixer=new THREE.AnimationMixer(scene);
// Vertical pelvis travel maps 1:1 at the Ronin's scale (about 5.2 frame units per metre), kept within the depth its
// own keyed poses use (the source's squats and leaps would buckle or lift the planted legs); sideways and fore-aft
// travel is damped because the planted-feet IK carries the stance.
const SCALE=5.2,DRIFT=.35,LOW=-1.4,HIGH=0;
function frame(clip,t){
 mixer.stopAllAction();const action=mixer.clipAction(clip);action.reset().play();mixer.setTime(Math.min(t,clip.duration-1e-4));scene.updateMatrixWorld(true);
 const G={},out={};
 for(const [id,[b,parent,turn]] of Object.entries(MAP)){
  const d=bone(b).getWorldQuaternion(new THREE.Quaternion()).multiply(rest[b].clone().invert());G[id]=mirror(d).multiply(turn);
  out[id]=parent?G[parent].clone().invert().multiply(G[id]):G[id].clone();
 }
 const p=bone('pelvis').getWorldPosition(new THREE.Vector3()).sub(pelvisRest);
 return {q:out,p:[-p.x*SCALE*DRIFT,Math.min(HIGH,Math.max(LOW,p.y*SCALE)),p.z*SCALE*DRIFT]};
}
const round=v=>Math.round(v*10000)/10000;
const result={};
for(const [name,chain] of Object.entries(CHAINS)){
 const prev={};result[name]={};
 for(const [part,[clipName,from,to]] of Object.entries(chain)){
  const clip=gltf.animations.find(c=>c.name===clipName);if(!clip)throw Error('UAL2 clip missing: '+clipName);
  const n=Math.max(2,Math.round((to-from)*FPS)+1),frames=[];
  for(let i=0;i<n;i++){
   const f=frame(clip,from+(to-from)*i/(n-1)),row=[...f.p];
   for(const id of JOINTS){const q=f.q[id].normalize();if(prev[id]&&prev[id].dot(q)<0)q.set(-q.x,-q.y,-q.z,-q.w);prev[id]=q.clone();row.push(q.x,q.y,q.z,q.w);}
   frames.push(row.map(round));
  }
  result[name][part]={clip:clipName,from,to,frames};
 }
}
const body=JSON.stringify(result).replace(/\{"clip"/g,'\n {"clip"');
process.stdout.write(`// GENERATED by source/ual2/bake_ronin_swords.mjs: do not edit.
// Sword motion from Quaternius' Universal Animation Library 2, Standard pack (CC0 1.0, https://quaternius.com),
// retargeted onto the Astra Ronin's rig. Each frame (${FPS} fps) lists the frame (pelvis) offset, then a local
// quaternion [x,y,z,w] per node in UAL2_JOINTS order (frameR is the frame node itself). Chains: windows of the
// source clips (seconds) laid end to end per Ronin attack.
export const UAL2_FPS=${FPS};
export const UAL2_JOINTS=${JSON.stringify(JOINTS)};
export const UAL2_SWORD=${body};
`);
