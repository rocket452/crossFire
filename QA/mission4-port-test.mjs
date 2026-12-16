import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {addPortDistrict,fitPortTowers} from '../dist/mission4-port.js';
import {AssetCity} from '../dist/asset-city.js';
import {mission1CityBuildings,MISSION1_CITY_ROADS} from '../dist/evac-city-map.js';
import {waveDefenseBuildings,waveDefenseRoads,RELAY,WAVE_DEFENSE_BOUNDS} from '../dist/wave-defense.js';

const json=file=>JSON.parse(fs.readFileSync(new URL('../dist/city-assets/'+file,import.meta.url)));
const {assets}=json('licensed-city/city-test.json');
const buildings=waveDefenseBuildings(mission1CityBuildings(json('city-layout.json').buildings));
const city={assets,templates:new Map(),textures:new Map()};
const lots=AssetCity.prototype.fitEvacuationBuildings.call(city,buildings);
const layout=()=>lots.map(({tint,...lot})=>lot);
const before=layout();
// This test checks geometry and draw budgets. Browser renders exercise canvas painting.
globalThis.document={createElement:()=>({getContext:()=>({
 fillRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},fill(){}
})})};
fitPortTowers(city,lots);
assert.deepEqual(layout(),before);
let triangles=0;
for(const piece of assets.tower.pieces){
 const {geometry}=city.templates.get(piece.node);
 geometry.computeBoundingBox();
 const size=geometry.boundingBox.getSize(new THREE.Vector3()).toArray();
 for(const axis of [0,1,2]){
  if(axis===1&&piece.type==='slab')continue; // decorative fins
  assert(Math.abs(size[axis]-piece.size[axis])<.001,piece.node);
 }
 assert(geometry.attributes.uv.array.every(Number.isFinite));
 triangles+=(geometry.index??geometry.attributes.position).count/3;
}
assert(triangles<=550);
const tower=city.templates.get('tower_roof'),shop={material:new THREE.MeshStandardMaterial()};
city.batches={tower,shop};
for(const [slot,key] of [['buildingColor','map'],['buildingGlow','emissiveMap']]){
 const original=tower.material[key],packaged=new THREE.Texture();
 AssetCity.prototype.applyTexture.call(city,slot,packaged);
 assert.equal(tower.material[key],original);
 assert.equal(shop.material[key],packaged);
}
const scene=new THREE.Scene();
addPortDistrict(scene,lots,waveDefenseRoads(MISSION1_CITY_ROADS),RELAY,WAVE_DEFENSE_BOUNDS,
 new THREE.MeshStandardMaterial(),new THREE.MeshStandardMaterial());
assert.equal(scene.children.length,3);
let total=0;
for(const mesh of scene.children){
 assert(mesh.isInstancedMesh&&!mesh.castShadow&&mesh.count>0);
 assert(mesh.instanceMatrix.array.every(Number.isFinite));
 total+=mesh.count*(mesh.geometry.index??mesh.geometry.attributes.position).count/3;
}
assert(total<30000);
console.log('PASS Mission 4 port', {lots:lots.length,trianglesPerTower:triangles,sceneryTriangles:total});
