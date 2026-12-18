import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,next){return s==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(s,c);}});
const THREE=await import('../dist/vendor/three.module.js'),{GLTFLoader}=await import('../dist/vendor/GLTFLoader.js'),{SpiderBruiser}=await import('../dist/spider-bruiser.js'),{UnitDamage,traceImpact}=await import('../dist/combat-collision.js');
const {ActorSilhouettes}=await import('../dist/actor-silhouettes.js');
const bytes=fs.readFileSync(new URL('../dist/city-assets/licensed-robots/breaker-spider.glb',import.meta.url)),asset=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
function fixture(){const scene=new THREE.Scene(),hero={id:'hero',kind:'hero',alive:true,shapes:[{center:{x:0,y:1.4,z:35},half:{x:.5,y:1,z:.5}}]},damage=new UnitDamage(u=>u.entity.destroy()),removed=[],r=new SpiderBruiser(scene,damage,{spiderModel:asset,spawnPosition:{x:0,y:.1,z:0},initialCooldown:100,getTargets:()=>[hero],visible:()=>true,trace:(a,b,id,radius)=>traceImpact(a,b,{targets:[hero],ground:false,radius}),onDebris:s=>({position:new THREE.Vector3().copy(s.position),quaternion:s.quaternion.clone(),velocity:new THREE.Vector3(),angularVelocity:new THREE.Vector3()}),onRemoveDebris:b=>removed.push(b)});r.spawn();r.age=3;return{r,hero,damage,removed};}
for(const hz of[30,60,120]){const {r,hero,damage,removed}=fixture(),other=fixture().r;assert.equal(r.spider.diagnostics().triangles,2944);assert.equal(r.spider.diagnostics().bones,14);const solid=[];r.root.traverse(m=>{if(m.isMesh&&m!==r.warning&&!m.userData.rigidBatched)solid.push(m);});assert.equal(solid.length,1);assert(solid[0].isSkinnedMesh);assert.equal(solid[0].material.length,3);assert.equal(solid[0].geometry.index.count/3,2944);assert(r.spider.meshes.every(m=>!m.visible&&m.userData.rigidBatched));assert.notEqual(r.spider.hip,other.spider.hip);assert.notEqual(r.spider.meshes[0].material,other.spider.meshes[0].material);assert.equal(r.spider.meshes[0].geometry,other.spider.meshes[0].geometry);for(let i=0;i<hz*3;i++){r.update(1/hz,i/hz);for(const l of r.spider.legs)assert(l.contact.getWorldPosition(new THREE.Vector3()).distanceTo(l.foot)<.002);}assert(r.root.position.z>4&&r.spider.steps>8);{const batch=r.spider.batches[0];r.root.updateMatrixWorld(true);const pos=batch.geometry.attributes.position,skin=batch.geometry.attributes.skinIndex;let worst=0;for(let i=0;i<pos.count;i+=7){const src=r.spider.meshes[skin.getX(i)],a=batch.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(batch.matrixWorld),local=a.clone().applyMatrix4(src.matrixWorld.clone().invert());let best=Infinity;const sp=src.geometry.attributes.position;for(let j=0;j<sp.count;j++)best=Math.min(best,local.distanceToSquared(new THREE.Vector3().fromBufferAttribute(sp,j)));worst=Math.max(worst,Math.sqrt(best));}assert(worst<1e-4,'batched SpiderBot vertices follow their parts: '+worst);}const head=r.combatUnit.shapes.find(s=>s.part==='head');assert(head);assert.equal(damage.hurt(r.combatUnit,25,head.center,'head'),50);assert.equal(r.headshots,1);assert(r.headshotSeconds>0);r.update(1/hz,4);assert(r.spider.eye.material.emissiveIntensity>r.spider.eyeRestIntensity);r.stun(1);r.update(.2,4.2);assert(r.stunRemaining>.7);const silhouettes=new ActorSilhouettes();silhouettes.update([r],null,new Set(),0);assert(silhouettes.enemies.length>0);damage.hurt(r.combatUnit,10000,r.aimPoint(),'hull');silhouettes.update([r],null,new Set(),0);assert(silhouettes.enemies.every(e=>!e.overlay.visible));for(const w of r.wrecks)w.group.traverse(m=>{if(m.isMesh){assert(!m.userData.actorSilhouette);assert.notEqual(m.material.depthFunc,THREE.GreaterDepth,'wreck must use ordinary depth testing');}});assert(r.dead&&r.wrecks.length===6);r.reset();r.spawn();assert.equal(removed.length,6);assert.equal(r.combatUnit.health,350);assert.equal(r.combatUnit.maxHealth,350);assert(r.spider.body.visible);assert.equal(r.spider.wreckHome.children.length,0);r.age=3;r.cooldown=0;r.getTargets=()=>[hero];r.moveSpeed=0;for(let i=0;i<hz*3;i++)r.update(1/hz,5+i/hz);assert(r.shots>=4);assert.equal(r.lastBurstModes.length,4);assert.equal(r.projectileSpeed,36);assert.equal(r.leadChance,.33);assert.equal(r.barrel.parent.parent,r.spider.head);console.log('PASS',hz+'Hz','Bruiser supplied mesh/rig, walking contacts, 2x headshots and effects, stun, 6 wrecks/reset, preserved 4-shot bursts/36m/s/33% lead');}

