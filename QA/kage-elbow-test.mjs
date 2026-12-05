import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {fixKageElbows,KAGE_ELBOW} from '../dist/kage-elbow.js';
// A straight arm along -X (as in Kage's T-pose): shoulder 0, upper arm joint -.3, elbow -.52, hand -.69; vertices every 5 cm.
function build(){
 const root=new THREE.Group(),mk=(n,x,parent)=>{const b=new THREE.Bone();b.name=n;b.position.set(x,0,0);parent.add(b);return b;};
 const p=mk('B_R_Clavicle',0,root),u=mk('B_R_UpperArm',-.3,p),f=mk('B_R_Forearm',-.22,u),h=mk('B_R_Hand',-.17,f);
 const bones=[p,u,f,h],pts=[],si=[],sw=[];
 for(let x=-.28;x>-.7;x-=.02){pts.push(x,.03,0,x,-.03,0);}
 const n=pts.length/3;for(let v=0;v<n;v++){const x=pts[v*3];const bone=x>-.52?1:x>-.69?2:3;si.push(bone,0,0,0);sw.push(1,0,0,0);}
 // blend ring around the old elbow, to prove two-bone vertices survive
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4));
 const mesh=new THREE.SkinnedMesh(g,new THREE.MeshBasicMaterial());mesh.add(p);root.add(mesh);root.updateMatrixWorld(true);mesh.bind(new THREE.Skeleton(bones));
 const clip=new THREE.AnimationClip('Run',1,[new THREE.VectorKeyframeTrack('B_R_Forearm.position',[0,1],[-.22,0,0,-.22,0,0]),new THREE.VectorKeyframeTrack('B_R_Hand.position',[0,1],[-.17,0,0,-.17,0,0])]);
 return {scene:root,animations:[clip],mesh,bones,f,h,n};
}
const world=(mesh,n)=>Array.from({length:n},(_,i)=>mesh.applyBoneTransform(i,mesh.getVertexPosition(i,new THREE.Vector3())).clone());
const g=build();g.scene.userData.character={textured:true};
const before=world(g.mesh,g.n);
assert.equal(fixKageElbows(g,{sides:['R']}),true);assert.equal(fixKageElbows(g,{sides:['R']}),false,'applied once');
const after=world(g.mesh,g.n);
for(let i=0;i<g.n;i++)assert.ok(before[i].distanceTo(after[i])<1e-5,'rest pose is unchanged');
g.scene.updateMatrixWorld(true);
const wp=o=>o.getWorldPosition(new THREE.Vector3());
assert.ok(Math.abs(wp(g.f).x-(-.52-KAGE_ELBOW.shift))<1e-5,'elbow moved out to '+wp(g.f).x.toFixed(3));
assert.ok(Math.abs(wp(g.h).x-(-.69))<1e-5,'the hand stays where it was');
assert.ok(Math.abs(g.animations[0].tracks[0].values[0]-(-.22-KAGE_ELBOW.shift))<1e-5&&Math.abs(g.animations[0].tracks[1].values[0]-(-.17+KAGE_ELBOW.shift))<1e-5,'clip keys follow');
// Bend the new elbow 90 degrees: everything inboard of it (the whole white sleeve) must stay straight, nothing there rotates.
g.f.quaternion.setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI/2);g.scene.updateMatrixWorld(true);
const bent=world(g.mesh,g.n),elbowX=-.52-KAGE_ELBOW.shift;let sleeve=0,beyond=0;
for(let i=0;i<g.n;i++){const x=before[i].x;if(x>elbowX+KAGE_ELBOW.blend+.002){assert.ok(before[i].distanceTo(bent[i])<1e-5,'sleeve vertex at '+x.toFixed(3)+' stays rigid');sleeve++;}else if(x<elbowX-KAGE_ELBOW.blend-.002){assert.ok(before[i].distanceTo(bent[i])>.01,'vertex beyond the elbow swings');beyond++;}}
assert.ok(sleeve>10&&beyond>5);
console.log('PASS Kage elbow: joint moved to the ball beyond the white sleeve; rest pose, hand and clip keys intact; '+sleeve+' sleeve / '+beyond+' forearm vertices checked');
