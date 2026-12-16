// Mission 4 Titans: a braking rocket-boot landing, and a runaway-boots flight ending in a crash. Run: node QA/titan-rocket-boots-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {UnitDamage,traceImpact}=await import('../dist/combat-collision.js?v=r210x');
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
