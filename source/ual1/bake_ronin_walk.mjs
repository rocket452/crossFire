// Bakes the walk cycle of Quaternius' Universal Animation Library (UAL1, Standard pack, CC0) for the Astra Ronin.
//   node source/ual1/bake_ronin_walk.mjs path/to/UAL1_Standard.glb > dist/astra-ronin-ual1-walk.js
// The upper body (pelvis, spine, neck, head, both arm chains) is retargeted exactly like the UAL2 sword clips
// (source/ual2/bake_ronin_swords.mjs: world-space rotation deltas from the T-pose, mirrored across x, arms turned
// down to the Ronin's rest). The legs are not copied as rotations: the Ronin keeps its planted-feet IK, and the
// clip supplies what the feet do — per frame, each foot's height, fore-aft position and pitch (heel strike, toe
// roll), all in leg lengths — plus the cycle's timing (stance fraction) and stride, so the IK walks the clip's gait.
// Frame 0 is the left heel strike (the Ronin's gait phase 0); the right heel strikes half a cycle later.
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
globalThis.self??=globalThis;
const THREE=await import('../../dist/vendor/three.module.js');const {GLTFLoader}=await import('../../dist/vendor/GLTFLoader.js');
const file=process.argv[2];if(!file){console.error('usage: node bake_ronin_walk.mjs UAL1_Standard.glb');process.exit(1);}
const bytes=fs.readFileSync(file),gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const CLIP='Walk_Loop',FRAMES=40,scene=gltf.scene;
const R='right-upper-arm',RF='right-lower-arm',RW='right-wrist',L='left-upper-arm',LF='left-lower-arm',LW='left-wrist';
const JOINTS=['frameR','torso','neck','head',R,RF,RW,L,LF,LW];
const zTurn=a=>new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),a),I=new THREE.Quaternion();
const MAP={frameR:['pelvis',null,I],torso:['spine_03','frameR',I],neck:['neck_01','torso',I],head:['Head','neck',I],
 [R]:['upperarm_r','torso',zTurn(Math.PI/2)],[RF]:['lowerarm_r',R,zTurn(Math.PI/2)],[RW]:['hand_r',RF,zTurn(Math.PI/2)],
 [L]:['upperarm_l','torso',zTurn(-Math.PI/2)],[LF]:['lowerarm_l',L,zTurn(-Math.PI/2)],[LW]:['hand_l',LF,zTurn(-Math.PI/2)]};
const bone=n=>{const b=scene.getObjectByName(n);if(!b)throw Error('UAL1 bone missing: '+n);return b;};
const W=n=>bone(n).getWorldPosition(new THREE.Vector3());
scene.updateMatrixWorld(true);
const rest={};for(const [,[b]] of Object.entries(MAP))rest[b]=bone(b).getWorldQuaternion(new THREE.Quaternion());
const pelvisRest=W('pelvis'),leg=W('thigh_l').y-W('foot_l').y,restFoot={l:W('foot_l'),r:W('foot_r')};
const pitchOf=s=>{const f=W('foot_'+s),b=W('ball_'+s);return Math.atan2(f.y-b.y,b.z-f.z);};
const restPitch={l:pitchOf('l'),r:pitchOf('r')};
const mirror=q=>new THREE.Quaternion(q.x,-q.y,-q.z,q.w);
const clip=gltf.animations.find(c=>c.name===CLIP);if(!clip)throw Error('UAL1 clip missing: '+CLIP);
const mixer=new THREE.AnimationMixer(scene);mixer.clipAction(clip).play();
// Pelvis travel in Ronin frame units (about 5.2 per metre at its scale, as for the sword clips).
const SCALE=5.2,round=v=>Math.round(v*10000)/10000,prev={},frames=[],feet={l:[],r:[]};
for(let i=0;i<FRAMES;i++){
 mixer.setTime(clip.duration*i/FRAMES);scene.updateMatrixWorld(true);
 const G={},row=[];
 const p=W('pelvis').sub(pelvisRest);row.push(-p.x*SCALE,p.y*SCALE,p.z*SCALE);
 for(const [id,[b,parent,turn]] of Object.entries(MAP)){const d=bone(b).getWorldQuaternion(new THREE.Quaternion()).multiply(rest[b].clone().invert());G[id]=mirror(d).multiply(turn);}
 for(const id of JOINTS){const [,parent]=MAP[id],q=(parent?G[parent].clone().invert().multiply(G[id]):G[id].clone()).normalize();if(prev[id]&&prev[id].dot(q)<0)q.set(-q.x,-q.y,-q.z,-q.w);prev[id]=q.clone();row.push(q.x,q.y,q.z,q.w);}
 // Feet: Ronin left <- source left, right <- source right (mirrored across x like the arms). Height above rest, fore-aft
 // from the pelvis, pitch (+ = heel up / toes down), all in leg lengths / radians.
 for(const s of['l','r']){const f=W('foot_'+s),ball=W('ball_'+s);feet[s].push({y:f.y-restFoot[s].y,z:f.z-pelvisRest.z,ball:ball.y,pitch:pitchOf(s)-restPitch[s]});
  row.push((f.y-restFoot[s].y)/leg,(f.z-pelvisRest.z)/leg,pitchOf(s)-restPitch[s]);}
 frames.push(row.map(round));
}
// Timing from the left foot: heel strike at frame 0 (its most forward point); toe-off is the first frame after mid-stance
// where the ball leaves the ground. Stride per cycle from the planted foot's backward speed through mid-stance.
const lf=feet.l,ground=Math.min(...lf.map(f=>f.ball));
let toe=lf.findIndex((f,i)=>i>FRAMES/4&&f.ball>ground+.012);if(toe<0)throw Error('no toe-off found');
const a=2,b=Math.floor(toe*.8),speed=(lf[a].z-lf[b].z)/(b-a);
const timing={stance:round(toe/FRAMES),stride:round(speed*FRAMES/leg),land:round(lf[0].z/leg),toeOff:round(lf[toe].z/leg),duration:round(clip.duration),leg:round(leg)};
if(Math.abs(lf[0].z-Math.max(...lf.map(f=>f.z)))>1e-3)throw Error('frame 0 is not the left heel strike');
process.stdout.write(`// GENERATED by source/ual1/bake_ronin_walk.mjs: do not edit.
// Walk cycle "${CLIP}" from Quaternius' Universal Animation Library, Standard pack (CC0 1.0, https://quaternius.com),
// for the Astra Ronin. ${FRAMES} frames over one cycle (frame 0 = left heel strike). Each frame: the frame (pelvis)
// offset, a local quaternion [x,y,z,w] per node in UAL1_WALK_JOINTS order, then per foot (left, right) its height and
// fore-aft position in leg lengths and its pitch (radians, + = heel up). UAL1_WALK_GAIT: stance fraction, stride per
// cycle and heel-strike / toe-off positions in leg lengths.
export const UAL1_WALK_JOINTS=${JSON.stringify(JOINTS)};
export const UAL1_WALK_GAIT=${JSON.stringify(timing)};
export const UAL1_WALK=[
${frames.map(r=>JSON.stringify(r)).join(',\n')}
];
`);
