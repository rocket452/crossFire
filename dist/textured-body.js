import * as THREE from './vendor/three.module.js';
// Textured bodies for procedural rigs (Astra Ronin, Pyroclast). The GLB (built by source/build_textured_procedural.py)
// holds one skinned mesh in a T-pose whose bones are named after the rig's joints; each bone's landmark (the joint's
// position in the mesh) is the inverse of its bind matrix. These helpers re-proportion the rig to the landmarks and
// bind the mesh to the rig's live joints, so the existing procedural animation drives the new body.
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

// The body's skinned mesh and its joint landmarks (mesh units, feet at 0).
export function readTexturedBody(gltf){
 let mesh=null;gltf.scene.traverse(o=>{if(o.isSkinnedMesh&&!mesh)mesh=o;});if(!mesh)throw Error('Textured body has no skinned mesh');
 const joints={};mesh.skeleton.bones.forEach((b,i)=>{joints[b.name]=V().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert());});
 return{mesh,joints};
}

// Move `node` so its world position is the landmark `point` (root space).
export function placeJoint(root,node,point){node.position.copy(node.parent.worldToLocal(root.localToWorld(point.clone())));node.updateWorldMatrix(false,true);}
// Keep `node`'s rest direction from its parent and set its distance to `length`.
export function stretchJoint(node,length){node.position.setLength(length);node.updateWorldMatrix(false,true);}

// Bind the body to the rig. `swing` lists limb joints to turn, parents first, as [joint, child node, joint landmark,
// child landmark]: each joint is turned so its child lies along the mesh's limb (the T-pose arms, splayed legs), the
// mesh is bound to the posed joints, then the joints go back to their rest rotations. `points` maps landmark names to
// root-space positions; the mesh geometry is scaled by `scale` into root space. Returns the bound SkinnedMesh.
export function bindTexturedBody({root,parts,mesh,points,scale,swing,material}){
 root.updateWorldMatrix(true,true);const saved=[],q=new THREE.Quaternion(),pq=new THREE.Quaternion(),wq=new THREE.Quaternion();
 for(const [joint,child,a,b] of swing){
  const A=parts[joint],B=parts[child];if(!A||!B)throw Error('Textured body: no rig joint '+(A?child:joint));saved.push([A,A.quaternion.clone()]);
  A.updateWorldMatrix(true,true);
  const from=B.getWorldPosition(V()).sub(A.getWorldPosition(V())).normalize(),to=root.localToWorld(points[b].clone()).sub(root.localToWorld(points[a].clone())).normalize();
  q.setFromUnitVectors(from,to);A.getWorldQuaternion(wq);A.parent.getWorldQuaternion(pq);
  A.quaternion.copy(pq.invert().multiply(q).multiply(wq));A.updateWorldMatrix(false,true);
 }
 const geometry=mesh.geometry.clone();geometry.scale(scale,scale,scale);geometry.computeBoundingSphere();
 const bones=mesh.skeleton.bones.map(b=>{const n=parts[b.name];if(!n)throw Error('Textured body: no rig joint '+b.name);return n;});
 const body=new THREE.SkinnedMesh(geometry,material||mesh.material.clone());body.name=mesh.name||'Textured body';
 root.add(body);root.updateWorldMatrix(true,true);
 body.bind(new THREE.Skeleton(bones,bones.map(b=>b.matrixWorld.clone().invert())),root.matrixWorld.clone());
 body.castShadow=body.receiveShadow=true;body.frustumCulled=false;
 for(const [node,rest] of saved.reverse()){node.quaternion.copy(rest);}root.updateWorldMatrix(true,true);
 return body;
}

// Night-readable finish: preserve a baked selective emissiveMap when present (so flames/eyes glow brightly
// while dark armor keeps crisp shading); otherwise softly self-light from the diffuse map.
export function texturedMaterial(source,{glow=.35}={}){
 const m=source.clone();
 if(source.emissiveMap){
  m.emissiveMap=source.emissiveMap;m.emissive=new THREE.Color(1,1,1);m.emissiveIntensity=glow;m.userData.selectiveEmissive=true;
 }else if(m.map){
  m.emissiveMap=m.map;m.emissive=new THREE.Color(glow,glow,glow);m.userData.selectiveEmissive=false;
 }
 m.userData.baseGlow=glow;return m;
}
