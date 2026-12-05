import assert from 'node:assert/strict';
import {RunnerMotion} from '../dist/runner-motion.js';
import {DestructionWorld} from '../dist/destruction.js';
// Falling alongside a wall with boost held re-attaches to it (within arm's reach), unless he is steering away or not boosting.
const world=new DestructionWorld();
world.addChunk({type:'wall',building:'B',floor:0,x:0,y:30,z:-100,yaw:0,size:[40,60,20],scale:[1,1,1],tint:'#fff',indestructible:false});
const run=({gap,yaw,boost=true,dt=1/60,forward=1,strafe=0})=>{
 const m=new RunnerMotion();m.bounds={minX:-190,maxX:190,minZ:-480,maxZ:20};m.reset({x:0,y:40,z:-90+gap});
 m.mode='air';m.velocity={x:0,y:-15,z:0};m.support=null;m.airTime=.2;m.yaw=yaw;let attached=null;
 for(let i=0;i<Math.ceil(.5/dt);i++){m.step({forward,strafe,boost,player:true},dt,world.chunks);if(m.mode==='wall'&&attached===null)attached=i*dt;}
 return {m,attached};
};
for(const dt of [1/30,1/60,1/120]){
 // facing along the wall (parallel fall), wall 0.9 m / 1.3 m to the side
 for(const gap of [.9,1.3])assert.ok(run({gap,yaw:Math.PI/2,dt}).attached!==null,'re-attaches to a wall '+gap+' m away while falling alongside it at dt '+dt.toFixed(3));
 assert.ok(run({gap:.9,yaw:Math.PI,dt}).attached!==null,'facing the wall re-attaches');
 assert.equal(run({gap:.9,yaw:0,dt}).attached,null,'steering away from the wall does not re-attach');
 assert.equal(run({gap:.9,yaw:Math.PI/2,boost:false,dt}).attached,null,'without boost it does not re-attach');
 assert.equal(run({gap:3,yaw:Math.PI/2,dt}).attached,null,'a wall 3 m away is out of reach');
}
{const r=run({gap:.9,yaw:Math.PI/2,dt:1/60});const y0=r.m.position.y;for(let i=0;i<10;i++)r.m.step({forward:1,boost:true,player:true},1/60,world.chunks);assert.ok(r.m.airAssists>=1,'assist counted');assert.ok(r.m.position.y>y0+1,'he climbs after the grab instead of continuing to fall');}
{const r=run({gap:.9,yaw:Math.PI,dt:1/60});const y0=r.m.position.y,z0=r.m.position.z;for(let i=0;i<20;i++)r.m.step({forward:1,boost:true,player:true},1/60,world.chunks);assert.ok(r.m.position.y>y0+4,'facing along the wall he still climbs at full speed, not crawls');assert.ok(Math.abs(r.m.position.z-z0)<6,'and barely slides sideways');}
console.log('PASS air wall assist: grabs a wall within reach while falling alongside it');
