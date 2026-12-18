// Mission 4 Titans: a braking rocket-boot landing, and a runaway-boots flight ending in a crash. Run: node QA/titan-rocket-boots-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {UnitDamage,traceImpact}=await import('../dist/combat-collision.js?v=merge-4');
const {TitanBoss}=await import('../dist/titan.js');
const {TITAN}=await import('../dist/titan-config.js');
const {TITAN_MOVES}=await import('../dist/titan-moves.js');

const file=fs.readFileSync(new URL('../dist/city-assets/forge-mecha/titan-06-starfox.glb',import.meta.url));
async function loadModel(){const g=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');return{scene:g.scene,animations:g.animations};}

function hero(name,x,z,{y=0,active=false}={}){
 const root=new THREE.Object3D();root.position.set(x,y,z);
 return{name,root,active,enabled:true,hits:[],knocks:[],downs:[],knockdown(v,o){this.downs.push({v:v.clone(),o});return true;},motion:{velocity:new THREE.Vector3(),applyKnockback(v){this.owner.knocks.push(v.clone());}},
  receiveEyeHit(point,power){this.hits.push({point:new THREE.Vector3().copy(point),power});}};
}
async function arena({heroes,sections=[],config=TITAN,redirect=null,seed=1,rainLanding=null,impacts=null}={}){
 for(const h of heroes)h.motion.owner=h;
 let s=seed;const random=()=>{s=(s*16807)%2147483647;return (s-1)/2147483646;};
 const damage=new UnitDamage(unit=>unit.entity.destroy?.());
 const units=new Map();
 const getTargets=()=>heroes.filter(h=>h.enabled).map((h,i)=>{let u=units.get(h);if(!u){u={id:'hero-'+i,kind:'hero',entity:h};units.set(h,u);}u.alive=true;u.shapes=[{center:h.root.position.clone().add(new THREE.Vector3(0,1.4,0)),half:{x:.5,y:1,z:.5},rotation:h.root.quaternion.clone()}];return u;});
 const events=[],deaths=[];
 const titan=new TitanBoss(new THREE.Scene(),damage,await loadModel(),{random,getTargets,groundHeight:()=>0,bounds:{minX:-116,maxX:116,minZ:-116,maxZ:116},
  getBuildingBoxes:()=>sections.map(c=>({minX:c.body.position.x-c.size[0]/2,maxX:c.body.position.x+c.size[0]/2,minZ:c.body.position.z-c.size[2]/2,maxZ:c.body.position.z+c.size[2]/2})),
  trace:(a,b,owner,r)=>traceImpact(a,b,{sections,targets:getTargets(),radius:r}),redirect,rainLanding,onImpact:(p,r,hit,extra)=>impacts?.push({y:p.y,hit:!!hit,power:extra?.power??null}),onEvent:e=>events.push(e),rocketBoots:true,onDeath:p=>deaths.push(p.clone())},config);
 return{titan,damage,events,deaths,step:(seconds,dt=1/60,each=null)=>{for(let t=0;t<seconds;t+=dt){each?.(t);titan.update(dt,t);}}};
}
const until=(A,cond,max=30,dt=1/60,each=null)=>{for(let t=0;t<max;t+=dt){each?.(t);A.titan.update(dt);if(cond())return t;}throw Error('timed out: '+cond.toString().slice(0,120));};
const section=(x,y,z,sx,sy,sz)=>({body:{position:{x,y,z},quaternion:{x:0,y:0,z:0,w:1}},size:[sx,sy,sz]});

const A=await arena({heroes:[hero('a',0,60)]}),T=A.titan;
T.spawn({x:0,z:0},0,{intro:'rocket',health:2600});
const H=TITAN.rocketBoots.height;
assert(T.root.position.y>H-1,'starts high in the sky, not on the ground ('+T.root.position.y.toFixed(1)+')');
// descent: always moving down, slowing to nothing at touchdown, jets lit all the way
let prev=T.root.position.y,speeds=[],glows=0,landed=false;
const K=T.fx.kit.kit;
for(let t=0,n=0;t<8&&!landed;t+=1/60,n++){
 const before=K.glowCursor;T.update(1/60,t);glows+=(K.glowCursor-before+K.glows.length)%K.glows.length;
 const y=T.root.position.y;speeds.push((prev-y)*60);prev=y;if(T.state.phase!=='fall')landed=true;
}
assert(landed,'reaches the ground');assert(Math.abs(T.root.position.y)<1e-6,'lands exactly on the ground');
const early=speeds.slice(5,30).reduce((a,b)=>a+b)/25,late=speeds.slice(-30,-5).reduce((a,b)=>a+b)/25;
assert(early>60,'comes in fast ('+early.toFixed(0)+' m/s)');assert(late<early/4,'brakes to a gentle touchdown ('+late.toFixed(1)+' m/s)');
assert(speeds.every(v=>v>=-1e-6),'never rises');assert(glows>speeds.length*4,'boot jets glow throughout ('+glows+')');
A.step(8);assert.equal(T.mode,'active','recovers and fights after the landing');
// death: the boots run away
const ticks=[];T.destroy();assert.equal(T.mode,'dying');assert(T.haywire,'haywire flight starts instead of the knee-drop');
let maxY=0,maxXZ=0,dist=0,lastP=T.root.position.clone(),flips=0,t=0;
for(;t<20&&T.mode!=='dead';t+=1/60){T.update(1/60,t);const p=T.root.position;maxY=Math.max(maxY,p.y);maxXZ=Math.max(maxXZ,Math.hypot(p.x,p.z));dist+=p.distanceTo(lastP);lastP.copy(p);
 const up=new THREE.Vector3(0,1,0).applyQuaternion(T.root.quaternion);if(up.y<0)flips++;}
assert.equal(T.mode,'dead','crashes eventually (t='+t.toFixed(1)+' s)');assert(t>3.5&&t<14,'flies for a few seconds first ('+t.toFixed(1)+')');
assert(maxY>8,'it flies up and around, peak '+maxY.toFixed(1)+' m');assert(dist>60,'travels a long way ('+dist.toFixed(0)+' m)');assert(flips>10,'tumbles upside down');
assert.equal(A.deaths.length,1,'crash reports the death once');assert(Math.abs(T.root.position.y)<1e-6,'wreck rests on the ground');
const finalHaywire=T.haywire;assert.equal(finalHaywire,null);
// without rocket boots the old kneel-and-fall death is unchanged
const B=await arena({heroes:[hero('b',0,60)]});B.titan.options.rocketBoots=false;B.titan.spawn({x:0,z:0},0);B.step(4);B.titan.destroy();assert(!B.titan.haywire,'plain Titans still kneel and fall');
console.log('PASS Titan rocket-boot landing and runaway-boot death',JSON.stringify({early:+early.toFixed(0),late:+late.toFixed(1),maxY:+maxY.toFixed(0),dist:+dist.toFixed(0),fly:+t.toFixed(1)}));

// Identical valve failures must agree on position and contact at each frame rate.
let reference;
for(const rate of [30,60,120]){
 const a=await arena({heroes:[],seed:23}),t=a.titan;
 t.spawn({x:0,z:0},.7);t.destroy();
 const points=[];
 for(let i=0;i<rate*10&&t.mode!=='dead';i++){
  t.update(1/rate);
  if(i===rate-1){
   const h=t.haywire;
   assert(h.ang.length()>.5,'differential thrust produces torque');
   assert(Math.abs(h.boots[0].power-h.boots[1].power)>1,'one stuck jet');
   assert(t.fx.boots.visible&&t.fx.cloud.visible);
   assert(Math.abs(t.root.position.distanceTo(h.center)-9)<.001,'rotation around the torso');
  }
  if((i+1)%rate===0&&t.haywire)points.push(t.haywire.center.toArray());
 }
 assert.equal(a.deaths.length,1);
 points.push(a.deaths[0].toArray());
 reference??=points;assert.deepEqual(points,reference);
 assert(!t.root.visible&&!t.fx.boots.visible);
 a.step(2);assert(!t.fx.cloud.visible);
 t.spawn({x:0,z:0});assert(t.root.visible&&!t.haywire&&!t.fx.boots.visible);
}

// A thin slab catches the head before the torso. Ignore destroyed cover.
{
 const roof=section(0,30,0,80,.1,80),ghost=section(0,22,0,80,.1,80);
 ghost.collisionDisabled=true;
 const a=await arena({heroes:[]}),t=a.titan,contacts=[];
 t.options.physics={chunks:[ghost,roof]};
 t.options.onImpact=(p,r,hit)=>contacts.push({p,r,hit});
 t.spawn({x:0,z:0});t.destroy();
 until(a,()=>t.mode==='dead',2,1/30);
 a.step(2);assert.equal(contacts.length,1);assert.equal(a.deaths.length,1);
 assert.equal(contacts[0].hit.section,roof);
 assert(Math.abs(contacts[0].p.y-29.95)<.001,'blast sits on the struck face');
 assert.equal(t.haywire,null);
}
{
 const wall=section(10,35,0,.12,70,80);
 const a=await arena({heroes:[],sections:[wall]}),t=a.titan;
 t.spawn({x:0,z:0});t.destroy();t.haywire.vel.x=42;
 until(a,()=>t.mode==='dead',1,1/30);
 assert(Math.abs(t.root.position.x-9.94)<.001,'sideways crash on the wall');
 assert.equal(a.deaths.length,1);
}
console.log('PASS Titan torque, frame-rate independence, wall and roof contacts, exhaust cleanup and respawn');

// Use the same Cannon world and skinned Titan as Mission 4.
const {DestructionWorld}=await import('../dist/destruction.js');
{
 const a=await arena({heroes:[]}),t=a.titan,w=new DestructionWorld();
 t.options.physics=w;
 t.spawn({x:0,z:0});t.destroy();
 until(a,()=>t.mode==='dead');
 const parts=[...t.wreck.parts],boots=parts.filter(p=>p.boot!==null);
 assert.equal(parts.length,10);assert.equal(boots.length,2);
 assert.equal(w.robotWrecks.size,10);
 let vertices=0;
 t.model.scene.traverse(m=>{if(m.isSkinnedMesh)vertices+=m.geometry.index?.count??m.geometry.attributes.position.count;});
 assert.equal(parts.reduce((n,p)=>n+p.mesh.geometry.attributes.position.count,0),vertices,'all rendered triangles retained');
 assert(parts.every(p=>p.mesh.parent===t.scene&&p.body.velocity.length()>0&&p.body.angularVelocity.length()>0));
 const before=boots.map(p=>p.body.velocity.clone());
 t.update(1/60);
 assert(boots.every((p,i)=>p.body.velocity.distanceTo(before[i])>.1),'both rockets apply impulse');
 assert(t.fx.boots.visible);
 const step=n=>{for(let i=0;i<n;i++){w.step(1/60);t.update(1/60);}};
 step(100);assert(!t.fx.boots.visible);
 assert(parts.every(p=>p.mesh.position.distanceTo(p.body.position)<.001),'mesh follows rigid body');
 step(450);assert(t.wreck.material.opacity<1);
 step(60);assert.equal(t.wreck,null);assert.equal(w.wrecks.length,0);
 assert.equal(w.robotWrecks.size,0);assert(parts.every(p=>!p.mesh.parent));
}
{
 const w=new DestructionWorld();w.maxActiveDebris=14;
 const actors=[];
 for(let i=0;i<4;i++){
  const a=await arena({heroes:[],seed:i+5}),t=a.titan;
  actors.push(t);t.options.physics=w;t.spawn({x:0,z:0});t.destroy();
  until(a,()=>t.mode==='dead');
  assert(w.wrecks.length<=14);
 }
 assert.equal(actors.reduce((n,t)=>n+t.wreck.parts.size,0),14,'old fragments recycled at cap');
 for(const t of actors){
  t.update(1/60);t.reset();
  assert(!t.scene.children.some(o=>o.name.startsWith('Titan wreck ')));
  assert(!t.fx.boots?.visible&&!t.fx.cloud.visible);
 }
 assert.equal(w.wrecks.length,0);assert.equal(w.robotWrecks.size,0);
}
console.log('PASS Titan fragments, afterburn, physics, fade, multi-Titan debris budget and reset');
