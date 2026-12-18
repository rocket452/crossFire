import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// Draws a set of rigid parts that move on their own nodes (legs, heads, turrets, rotors) as one SkinnedMesh.
// Each source mesh is its own bone: a vertex is weighted fully to the mesh it came from, so the skinned result
// follows every source's live world matrix exactly, whatever code animates the hierarchy. Parts are grouped by
// material object, so a batch issues one draw per distinct material instead of one per part (and the same in the
// shadow pass). The materials are the sources' own objects, so colour changes, damage flashes and emissive pulses
// keep working.
//
// The sources stay in the hierarchy but are hidden (visible=false). Hit shapes, wreck copies, attachment points and
// getWorldPosition keep reading them. Hidden ancestors between a source and the owner hide that source's part in the
// batch (its bone collapses to a zero matrix), so toggling a node's visibility still hides what it holds.
// Sources are marked userData.rigidBatched; a clone of a source subtree that should draw on its own (debris) can call
// showRigidSources() on it.
const _inverse=new THREE.Matrix4(),_local=new THREE.Matrix4();
const ATTRIBUTES=['position','normal','uv','color'];

class RigidSkeleton extends THREE.Skeleton {
 constructor(bones,inverses,owner){super(bones,inverses);this.owner=owner;}
 update(){
  super.update();
  const m=this.boneMatrices,owner=this.owner;
  for(let i=0;i<this.bones.length;i++){
   for(let n=this.bones[i].parent;n&&n!==owner;n=n.parent)if(!n.visible){m.fill(0,i*16,i*16+16);break;}
  }
 }
}

function prepare(source,toOwner,boneIndex,names){
 let g=source.geometry.clone();
 for(const k of Object.keys(g.attributes))if(!names.includes(k))g.deleteAttribute(k);
 if(!g.attributes.normal)g.computeVertexNormals();
 const n=g.attributes.position.count;
 if(names.includes('uv')&&!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2),2));
 if(names.includes('color')&&!g.attributes.color)g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3).fill(1),3));
 for(const k of names){const a=g.attributes[k];if(a&&(a.isInterleavedBufferAttribute||a.normalized||!(a.array instanceof Float32Array))){
  const out=new Float32Array(a.count*a.itemSize);for(let i=0;i<a.count;i++)for(let j=0;j<a.itemSize;j++)out[i*a.itemSize+j]=a.getComponent(i,j);g.setAttribute(k,new THREE.BufferAttribute(out,a.itemSize));}}
 if(!g.index){const index=new Uint32Array(n);for(let i=0;i<n;i++)index[i]=i;g.setIndex(new THREE.BufferAttribute(index,1));}
 _local.copy(toOwner).multiply(source.matrixWorld);g.applyMatrix4(_local);
 // applyMatrix4 mirrors positions but not winding; keep front faces facing out for mirrored parts.
 if(_local.determinant()<0){const idx=g.index.array;for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t;}}
 const skinIndex=new Uint16Array(n*4),skinWeight=new Float32Array(n*4);
 for(let i=0;i<n;i++){skinIndex[i*4]=boneIndex;skinWeight[i*4]=1;}
 g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndex,4));
 g.setAttribute('skinWeight',new THREE.BufferAttribute(skinWeight,4));
 g.clearGroups();
 return g;
}

// Every source must be a plain Mesh (not skinned, instanced or morphed) with one material, below `owner`.
// Returns the batch SkinnedMesh(es) added to `owner` (one per castShadow/receiveShadow combination).
export function batchRigidMeshes(owner,sources,{name='Rigid batch',boundsPadding=1.25}={}){
 sources=sources.filter(s=>s.isMesh&&!s.isSkinnedMesh&&!s.isInstancedMesh&&!Array.isArray(s.material)&&!s.geometry.morphAttributes?.position&&s.geometry.attributes.position);
 if(!sources.length)return [];
 owner.updateWorldMatrix(true,true);
 _inverse.copy(owner.matrixWorld).invert();
 const sets=new Map();
 for(const s of sources){const k=(s.castShadow?1:0)+(s.receiveShadow?2:0);if(!sets.has(k))sets.set(k,[]);sets.get(k).push(s);}
 const batches=[];
 for(const list of sets.values()){
  const names=ATTRIBUTES.filter(k=>k==='position'||k==='normal'||list.some(s=>s.geometry.attributes[k]));
  const inverses=list.map(s=>new THREE.Matrix4().copy(s.matrixWorld).invert());
  const byMaterial=new Map();
  list.forEach((s,i)=>{if(!byMaterial.has(s.material))byMaterial.set(s.material,[]);byMaterial.get(s.material).push(prepare(s,_inverse,i,names));});
  const materials=[...byMaterial.keys()],parts=[...byMaterial.values()].map(gs=>gs.length>1?mergeGeometries(gs):gs[0]);
  const geometry=parts.length>1?mergeGeometries(parts,true):parts[0];
  if(!geometry)throw Error('rigid batch: geometries could not be merged');
  for(const g of [...byMaterial.values()].flat())if(g!==geometry)g.dispose();
  const mesh=new THREE.SkinnedMesh(geometry,materials.length>1?materials:materials[0]);
  mesh.name=name;mesh.castShadow=list[0].castShadow;mesh.receiveShadow=list[0].receiveShadow;
  owner.add(mesh);mesh.updateMatrixWorld(true);
  mesh.bind(new RigidSkeleton(list,inverses,owner),mesh.matrixWorld);
  // The bind-pose sphere, padded so parts swinging away from it are not culled early.
  geometry.computeBoundingSphere();mesh.boundingSphere=geometry.boundingSphere.clone();mesh.boundingSphere.radius*=boundsPadding;
  for(const s of list){s.visible=false;s.userData.rigidBatched=true;}
  batches.push(mesh);
 }
 return batches;
}

// Debris cloned from batched parts draws on its own: show its copied sources again.
export function showRigidSources(root){root.traverse(o=>{if(o.userData.rigidBatched){o.visible=true;delete o.userData.rigidBatched;}});}