{
 const {r,hero}=fixture(),center=hero.shapes[0].center;
 assert(Math.abs(r.heroRange-70.56)<1e-8);assert(Math.abs(r.weaponRange-231)<1e-8);
 r.moveSpeed=0;r.cooldown=0;
 center.z=74;
 r.selectTarget(r.aimPoint());
 assert.equal(r.target,null,'heroes outside the 70.56 m detection radius are ignored');
 center.z=68;
 for(let i=0;i<60*7;i++)r.update(1/60,i/60);
 assert.equal(r.target,hero);
 assert(r.heroHits>0,'a Bruiser bolt can hit a hero near the reduced acquisition range');
 hero.kind='helicopter';
 center.z=217;
 r.reset();r.spawn();r.age=3;r.cooldown=0;
 for(let i=0;i<60*11;i++)r.update(1/60,i/60);
 assert(r.hits>0,'a Bruiser bolt can reach an objective near the extended weapon range');
 console.log('PASS Bruiser detection range and extended objective weapon range');
}

for(const hz of [30,60,120]){
 const {r,hero}=fixture(),dt=1/hz,times=[];
 r.moveSpeed=0;r.cooldown=0;
 for(let frame=0;frame<10*hz&&times.length<12;frame++){
  const time=frame*dt;
  hero.shapes[0].center.x=2*Math.sin(time);
  const before=r.shots;
  r.update(dt,time);
  if(r.shots>before)times.push(time);
 }
 assert.equal(times.length,12);
 for(let i=1;i<times.length;i++){
  const expected=i%4===0?3:.25;
  assert(Math.abs(times[i]-times[i-1]-expected)<=dt+1e-7,'shot '+(i+1)+' at '+hz+' Hz');
 }
 console.log('PASS',hz+'Hz','three four-shot Bruiser bursts with a three-second firing gap on a moving hero');
}

{
 const {r,hero}=fixture(),center=hero.shapes[0].center;
 hero.entity={};
 r.isRooftopHero=()=>true;
 r.moveSpeed=0;r.cooldown=0;
 center.z=50;center.y=38;
 r.selectTarget(r.aimPoint());
 assert.equal(r.target,null,'a visible rooftop hero inside detection range stays unacquired');
 r.noticeDamageFrom(hero.entity);
 center.z=145;center.y=54;
 for(let i=0;i<6*60;i++)r.update(1/60,i/60);
 assert.equal(r.target,hero);
 assert(r.heroHits>0,'a Bruiser can return fire to a distant rooftop');
 r.visible=()=>false;
 r.selectTarget(r.aimPoint());
 assert.equal(r.target,null,'solid cover breaks rooftop engagement');
 r.visible=()=>true;r.age=r.retaliation.until;
 r.selectTarget(r.aimPoint());
 assert.equal(r.target,null,'retaliation expires');
 r.isRooftopHero=()=>false;center.z=45;
 r.selectTarget(r.aimPoint());
 assert.equal(r.target,hero,'ordinary ground detection remains available');
 r.isRooftopHero=()=>true;
 r.selectTarget(r.aimPoint());
 assert.equal(r.target,hero,'a Bruiser can keep tracking a hero it saw climb to a roof');
 console.log('PASS rooftop stealth, provoked long-range return fire, cover, expiry and pursuit');
}

{
 const {r,hero:rocket}=fixture();
 Object.assign(rocket,{id:'evacuation-rocket',kind:'structure'});
 r.moveSpeed=0;r.cooldown=0;
 rocket.shapes[0].center.z=40;
 for(let i=0;i<180;i++)r.update(1/60,i/60);
 assert.equal(r.target,rocket,'Bruiser keeps the rocket as its objective');
 assert.equal(r.shots,0,'Bruiser holds fire outside the 38.5 m rocket range');
 rocket.shapes[0].center.z=37;
 for(let i=180;i<360;i++)r.update(1/60,i/60);
 assert.equal(r.shots,4,'Bruiser opens fire as soon as it has approached the rocket');
 console.log('PASS close-range evacuation rocket fire');
}

