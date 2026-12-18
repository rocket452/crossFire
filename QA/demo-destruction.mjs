// Run each build in a fresh Node process so Cannon IDs and debris impulses match.
// BASELINE_DIR=/path/to/previous/dist node QA/demo-destruction.mjs
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const base=process.env.BASELINE_DIR;
const {DestructionWorld}=await import(pathToFileURL(resolve(base||'dist','destruction.js')));
const sim=new DestructionWorld();
let seed=813;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(let building=0;building<100;building++){
 for(let i=0;i<48;i++)sim.addChunk({
  building,type:'wall',floor:i>>3,size:[2.5,2.7,.32],
  x:building%10*30+i%8*2.6,y:1.6+(i>>3)*3,z:Math.floor(building/10)*22
 });
}
const grid=sim.world.broadphase;
let builds=0,peak=0;
const rebuild=grid.rebuild.bind(grid);
grid.rebuild=world=>{builds++;rebuild(world)};
const digest=createHash('sha256'),times=[];
for(let tick=0;tick<180;tick++){
 const start=performance.now();
 if(tick<32){
  const index=tick%8;
  const wall=sim.chunks[index*48+16+Math.floor(tick/8)*4];
  sim.impact(wall.body.position,85,4,wall,{player:true,source:'siege-walker'});
 }
 if(tick===22)sim.crushBuilding(1);
 sim.step(1/60);
 times.push(performance.now()-start);
 peak=Math.max(peak,sim.dynamic.length);
 for(const c of sim.chunks)if(c.hasDetached){
  digest.update(JSON.stringify([c.queryOrder,c.state,c.body.position,c.body.quaternion]));
 }
}
times.sort((a,b)=>a-b);
console.log({builds,peak,detached:sim.detached,totalMs:times.reduce((a,b)=>a+b).toFixed(1),
 p95Ms:times[170].toFixed(2),digest:digest.digest('hex')});
assert(peak>=80);
if(!base){
 assert.equal(builds,1);
 const snapshot=()=>[...grid.cells].map(([key,list])=>[key,list.map(body=>body.index)]).sort((a,b)=>a[0]-b[0]);
 grid.refresh(sim.world);
 const incremental=snapshot();
 grid.rebuild(sim.world);
 assert.deepEqual(incremental,snapshot());
}
