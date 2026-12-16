import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {SiegeWalker} from '../dist/siege-walker.js';
const sfxTag=fs.readFileSync(new URL('../dist/siege-walker.js',import.meta.url),'utf8').match(/sfx\.js\?v=[\w.-]+/)[0];
const {sfx}=await import('../dist/'+sfxTag);

// Real Siege Walker rig from the public city asset, driven until its beam cannon commits to a target.
const bytes=fs.readFileSync(new URL('../dist/city-assets/siege-walker.glb',import.meta.url));
const jsonLength=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+jsonLength).toString());
const binary=bytes.subarray(28+jsonLength),scene=new THREE.Scene(),model=new THREE.Group();
for(const node of gltf.nodes){
 if(node.mesh===undefined)continue;
 const primitive=gltf.meshes[node.mesh].primitives[0],accessor=gltf.accessors[primitive.attributes.POSITION],view=gltf.bufferViews[accessor.bufferView],start=(view.byteOffset||0)+(accessor.byteOffset||0),stride=view.byteStride||12,positions=new Float32Array(accessor.count*3);
 for(let i=0;i<accessor.count;i++)for(let axis=0;axis<3;axis++)positions[i*3+axis]=binary.readFloatLE(start+i*stride+axis*4);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial());mesh.name=node.name;model.add(mesh);
}
const spec=JSON.parse(fs.readFileSync(new URL('../dist/city-assets/siege-walker.json',import.meta.url)));
const walker=new SiegeWalker(scene,{scene:model},spec,{onFire:()=>{},onDebris:()=>{},onEffect:()=>{},onBeam:()=>{}});
walker.root.updateMatrixWorld(true);
const muzzle=walker.nodes.forearm_r.localToWorld(new THREE.Vector3(0,-3.9,0));
const direction=new THREE.Vector3(0,-1,0).transformDirection(walker.nodes.forearm_r.matrixWorld);
const aim=muzzle.clone().addScaledVector(direction,90);
const target={id:'target',alive:true,kind:'tank',shapes:[{center:{x:aim.x,y:aim.y,z:aim.z}}]};
const calls=[];sfx.play=(name,opts)=>{calls.push({name,opts,phase:walker.weapon.phase,elapsed:walker.weapon.elapsed,charge:walker.weapon.chargeSeconds});return true;};
walker.weapon.phase='ready';walker.weapon.elapsed=0;
let chargingSeen=false,firingSeen=false;
for(let frame=0;frame<600&&!firingSeen;frame++){
 walker.update(1/60,frame/60,[target]);
 if(walker.weapon.phase==='charging')chargingSeen=true;
 if(walker.weapon.phase==='firing')firingSeen=true;
}
assert(chargingSeen,'beam cannon reaches its targeting/charge phase');
assert(firingSeen,'and then fires');
assert.equal(calls.length,2,'one charge-up sound and one firing sound per attack');
assert.equal(calls[0].name,'walkerBeamCharge');
assert.equal(calls[0].phase,'charging','the charge-up sound starts with the charge phase');
assert.equal(calls[1].name,'walkerBeam');
assert.equal(calls[1].phase,'charging','the firing clip starts during the charge, so its blast (about 3 s into the clip) lands as the beam fires');
{const lead=calls[1].charge-calls[1].elapsed;assert(lead>2.9&&lead<3.05,'the clip leads the beam by about 2.95 s, got '+lead.toFixed(2));}
for(const c of calls){
 assert(c.opts.at instanceof THREE.Vector3,'sound is placed at the cannon muzzle');
 assert(c.opts.at.distanceTo(muzzle)<12,'muzzle position comes from the walker arm');
 assert.equal(c.opts.priority,true,'boss cue is not dropped by the voice cap');
 assert(c.opts.volume>1,'audible over the battle');
}
const src=fs.readFileSync(new URL('../dist/sfx.js',import.meta.url),'utf8');
assert(/walker_beam_charge\.wav/.test(src)&&/walker_beam_02\.wav/.test(src),'both supplied clips are mapped');
console.log('PASS Siege Walker beam cannon plays its charge-up sound on charge and the firing sound on fire');