for(const side of [-1,1]){
 const {r,hero}=fixture();
 hero.entity={};
 hero.shapes[0].center={x:25*side,y:40,z:0};
 r.isRooftopHero=()=>true;
 r.objective=()=>new THREE.Vector3(0,.1,100);
 r.moveSpeed=0;r.cooldown=0;
 for(let i=0;i<60;i++)r.update(1/60,i/60);
 assert.equal(r.shots,0,'passing Bruisers do not acquire a rooftop player on sight alone');
 r.noticeDamageFrom(hero.entity);
 for(let i=60;i<300;i++)r.update(1/60,i/60);
 assert.equal(r.target,hero);
 assert(Math.abs(r.root.rotation.y)<1e-8,'the chassis keeps facing down its lane');
 assert(r.heroHits>0,'the mounted gun can aim sideways and up at the same time');
 console.log('PASS rooftop retaliation to the '+(side<0?'left':'right')+' of a Wave Defense lane');
}

{
 const {alertEnemiesToAttacker,ENEMY_ALERT}=await import('../dist/enemy-alert.js');
 const {r:near,hero}=fixture(),{r:victim,damage}=fixture(),{r:far}=fixture(),{r:inactive}=fixture();
 const heroActor={root:{position:new THREE.Vector3(0,30,30)}};
 hero.entity=heroActor;
 hero.shapes[0].center=heroActor.root.position.clone().add(new THREE.Vector3(0,1.4,0));
 const actors=[victim,near,far,inactive];
 for(const r of actors){r.isRooftopHero=()=>true;r.getTargets=()=>[hero];}
 near.root.position.x=20;
 far.root.position.x=ENEMY_ALERT.radius+1;
 inactive.spawned=false;
 const units=actors.map(r=>r.combatUnit);

 heroActor.root.position.y=0;
 alertEnemiesToAttacker(victim.combatUnit,heroActor,units);
 assert.equal(near.retaliation.hero,heroActor,'street-level hits alert nearby enemies');
 near.retaliation=null;
 heroActor.root.position.y=30;
 damage.hurt(victim.combatUnit,1,victim.aimPoint(),'hull');
 alertEnemiesToAttacker(victim.combatUnit,heroActor,units);
 assert.equal(near.retaliation.hero,heroActor,'a nonlethal hit alerts a neighboring Bruiser');
 near.retaliation=null;
 damage.hurt(victim.combatUnit,350,victim.aimPoint(),'hull');
 assert.equal(victim.combatUnit.alive,false);
 alertEnemiesToAttacker(victim.combatUnit,heroActor,units);
 assert.equal(near.retaliation.hero,heroActor,'a kill still alerts a neighboring Bruiser');
 assert.equal(far.retaliation,null);
 assert.equal(inactive.retaliation,null);
 near.visible=()=>false;
 near.selectTarget(near.aimPoint());
 assert.equal(near.target,null,'the alert does not see through buildings');
 near.visible=()=>true;
 near.selectTarget(near.aimPoint());
 assert.equal(near.target,hero);
 near.target=null;
 near.age+=ENEMY_ALERT.seconds;
 near.selectTarget(near.aimPoint());
 assert.equal(near.target,null,'unused alert expires');
 console.log('PASS elevated damage and kills alert only active nearby Bruisers, preserving cover and expiry');
}

{
 const {r,hero}=fixture();
 hero.entity={};
 const point=hero.shapes[0].center;
 for(const yaw of [0,Math.PI/2,Math.PI]){
  r.root.rotation.y=yaw;
  for(const [offset,seen] of [[0,true],[55,true],[65,false],[90,false],[180,false]]){
   const bearing=yaw+offset*Math.PI/180;
   point.x=20*Math.sin(bearing);point.z=20*Math.cos(bearing);
   r.selectTarget(r.aimPoint());
   assert.equal(r.target===hero,seen);
  }
 }
 r.noticeDamageFrom(hero.entity);
 r.selectTarget(r.aimPoint());
 assert.equal(r.target,hero);
 r.age=r.retaliation.until;r.selectTarget(r.aimPoint());
 assert.equal(r.target,null);
 console.log('PASS directional sight, rear hit alert and expiry at three chassis headings');
}

