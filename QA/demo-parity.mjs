import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
// Compare a prior dist directory (including vendor) against the working tree.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
assert(process.env.BASELINE_DIR,'Set BASELINE_DIR to the original dist directory');
const base=new URL('../dist',import.meta.url).href;
const baseline=pathToFileURL(resolve(process.env.BASELINE_DIR)).href;
assert.notEqual(base,baseline);
registerHooks({resolve(name,ctx,next){return name==='three'?{url:base+'/vendor/three.module.js',shortCircuit:true}:next(name,ctx);}});
const T=await import(base+'/vendor/three.module.js');
const {DREADNOUGHT:cfg}=await import(base+'/dreadnought-config.js');
let seed=0;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const spots=Array.from({length:124},(_,id)=>({id,x:rand()*300-150,z:rand()*300-150,footprint:rand()*10+7,floors:5+rand()*20}));
const boxes=spots.map(p=>({minX:p.x-7,maxX:p.x+7,minZ:p.z-7,maxZ:p.z+7,top:p.floors*3}));
const ships=[];
for(const dir of [baseline,base]){
 const {Dreadnought}=await import(dir+'/dreadnought.js');
 ships.push(Object.assign(Object.create(Dreadnought.prototype),{config:cfg,options:{getBuildingBoxes:()=>boxes},keel:1.95*cfg.scale,root:new T.Group(),vel:new T.Vector3(10,0,9)}));
}
for(let i=0;i<1500;i++){
 const x=rand()*300-150,z=rand()*300-150,yaw=rand()*6.28,y=rand()*50,cap=rand()*120;
 const [a,b]=ships.map(s=>{
  s.root.position.set(x,y,z);s.root.rotation.y=yaw;
  return [s.stationHeight(x,z,false,cap),s.avoidance(cfg.move,new T.Vector3(Math.sin(yaw),0,Math.cos(yaw))).toArray(),s.blockAt];
 });
 assert.deepEqual(a,b);
}
console.log('1500 matched ship heights, avoidance and blocking distances');
globalThis.Path2D=class{moveTo(){}bezierCurveTo(){}closePath(){}};
const gradient=()=>({addColorStop(){}}),context={createLinearGradient:gradient,createRadialGradient:gradient,fill(){},fillRect(){}};
globalThis.document={getElementById:()=>null,createElement:()=>({getContext:()=>context})};
const fields=[];
for(const dir of [baseline,base]){
 const {CityFire,RubbleField}=await import(dir+'/mission3-volcano.js');
 fields.push([new CityFire(new T.Scene(),spots),new RubbleField(new T.Scene(),spots.slice(0,18))]);
}
let count=0;
for(let i=0;i<25;i++){
 const time=rand()*30;
 for(const list of fields)for(const field of list)field.update(.01,time);
 for(let j=0;j<2;j++){
  const [a,b]=fields.map(list=>list[j].group.children.filter(o=>o.isInstancedMesh));
  for(const [k,mesh] of a.entries()){
   const next=b[k];assert.equal(mesh.count,next.count);
   const arr=mesh.instanceMatrix.array;
   for(let m=0;m<arr.length;m++)if(arr[m]!==next.instanceMatrix.array[m])throw Error([i,j,k,m,arr[m],next.instanceMatrix.array[m]]);
   count+=mesh.count;
  }
 }
}
console.log(count,'matching instance matrices');
