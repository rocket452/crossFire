// Zenith Arcology (City Liberation landmark): indestructible collision, streets and depot left open, and every
// level and rooftop link reachable on foot by the real hero movement code (Volt's RunnerMotion, and Kage's
// RunnerMotion body without wall running), steering waypoint to waypoint at 30/60/120 Hz. The stairs have no
// guardrails, so the steering eases off the stick near each waypoint the way a player takes a corner.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');
const {DestructionWorld}=await import('../dist/destruction.js');
const {LiberationArcology,ARCOLOGY}=await import('../dist/liberation-arcology.js');
const {RunnerMotion}=await import('../dist/runner-motion.js');
const {NINJA}=await import('../dist/ninja-motion.js');

const world=new DestructionWorld(),arcology=new LiberationArcology(new THREE.Scene(),world);
const {solids}=arcology.layout,sections=arcology.sections;
assert.equal(sections.length,solids.length);assert(sections.every(c=>c.indestructible&&c.building===ARCOLOGY.id));
assert(!sections.some(c=>c.type==='column'),'no column sections, so building-collapse checks never apply');
const d=arcology.diagnostics();assert(d.draws<=24,'few draw calls: '+d.draws);

// Streets and the depot stay open at ground level: nothing below 15 m inside a street corridor.
const lanes=[-48,-24,0,24,48];
for(const s of solids){
 if(s.y-s.sy/2>=15)continue;
 for(const L of lanes){
  assert(!(s.x-s.sx/2<L+7&&s.x+s.sx/2>L-7&&Math.abs(s.z)<60),'x street '+L+' clear at '+JSON.stringify(s));
  assert(!(s.z-s.sz/2<L+7&&s.z+s.sz/2>L-7&&Math.abs(s.x)<60),'z street '+L+' clear at '+JSON.stringify(s));
 }
}
assert(solids.every(s=>Math.max(Math.abs(s.x)-s.sx/2,Math.abs(s.z)-s.sz/2)>=5),'depot and its beacon column left open');

// Indestructible: point-blank impacts of any strength, detach requests and building checks change nothing.
for(const c of sections.filter((_,i)=>i%9===0)){
 world.impact(c.body.position,1e6,12,c,{source:'siege-walker',player:true});world.queueDetach(c,c.body.position,50,true);
}
for(let i=0;i<120;i++)world.step(1/60);
assert(sections.every(c=>c.state==='intact'&&c.hp===c.maxHp&&!c.hasDetached&&!c.collisionDisabled),'every section intact');

function walk(motion,start,route,dt){
 motion.reset({...start});let i=0,t=0,lowest=Infinity;
 while(i<route.length&&t<30){
  const [x,z]=route[i],p=motion.position;
  if(Math.hypot(x-p.x,z-p.z)<(i===route.length-1?.3:.45)){i++;continue;}
  // The stairs have no guardrails: like a player, ease off the stick approaching a turn (analog input).
  const d=Math.hypot(x-p.x,z-p.z);motion.yaw=Math.atan2(x-p.x,z-p.z);motion.step({forward:Math.max(.35,Math.min(1,d/3)),player:true},dt,world.chunks);t+=dt;lowest=Math.min(lowest,p.y);
 }
 return{reached:i===route.length,position:{...motion.position},t,mode:motion.mode,lowest};
}
const lap=(o,turn)=>[[-3.75,-3.75],[3.75,-3.75],[3.75,3.75],[-3.75,3.75]].map(([x,z])=>[o+turn*x,o+turn*z]);
const spiral=(o,turn)=>{const l=lap(o,turn);return[...l,...l];};
const routes={
 'NE spiral to plaza':{start:{x:3,y:.08,z:8.25},route:[...spiral(12,1),[8.25,19.5]],y:ARCOLOGY.plaza},
 'SW spiral to plaza':{start:{x:-3,y:.08,z:-8.25},route:[...spiral(-12,-1),[-8.25,-19.5]],y:ARCOLOGY.plaza},
 'plaza to gallery to crown':{start:{x:-15,y:18.08,z:20},route:[[-12,20],[12,20],[13.5,19.5],[13.5,16],[12.5,14],[-9,14],[-10.5,13.8],[-10.5,10]],y:ARCOLOGY.crown},
 'crown skywalk to T11 roof (42 m)':{start:{x:10,y:42.08,z:10},route:[[12,10],[34,10],[34,30.5]],y:42},
 'plaza bridge to B02 roof (18 m)':{start:{x:-12,y:18.08,z:-19},route:[[-12,-31.1]],y:18},
 'plaza stairs to B03 roof (21 m)':{start:{x:12,y:18.08,z:-19},route:[[12,-31.35]],y:21},
 'plaza stairs to B05 roof (24 m)':{start:{x:-19,y:18.08,z:-12},route:[[-31.35,-12]],y:24},
 'plaza stairs to B08 roof (24 m)':{start:{x:19,y:18.08,z:-12},route:[[31.35,-12]],y:24},
 'gallery sky-stair to T8 roof (39 m)':{start:{x:-15,y:30.08,z:12},route:[[-31.35,12]],y:39}
};
const heroes={volt:()=>new RunnerMotion(),kage:()=>new RunnerMotion({runSpeed:NINJA.runSpeed,boostSpeed:NINJA.runSpeed,wallRun:false})};
const report={};
for(const [hero,make] of Object.entries(heroes))for(const dt of [1/30,1/60,1/120])for(const [name,r] of Object.entries(routes)){
 const result=walk(make(),r.start,r.route,dt);
 assert(result.reached,`${hero} at ${Math.round(1/dt)} Hz: ${name} reached every waypoint (stopped at ${JSON.stringify(result.position)})`);
 assert(Math.abs(result.position.y-r.y)<.35,`${hero} at ${Math.round(1/dt)} Hz: ${name} ends at ${r.y} m, got ${result.position.y.toFixed(2)}`);
 if(dt===1/60)report[hero+': '+name]=+result.t.toFixed(1)+' s';
}
// The stairs are walked, not wall-climbed: Kage's body has no wall running and still reaches every level.
console.log('PASS Zenith Arcology:',JSON.stringify({sections:d.sections,steps:d.steps,draws:d.draws,walkSeconds:report}));