// A started burst is fired in full: losing the target after the first shot (it dash-phases, ducks out of sight or
// dies) no longer cancels the rest; they go to the last point aimed at, a burst-gap apart. A stun still cuts it.
for(const lose of ['phased','hidden','gone']){
 const {r,hero}=fixture(),center=hero.shapes[0].center;r.moveSpeed=0;r.cooldown=0;let sight=true;r.visible=()=>sight;
 const start=r.shots;for(let i=0;i<60*6&&r.shots===start;i++)r.update(1/60,i/60);
 assert.equal(r.shots,start+1,'burst started');assert.equal(r.burstRemaining,3);const aimed=r.burstAim.clone();
 if(lose==='phased')hero.dashPhased=true;else if(lose==='hidden')sight=false;else hero.alive=false;
 const bolts=[];for(let i=0;i<60*1.5;i++){const before=r.shots;r.update(1/60,i/60);if(r.shots>before){const bolt=r.bolts.at(-1);bolts.push({from:bolt.mesh.position.clone(),dir:bolt.dir.clone()});}}
 assert.equal(r.shots,start+4,lose+': all four shots fired after losing the target');assert.equal(r.burstRemaining,0);
 assert.equal(bolts.length,3);for(const b of bolts){const toward=aimed.clone().sub(b.from).normalize();assert(b.dir.dot(toward)>.99,lose+': held shots go to the last aimed point');}
 assert.equal(r.target,null,lose+': the target was dropped');
}
{const {r,hero}=fixture();r.moveSpeed=0;r.cooldown=0;const start=r.shots;for(let i=0;i<60*6&&r.shots===start;i++)r.update(1/60,i/60);
 assert.equal(r.burstRemaining,3);r.stun(1);assert.equal(r.burstRemaining,0,'a stun cuts the burst');const after=r.shots;for(let i=0;i<60*.8;i++)r.update(1/60,i/60);assert.equal(r.shots,after,'no shots while stunned');
 console.log('PASS a started burst fires all four shots after losing the target (phased, hidden, gone); a stun still cuts it');}
{const {readFileSync}=await import('node:fs');const src=readFileSync(new URL('../dist/spider-bruiser.js',import.meta.url),'utf8');
 if(!/eyeStatus\(\)\{[^}]*0xffc21a[^}]*0xff1a1a/.test(src)||!/this\.eyeStatus\(\);this\.sync\(\)/.test(src))throw new Error('Bruiser eye: red when ready, yellow while recovering');console.log('PASS Bruiser eye glows red when ready and yellow while recovering');}

{
 // Regression: two near-equal targets (or a target whose line of sight flickers) must not make the Bruiser flip between them every frame.
 const {r,hero}=fixture();r.moveSpeed=0;r.cooldown=100;
 const mk=(id,z,x)=>({id,kind:'helicopter',alive:true,shapes:[{center:{x,y:1.4,z},half:{x:.5,y:1,z:.5}}]}),a=mk('a',30,0),b=mk('b',30.05,0);
 r.getTargets=()=>[a,b];r.selectTarget(r.aimPoint());const first=r.target.id;let switches=0;
 for(let i=0;i<120;i++){r.targetClock=(r.targetClock||0)+1/60;a.shapes[0].center.z=30+(i%2?.2:-.2);const before=r.target.id;r.selectTarget(r.aimPoint());if(r.target.id!==before)switches++;}
 assert.equal(switches,0,'near-equal targets whose distance order flips each frame never cause a switch');
 // A better kind of target only takes over after the dwell time; a dropped target is replaced at once.
 r.targetClock=0;r.targetSince=0;r.getTargets=()=>[a,b,hero];hero.shapes[0].center.z=30;r.moveSpeed=0;r.selectTarget(r.aimPoint());
 assert.notEqual(r.target.id,'hero','no instant swap for a merely higher-priority kind');
 r.targetClock=1;r.selectTarget(r.aimPoint());assert.equal(r.target.id,'hero','after the dwell the higher-priority hero takes over');
 console.log('PASS Bruiser target hysteresis: no flip-flopping between near-equal targets');
}

{
 // Regression: a target whose sight flickers on and off must not hand the lock to another target each time it drops out.
 const {r}=fixture();r.moveSpeed=0;r.cooldown=100;
 const mk=(id,x)=>({id,kind:'helicopter',alive:true,shapes:[{center:{x,y:1.4,z:30},half:{x:.5,y:1,z:.5}}]}),a=mk('a',0),b=mk('b',2);
 r.getTargets=()=>[a,b];r.selectTarget(r.aimPoint());const first=r.target.id;let switches=0,drop=true;
 const vis=r.visible.bind(r);r.visible=(o,p)=>!(drop&&Math.abs(p.x-(first==='a'?a:b).shapes[0].center.x)<.01)&&vis(o,p);
 for(let i=0;i<120;i++){r.targetClock=(r.targetClock||0)+1/60;drop=i%4<2;const before=r.target.id;r.selectTarget(r.aimPoint());if(r.target.id!==before)switches++;}
 assert.equal(switches,0,'a target flickering in and out of sight keeps the lock');
 // A target that stays gone is replaced once the grace period ends.
 drop=true;for(let i=0;i<60;i++){r.targetClock+=1/60;r.selectTarget(r.aimPoint());}
 assert.notEqual(r.target.id,first,'a target lost for good is replaced after the grace period');
 console.log('PASS Bruiser keeps its lock through brief sight flicker');
}
