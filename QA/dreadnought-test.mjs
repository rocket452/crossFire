// DREADNOUGHT battleship boss on the real hull GLB with stand-in heroes and real combat drones (physics world):
// the descent from the sky, station keeping over the roofs, the turrets, the missile ripple, the keel ion cannon
// (and its overload), the drone launch through the hangar, weak points, battle stations and the crash.
// Run: node QA/dreadnought-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
globalThis.self??=globalThis; // GLTFLoader reaches for self.URL when it tries the (browser-only) JPEG texture
const THREE=await import('../dist/vendor/three.module.js');
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {UnitDamage,traceImpact}=await import('../dist/combat-collision.js?v=merge-4');
const {Dreadnought}=await import('../dist/dreadnought.js');
const {DREADNOUGHT}=await import('../dist/dreadnought-config.js');
const {HARDPOINTS}=await import('../dist/dreadnought-model.js');
const {CombatDrone}=await import('../dist/combat-drone.js');
const {DestructionWorld}=await import('../dist/destruction.js');

const file=fs.readFileSync(new URL('../dist/city-assets/quaternius/imperial-dreadnought.glb',import.meta.url));
const quiet=console.error;console.error=(...a)=>{if(!/Couldn't load texture/.test(String(a[0])))quiet(...a);};
const loadModel=async()=>new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');

function hero(name,x,z,{y=0,active=false}={}){
 const root=new THREE.Object3D();root.position.set(x,y,z);
 return{name,root,active,enabled:true,hits:[],knocks:[],motion:{velocity:new THREE.Vector3(),applyKnockback(v){this.owner.knocks.push(v.clone());}},
  receiveEyeHit(point,power){this.hits.push({point:new THREE.Vector3().copy(point),power});}};
}
const section=(x,y,z,sx,sy,sz)=>({body:{position:{x,y,z},quaternion:{x:0,y:0,z:0,w:1}},size:[sx,sy,sz],state:'intact'});
const bounds={minX:-116,maxX:116,minZ:-116,maxZ:116};
async function arena({heroes,sections=[],drones=0,seed=7,skip=0}={}){
 for(const h of heroes)h.motion.owner=h;
 let s=seed;const random=()=>{s=(s*16807)%2147483647;return (s-1)/2147483646;};
 const damage=new UnitDamage(unit=>unit.entity.destroy?.()),physics=new DestructionWorld(),scene=new THREE.Scene();
 const units=new Map();
 const getTargets=()=>heroes.filter(h=>h.enabled).map((h,i)=>{let u=units.get(h);if(!u){u={id:'hero-'+i,kind:'hero',entity:h};units.set(h,u);}u.alive=true;u.shapes=[{center:h.root.position.clone().add(new THREE.Vector3(0,1.4,0)),half:{x:.5,y:1,z:.5},rotation:h.root.quaternion.clone()}];return u;});
 const pool=Array.from({length:drones},(_,i)=>new CombatDrone(scene,damage,{physics,id:'evac-raider-carrier-drone-'+i,bounds,visible:()=>true,trace:()=>null,roof:()=>null,redirect:()=>null,audio:()=>null,
  particle(){},burst(){},onWreck(){},onRemoveSmoke(){},cameraImpact(){},onRoundHit(){},onEvent(){},groundHeight:()=>0}));
 const events=[],impacts=[],deaths=[];
 const boxes=()=>sections.map(c=>({minX:c.body.position.x-c.size[0]/2,maxX:c.body.position.x+c.size[0]/2,minZ:c.body.position.z-c.size[2]/2,maxZ:c.body.position.z+c.size[2]/2,top:c.body.position.y+c.size[1]/2}));
 const ship=new Dreadnought(scene,damage,await loadModel(),{random,getTargets,groundHeight:()=>0,bounds,getBuildingBoxes:boxes,drones:pool,visible:()=>true,
  rainLanding:(x,z)=>{let y=0;for(const b of boxes())if(x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ)y=Math.max(y,b.top);return new THREE.Vector3(x,y,z);},
  trace:(a,b,owner,r)=>traceImpact(a,b,{sections,targets:getTargets(),radius:r}),onImpact:(p,r,hit)=>impacts.push({p:p.clone(),r,hit}),onDeath:p=>deaths.push(p),onEvent:e=>events.push(e)},{...DREADNOUGHT,skipChance:skip});
 const tick=dt=>{ship.update(dt);for(const d of pool)if(d.spawned)d.update(dt,getTargets());physics.step(dt);for(const d of pool)d.syncWrecks();};
 return{ship,damage,events,impacts,deaths,pool,physics,step:(seconds,dt=1/60,each=null)=>{for(let t=0;t<seconds;t+=dt){each?.(t);tick(dt);}},
  until:(cond,max=30,dt=1/60)=>{for(let t=0;t<max;t+=dt){tick(dt);if(cond())return t;}throw Error('timed out: '+cond.toString().slice(0,120));}};
}
const overlaps=(P,b)=>{const Q=[[b.minX,b.minZ],[b.maxX,b.minZ],[b.maxX,b.maxZ],[b.minX,b.maxZ]];for(const poly of [P,Q])for(let i=0;i<4;i++){const a=poly[i],c=poly[(i+1)%4],nx=c[1]-a[1],nz=a[0]-c[0];const pr=v=>v[0]*nx+v[1]*nz,ps=P.map(pr),qs=Q.map(pr);if(Math.max(...ps)<Math.min(...qs)||Math.max(...qs)<Math.min(...ps))return false;}return true;}; // hull footprint vs building footprint (x, z)
const report={};
const height=S=>S.root.position.y;

// ---- damage feedback: individually damageable hardware flashes red, plain hull does not ---------------------------------
{
 const {EnemyDamageFlash}=await import('../dist/enemy-damage-flash.js');
 const A=await arena({heroes:[hero('a',0,60)]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});A.step(.2);assert.equal(S.mode,'active');
 const red=n=>{let r=0;n.traverse(m=>{if(m.isMesh)for(const x of[].concat(m.material))if(x.emissive)r=Math.max(r,x.emissive.r-x.emissive.g);});return r;};
 const flash=new EnemyDamageFlash(),unit=S.combatUnit;
 const parts={'turret-fl':S.turrets[0].art.mount,'gatling-a':S.gatlings[0].art.mount,'vls-0':S.sys.vls[0].v.group,'cannon':S.ship.cannon.pivot};
 for(const [part,node] of Object.entries(parts)){
  flash.clear();const base=red(node);flash.hit(unit,10,part);assert.equal(flash.states.size,1,part+' flashes');flash.update(0);flash.paint(flash.states.values().next().value);
  assert(red(node)>base+.3,part+' turns red');flash.beginFrame();assert(Math.abs(red(node)-base)<1e-9,part+' colours restored');
 }
 flash.clear();flash.hit(unit,10,'armour');flash.hit(unit,10);assert.equal(flash.states.size,0,'unknown parts do not flash');
 // The main body flashes red on a hull / prow / bridge / engine hit.
 const body=S.ship.meshes,bred=()=>Math.max(...body.map(m=>m.material.emissive?m.material.emissive.r-m.material.emissive.g:0));
 for(const part of['hull','prow','bridge','engine']){flash.clear();const base=bred();flash.hit(unit,10,part);assert.equal(flash.states.size,1,part+' hit flashes the body');flash.update(0);flash.paint(flash.states.values().next().value);assert(bred()>base+.3,'main body turns red on a '+part+' hit');flash.beginFrame();assert(Math.abs(bred()-base)<1e-9,'body restored');}
 S.killTurret(S.turrets[1]);flash.clear();flash.hit(unit,10,'turret-fr');assert.equal(flash.states.size,0,'a destroyed turret no longer flashes');
 console.log('PASS Dreadnought turrets, gatling, VLS and cannon flash red individually; the main body flashes on hull hits; destroyed hardware does not');
}

// ---- model: the CC0 hull plus hardware, and the hit boxes on it --------------------------------------------------------
{
 const A=await arena({heroes:[hero('a',0,60)]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});A.step(.1);
 let tris=0;S.root.traverse(o=>{if(o.isMesh)tris+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
 assert(tris>3000&&tris<6000,'hull plus hardware: '+tris+' triangles');
 const size=new THREE.Box3().setFromObject(S.ship.meshes[0]).getSize(new THREE.Vector3());
 assert(size.z>55&&size.z<62&&size.x>22&&size.x<27,'a ~59 m battleship ('+size.toArray().map(v=>v.toFixed(1))+')');
 const parts=new Set(S.combatUnit.shapes.map(s=>s.part));
 for(const p of ['hull','prow','bridge','engine','cannon','turret-fl','turret-fr','turret-al','turret-ar'])assert(parts.has(p),'hit part '+p);
 assert(!parts.has('hangar'),'the closed hangar is not a target');
 // The bridge box sits on the dome, the cannon box under the bow, the turrets under the keel.
 const box=p=>S.combatUnit.shapes.find(s=>s.part===p).center,c=S.root.position;
 assert(box('bridge').y>c.y+3&&box('cannon').y<c.y-3&&box('cannon').z>c.z+8&&box('turret-ar').y<c.y-3,'weak points where the hardware is');
 report.model={triangles:tris,length:+size.z.toFixed(1),beam:+size.x.toFixed(1),shapes:S.combatUnit.shapes.length};
}

// ---- arrival: it descends from the sky onto station with a downwash at the end ----------------------------------------
{
 const near=hero('near',4,6),A=await arena({heroes:[near]}),S=A.ship;S.spawn({x:0,z:0},0);
 const top=height(S);assert(top>DREADNOUGHT.cruise+DREADNOUGHT.intro.height-1,'starts high in the sky ('+top.toFixed(0)+' m)');
 assert(S.warn&&A.events.some(e=>/descending/.test(e)),'a target ring marks the street below and the descent is announced');
 A.step(DREADNOUGHT.intro.seconds*.5);const mid=height(S);assert(mid<top-100&&mid>DREADNOUGHT.cruise+2,'eases down ('+mid.toFixed(0)+' m half way)');
 assert.equal(S.rounds.length,0,'holds fire on the way down');
 A.until(()=>S.state.name==='opening',DREADNOUGHT.intro.seconds);
 assert(Math.abs(height(S)-DREADNOUGHT.cruise)<.5,'on station at '+height(S).toFixed(1)+' m');
 assert(near.hits.some(h=>h)&&S.stats.heroHits.downwash===1&&!S.warn,'the downwash knocks back a hero under it');
 report.arrival={from:+top.toFixed(0),to:+height(S).toFixed(1)};
}

// ---- station keeping: bow on, at standoff, above the roofs --------------------------------------------------------------
{
 const tower=section(30,40,30,16,80,16),A=await arena({heroes:[hero('a',30,60)],sections:[tower]}),S=A.ship;S.spawn({x:-40,z:-40},0,{intro:'none'});
 A.step(55);
 const p=S.root.position,d=Math.hypot(p.x-30,p.z-60),yaw=Math.atan2(30-p.x,60-p.z),off=Math.abs(Math.atan2(Math.sin(yaw-S.root.rotation.y),Math.cos(yaw-S.root.rotation.y)));
 assert(d>DREADNOUGHT.move.standoff*.55&&d<DREADNOUGHT.move.standoff*1.6,'keeps its standoff ('+d.toFixed(1)+' m)');
 assert(off<.5,'bow on to the target ('+off.toFixed(2)+' rad)');
 const keel=S.stationHeight(30,30);assert(keel>=80+DREADNOUGHT.clearance+S.keel-.01,'station height clears an 80 m tower under the hull ('+keel.toFixed(1)+')');
 report.station={distance:+d.toFixed(1),yawError:+off.toFixed(2)};
}

// ---- heavy flight: capped thrust, slowly building turns and climbs; it steers round (or climbs early over) a tower in
// its path instead of ploughing into it ----------------------------------------------------------------------------------
{
 const M=DREADNOUGHT.move,a=hero('a',0,90),tower=section(0,60,20,18,120,18),A=await arena({heroes:[a],sections:[tower]}),S=A.ship;
 S.spawn({x:6,z:-60},0,{intro:'none'});S.aware.seconds=Infinity;   // this checks the flight round the tower, not the lost-lock timer
 let maxRate=0,maxAccel=0,prev=null,prevV=null,clash=0,closest=Infinity,peak=0;const dt=1/60,top=120;
 A.step(70,dt,()=>{const p=S.root.position.clone(),v=prev?p.clone().sub(prev).setY(0).divideScalar(dt):null;
  if(v&&prevV)maxAccel=Math.max(maxAccel,v.clone().sub(prevV).length()/dt);prevV=v;prev=p;maxRate=Math.max(maxRate,Math.abs(S.yawRate));peak=Math.max(peak,p.y);
  const nx=Math.max(-9,Math.min(9,p.x)),nz=Math.max(11,Math.min(29,p.z)),d=Math.hypot(p.x-nx,p.z-nz);closest=Math.min(closest,d);
  if(overlaps(S.hull(p.x,p.z,S.root.rotation.y,0),{minX:-9,maxX:9,minZ:11,maxZ:29})&&p.y-S.keel<top-.5)clash++;});
 assert(maxRate<=M.turn+1e-6,'turn rate capped at '+M.turn+' rad/s ('+maxRate.toFixed(3)+')');
 assert(maxAccel<=M.accel*1.15+.05,'thrust capped near '+M.accel+' m/s2 ('+maxAccel.toFixed(2)+')');
 assert.equal(clash,0,'the hull never ploughs into the 120 m tower');
 assert(peak<top,'it goes round the tower rather than climbing over it (peak '+peak.toFixed(0)+' m)');
 const p=S.root.position;assert(Math.hypot(p.x-0,p.z-90)<DREADNOUGHT.move.standoff*1.7,'still reaches its station past the tower ('+Math.hypot(p.x,p.z-90).toFixed(0)+' m from the hero)');
 report.heavy={peak:+peak.toFixed(0),maxTurn:+maxRate.toFixed(3),maxAccel:+maxAccel.toFixed(2),closestToTower:+closest.toFixed(1),altitude:+p.y.toFixed(1)};
}

// ---- skipped rotations: with a 30% skip chance some firing opportunities pass without a shot
{
 const run=async skip=>{const a=hero('a',0,40),A=await arena({heroes:[a],skip}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});S.lastAttack='x';S.state.duration=1e9;A.step(60,1/60);return S.stats;};
 const all=await run(0),some=await run(.3),none=await run(1);
 assert.equal(all.skippedShots||0,0,'no skips at 0%');assert(some.skippedShots>0&&some.turretShots>0&&some.turretShots<all.turretShots,'30% skips some torpedoes ('+some.turretShots+' vs '+all.turretShots+', '+some.skippedShots+' held)');
 assert.equal(none.turretShots,0,'a 100% skip never fires');
}
// ---- turrets: slow photon torpedoes with a wide blast; a destroyed turret falls silent ------------------------------------------
{
 const C=DREADNOUGHT.turrets,a=hero('a',0,40),b=hero('b',4.5,43),A=await arena({heroes:[a,b]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});S.lastAttack='x';S.state.duration=1e9;
 let fastest=0,shots=0,last=0,prev=-1;const gaps=[],shooters=new Set();A.step(12,1/60,t=>{for(const r of S.rounds)fastest=Math.max(fastest,C.speed);if(S.stats.turretShots>last){if(prev>=0)gaps.push(t-prev);prev=t;last=S.stats.turretShots;}});
 for(const t of S.turrets)if(t.shots)shooters.add(t.id);
 // One battery: a torpedo every `spacing` s (2.6), evenly spaced, the turrets taking turns.
 assert(S.stats.turretShots>=3&&S.stats.turretShots<=Math.ceil((12-C.firstDelay)/(C.spacing-C.jitter/2))+1,'spaced torpedo cadence: '+S.stats.turretShots+' in 12 s');
 assert(gaps.every(g=>g>=C.spacing-C.jitter/2-.05),'never bunched: '+gaps.map(g=>g.toFixed(2)).join(' '));assert(shooters.size>=3,'turrets take turns: '+[...shooters]);
 assert(S.stats.heroHits.turret>0,'torpedoes hit the hero: '+S.stats.heroHits.turret);
 assert(a.hits.length&&b.hits.length,'the wide blast also catches a hero standing 5 m away');
 assert(C.blast>=6&&C.speed>=50&&C.speed*C.life>=C.range,'big blast, fast flight (52 m/s) that still reaches the turret range');
 const fl=S.turrets.find(t=>t.id==='turret-fl'),c=S.combatUnit.shapes.find(s=>s.part==='turret-fl').center,before=S.combatUnit.health;
 A.damage.hurt(S.combatUnit,C.health+10,c,'turret-fl');
 assert(fl.dead&&S.stats.turretsDestroyed===1&&!S.combatUnit.shapes.some(s=>s.part==='turret-fl'),'turret destroyed and its box removed');
 assert(before-S.combatUnit.health>=C.health,'turret damage also counts against the hull');
 shots=fl.shots;A.step(8);assert.equal(fl.shots,shots,'a destroyed turret stays silent');
 assert(A.events.some(e=>/turret destroyed/.test(e)),'turret kill announced');
 report.turrets={torpedoes:S.stats.turretShots,hits:S.stats.heroHits.turret};
}

// ---- walkable deck and gatling deck guns ---------------------------------------------------------------------------------
{
 const {landOnPlatform,platformAttachment,carryPlatform}=await import('../dist/moving-platform.js');
 const street=hero('street',0,60),A=await arena({heroes:[street]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});S.lastAttack='x';S.state.duration=1e9;A.step(.2);
 const decks=S.walkableDecks();assert.equal(decks.length,DREADNOUGHT.deck.slabs.length,'deck slabs');
 // The walkable spine is continuous from the nose to the stern: a hero anywhere on it has a deck under their feet
 // (no gaps to fall through), and walking straight along any lane never meets a drop or rise bigger than a step,
 // except the raised bridge block in the middle lane.
 const deckTop=(x,z)=>{const hit=traceImpact(S.ship.point([x,4,z]),S.ship.point([x,0,z]),{sections:decks,radius:0,ground:false});return hit?S.ship.hull.worldToLocal(new THREE.Vector3().copy(hit.point)).y:null;};
 const holes=[];let worstStep=0;
 for(const x of[-2.2,-1.8,-1.4,1.4,1.8,2.2,0]){let prev=null;for(let z=10.3;z>=-6.6;z-=.1){const y=deckTop(x,z);if(y==null){holes.push([x,+z.toFixed(1)]);prev=null;continue;}
  if(prev!=null&&x!==0)worstStep=Math.max(worstStep,Math.abs(y-prev)*DREADNOUGHT.scale);prev=y;}}
 assert.equal(holes.length,0,'no holes in the deck: '+JSON.stringify(holes.slice(0,8)));
 assert(worstStep<.46,'side lanes have no step over 0.46 m: '+worstStep.toFixed(2));
 // A real runner walks the whole length of each side lane on the flying ship without falling through.
 const {RunnerMotion}=await import('../dist/runner-motion.js');
 for(const lane of[-1.8,1.8]){
  const r=new RunnerMotion();r.bounds={minX:-1e4,maxX:1e4,minZ:-1e4,maxZ:1e4};r.getPlatforms=()=>decks;
  const start=S.ship.point([lane,1.25,9.5]);r.reset({x:start.x,y:start.y,z:start.z});r.support=decks[0];r.platform=platformAttachment(decks[0],start);
  let local=null,fell=false;
  A.step(6,1/60,dt=>{if(fell||local&&local.z<-6.3)return;const a=S.ship.point([lane,1.2,9]),b=S.ship.point([lane,1.2,-6]);r.yaw=Math.atan2(b.x-a.x,b.z-a.z);
   r.step({forward:1,player:true},1/60,[]);local=S.ship.hull.worldToLocal(new THREE.Vector3(r.position.x,r.position.y,r.position.z));if(local.y<.9)fell=true;});
  assert(!fell&&local.z<-6,'runner walks the '+(lane<0?'port':'starboard')+' lane nose to stern: reached z '+local.z.toFixed(1)+' y '+local.y.toFixed(2));
 }
 // A hero dropping onto the foredeck lands on its top surface.
 const fore=decks[0],top=S.ship.point([0,1.25,5.4]),drop=top.clone().add(new THREE.Vector3(0,4,0)),land=landOnPlatform(drop,top.clone().add(new THREE.Vector3(0,-1,0)),decks);
 assert(land&&land.section===fore&&Math.abs(land.point.y-top.y)<.05,'lands on the foredeck');
 // Standing on it, the hero rides along as the ship flies.
 const attach=platformAttachment(fore,land.point),rider=new THREE.Vector3().copy(land.point);A.step(3);carryPlatform(attach,rider);
 assert(rider.distanceTo(S.ship.point([0,1.25,5.4]))<1,'carried along with the deck');
 // Heroes on the street are never engaged by the deck guns.
 assert.equal(S.stats.gatlingShots,0,'deck guns ignore heroes on the street');
 // A hero on the deck: the guns spin up, hose them and knock them outward off the ship.
 const deckHero=hero('deck',rider.x,rider.z,{y:rider.y});const B=await arena({heroes:[deckHero]}),T=B.ship;T.spawn({x:0,z:0},0,{intro:'none'});T.lastAttack='x';T.state.duration=1e9;B.step(.1);
 const spot=T.ship.point([1.5,1.25,3]);deckHero.root.position.copy(spot);
 B.step(DREADNOUGHT.gatlings.spin+1.2,1/60,()=>{const p=T.ship.point([1.5,1.25,3]);if(!deckHero.knocks.length)deckHero.root.position.copy(p);});
 // One rear deck gun, raised so that it covers the fore deck as well.
 assert.equal(T.gatlings.length,1,'one rear deck gun');assert(T.stats.gatlingShots>0,'the raised gun now reaches a hero on the fore deck');
 // On the back of the ship it winds up slowly (barrels accelerating, no rounds yet), then hoses the hero off.
 const rear=()=>T.ship.point([1.2,1.15,-4.6]),g=T.gatlings[0];T.stats.gatlingShots=0;T.stats.heroHits.gatling=0;deckHero.knocks.length=0;g.state="idle";g.spin=0;g.clock=0;deckHero.root.position.copy(rear());
 // Acquisition is the combat drone's: a yellow cone sweeps toward the hero, flashes red for the lock time, then the burst fires.
 const spins=[],subs=new Set();let coneSeen=false;
 for(let i=0;i<60*8&&g.state!=='fire';i++){B.step(1/60,1/60,()=>{deckHero.root.position.copy(rear());});spins.push(g.spin);if(g.state==='spin'){subs.add(g.sub);coneSeen||=g.cone?.visible===true;}}
 assert.equal(T.stats.gatlingShots,0,'no rounds while the cone acquires');assert(g.state==='fire','the gun commits after the lock');
 assert(subs.has('sweep')&&subs.has('lock'),'sweeps, then locks: '+[...subs]);assert(coneSeen,'the targeting cone is shown while acquiring');
 assert(spins[spins.length-1]>spins[0]&&Math.max(...spins)>3,'barrels spin up through the lock');
 let atKnock=null;B.step(1.6,1/60,()=>{if(!deckHero.knocks.length)deckHero.root.position.copy(rear());else atKnock??=deckHero.root.position.clone().sub(T.root.position);});
 assert(T.stats.gatlingShots>5&&T.stats.heroHits.gatling>0,'rear gun hoses the hero: '+T.stats.gatlingShots+' rounds, '+T.stats.heroHits.gatling+' hits');
 const k=deckHero.knocks[0],out=new THREE.Vector3(atKnock.x,0,atKnock.z).normalize();
 assert(k&&new THREE.Vector3(k.x,0,k.z).normalize().dot(out)>.3&&k.y>0,'knocked outward, off the deck '+JSON.stringify(k)+' '+JSON.stringify(out));
 assert(B.events.some(e=>/Deck guns firing/.test(e)),'deck gun announced');
 const box=T.combatUnit.shapes.find(s=>s.part===g.id);assert(box,'deck gun hit box');
 B.damage.hurt(T.combatUnit,DREADNOUGHT.gatlings.health+5,box.center,g.id);assert(g.dead&&!T.combatUnit.shapes.some(s=>s.part===g.id),'deck gun destroyed');
 // Aim assist from above picks the deck hardware, from below the underside.
 assert(T.aimPoint(spot.clone().add(new THREE.Vector3(0,3,0))).y>T.root.position.y&&T.aimPoint(new THREE.Vector3(0,0,60)).y<T.root.position.y,'aim points by side');
 S.destroy();assert(S.walkableDecks().length>0,'a falling wreck can still be stood on');
 report.deck={gatlingRounds:T.stats.gatlingShots,hits:T.stats.heroHits.gatling};
}

// ---- missile ripple: hatches, marked impacts round the target, building hits --------------------------------------------------
{
 const a=hero('a',0,45),roof=section(9,10,45,8,20,8),A=await arena({heroes:[a],sections:[roof]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});
 A.step(.2);S.force('missiles');A.until(()=>S.attack==='missiles');
 A.until(()=>S.ship.hatch>=1,3);
 A.until(()=>S.missiles.length>=3,3);
 assert(S.missiles.every(m=>m.decal),'every missile marks its impact point');
 for(const m of S.missiles)assert(Math.hypot(m.goal.x-0,m.goal.z-45)<DREADNOUGHT.missiles.spread+2,'impact marked near the target');
 A.until(()=>S.attack===null,10);
 assert.equal(S.stats.missiles,DREADNOUGHT.missiles.count,'a full ripple');
 assert.equal(S.ship.hatch,0,'hatches closed again (the ripple is still in the air)');
 A.step(3);assert(S.missiles.length===0&&S.fx.kit.decals.every(d=>d.kind!=='warn'),'all missiles resolved and their rings cleared');
 assert(S.stats.heroHits.missiles>0,'missiles hit the hero');
 assert(A.impacts.some(i=>i.hit?.kind==='building'),'a missile that lands on the roof next to the hero hits the building');
 report.missiles={launched:S.stats.missiles,hits:S.stats.heroHits.missiles,impacts:A.impacts.length};
}

// ---- keel ion cannon: charge, sweep after the target, burn through a building in the way ---------------------------------------------
{
 const a=hero('a',0,50,{active:true}),wall=section(0,6,40,14,12,2),A=await arena({heroes:[a],sections:[wall]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});
 A.step(.2);S.force('cannon');A.until(()=>S.attack==='cannon');
 A.until(()=>S.charging,4);A.step(.05);assert(S.fx.base.sight.visible&&S.fx.base.lensGlow.visible,'charge glow and sight line');
 A.until(()=>S.beam?.phase==='fire',DREADNOUGHT.cannon.charge+1);
 assert(S.ship.cannon.pitch>.3,'the barrel has pitched down onto the street ('+S.ship.cannon.pitch.toFixed(2)+')');
 const impacts=A.impacts.length;A.step(1.2);
 assert(A.impacts.length>impacts&&A.impacts.some(i=>i.hit?.kind==='building'),'the beam burns into the building in its path');
 wall.body.position.y=-100; // the building is gone: the beam reaches the hero
 A.until(()=>S.attack===null,8);
 assert(S.stats.heroHits.cannon>0&&S.stats.beamTicks>0,'the sweep catches the hero: '+S.stats.heroHits.cannon);
 assert(!S.fx.base.beam.visible,'beam off afterwards');
 report.cannon={ticks:S.stats.beamTicks,hits:S.stats.heroHits.cannon};
}
// Revision 522: the beam keeps up with a hero running across at 11 m/s for its whole (longer) burn, and the torpedo battery
// keeps firing through the cannon attack.
{
 const C=DREADNOUGHT.cannon,a=hero('a',-20,55,{active:true}),A=await arena({heroes:[a]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});
 assert(C.sweepSpeed>=13&&C.fire>=4.5,'faster, longer sweep');
 A.step(.2);S.force('cannon');A.until(()=>S.attack==='cannon');const torpedoes=S.stats.turretShots;
 A.until(()=>S.beam?.phase==='fire',8);let fired=0,worst=0;
 A.step(C.fire+1,1/60,()=>{if(S.beam?.phase!=='fire'||S.attack!=='cannon')return;fired+=1/60;a.root.position.x+=11/60;
  if(fired>1){const g=S.beam.aim,d=Math.hypot(g.x-a.root.position.x,g.z-a.root.position.z);worst=Math.max(worst,d);}});
 assert(fired>=C.fire-.1,'burns for '+fired.toFixed(2)+' s');assert(worst<4,'tracks the running hero within '+worst.toFixed(2)+' m');
 assert(S.stats.turretShots>torpedoes,'torpedoes keep coming during the cannon attack');
 report.cannonTracking={fired:+fired.toFixed(2),worst:+worst.toFixed(2),torpedoes:S.stats.turretShots-torpedoes};
}
// Overload: enough damage to the keel cannon while it charges blows the shot and stuns the ship.
{
 const a=hero('a',0,50),A=await arena({heroes:[a]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});
 A.step(.2);S.force('cannon');A.until(()=>S.charging,6);
 const c=S.combatUnit.shapes.find(s=>s.part==='cannon').center,dealt=A.damage.hurt(S.combatUnit,DREADNOUGHT.cannon.overloadFraction*DREADNOUGHT.health/DREADNOUGHT.parts.cannonCharging+5,c,'cannon');
 assert(dealt>DREADNOUGHT.cannon.overloadFraction*DREADNOUGHT.health*.99,'charging cannon takes '+DREADNOUGHT.parts.cannonCharging+'x');
 A.step(.05);assert(S.stats.overloads===1&&S.attack===null&&S.stunRemaining>0,'overloaded: shot blown, ship stunned');
 assert(A.events.some(e=>/overloaded/.test(e)),'overload announced');
 const shots=S.stats.turretShots;A.step(1);assert.equal(S.stats.turretShots,shots,'stunned batteries hold fire');
 report.overload={stun:+S.stunRemaining.toFixed(1)};
}

// ---- drone launch: drop to deploy height, open the hangar (a weak point), launch drones at the hero ------------------------------------
{
 const a=hero('a',10,50),A=await arena({heroes:[a],drones:4}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});
 A.step(.2);S.force('drones');A.until(()=>S.attack==='drones');
 assert(A.events.some(e=>/hangar is exposed/.test(e)),'the launch is announced');
 A.until(()=>S.launch?.phase==='open',DREADNOUGHT.drones.descend+2);
 assert(height(S)<DREADNOUGHT.cruise-8,'dropped towards deploy height ('+height(S).toFixed(1)+' m)');
 A.until(()=>S.ship.bay>.6,2);A.step(.05);
 const hangar=S.combatUnit.shapes.find(s=>s.part==='hangar');assert(hangar,'the open hangar is a target');
 assert(Math.abs(A.damage.hurt(S.combatUnit,100,hangar.center,'hangar')-100*DREADNOUGHT.parts.hangar)<1e-6,'hangar takes '+DREADNOUGHT.parts.hangar+'x while open');
 {const crits=[];A.damage.onCritical=(u,p,part,m)=>crits.push([part,m]);
  const ts=S.combatUnit.shapes.find(x=>/^turret-/.test(x.part));if(ts){const t=S.turrets.find(x=>x.id===ts.part);if(t&&!t.dead){const dealt=A.damage.hurt(S.combatUnit,10,ts.center,ts.part);assert(Math.abs(dealt-10*DREADNOUGHT.parts.turret)<1e-6&&DREADNOUGHT.parts.turret>1.05,'turrets take weak-point damage');assert(crits.some(c=>c[0]===ts.part),'a turret hit raises the weak-point effect');}}
  assert(DREADNOUGHT.parts.gatling>1.05&&DREADNOUGHT.parts.vls>1.05,'gatling and launchers are weak points too');A.damage.onCritical=null;}
 A.until(()=>S.attack===null,10);
 const live=A.pool.filter(d=>d.spawned&&d.combatUnit?.alive);
 assert.equal(live.length,DREADNOUGHT.drones.perLaunch,'launched '+live.length+' drones');
 assert(S.stats.dronesLaunched===DREADNOUGHT.drones.perLaunch&&S.ship.bay===0&&!S.combatUnit.shapes.some(s=>s.part==='hangar'),'hangar closed and no longer a target');
 A.step(10);
 for(const d of live){const p=d.root.position;assert(Math.hypot(p.x-10,p.z-50)<40&&p.y<DREADNOUGHT.cruise-10,'drone flew down to the hero ('+p.toArray().map(v=>v.toFixed(0))+')');}
 A.until(()=>height(S)>DREADNOUGHT.cruise-2,40); // vertical moves are slow (move.climb 1.4 m/s)
 assert(height(S)>DREADNOUGHT.cruise-2,'climbed back to station ('+height(S).toFixed(1)+')');
 // Cap and cooldown: no relaunch right away, and never more than the cap alive.
 assert.notEqual(S.chooseAttack(),'drones','hangar cooling down');
 S.droneCooldown=0;assert.equal(S.chooseAttack(),'drones','cap not reached: it launches again');
 for(const d of A.pool)if(!d.spawned)d.spawn({x:0,y:16,z:0});S.lastAttack='missiles';S.droneCooldown=0;assert.notEqual(S.chooseAttack(),'drones','no launch at the cap');
 report.drones={launched:S.stats.dronesLaunched};
}

// ---- weak points and battle stations --------------------------------------------------------------------------------------------
{
 const A=await arena({heroes:[hero('a',0,50)]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});A.step(.1);
 const at=p=>S.combatUnit.shapes.find(s=>s.part===p).center;
 assert(Math.abs(A.damage.hurt(S.combatUnit,100,at('hull'),'hull')-100*DREADNOUGHT.parts.hull)<1e-6,'armoured hull');
 assert(Math.abs(A.damage.hurt(S.combatUnit,100,at('bridge'),'bridge')-100*DREADNOUGHT.parts.bridge)<1e-6,'the bridge dome is soft');
 assert(Math.abs(A.damage.hurt(S.combatUnit,100,at('engine'),'engine')-100*DREADNOUGHT.parts.engine)<1e-6,'engines are soft');
 const aim=S.aimPoint(new THREE.Vector3(0,0,50));assert(aim.y<S.root.position.y,'heroes below are pointed at its underside');
 S.combatUnit.health=S.combatUnit.maxHealth*DREADNOUGHT.overdrive.at-1;A.step(.1);
 assert(S.overdrive&&A.events.some(e=>/BATTLE STATIONS/.test(e)),'battle stations below '+DREADNOUGHT.overdrive.at*100+'%');
 assert.equal(S.droneCap(),DREADNOUGHT.drones.overdriveCap,'more drones at battle stations');
}

// ---- thunder punch and damage state ----------------------------------------------------------------------------------------------------
{
 const A=await arena({heroes:[hero('a',0,50)]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});A.step(.1);
 const at=p=>S.combatUnit.shapes.find(s=>s.part===p).center,max=S.combatUnit.maxHealth;
 assert.equal(S.damageSeverity(),0,'no damage state at full health');
 for(const part of ['hull','bridge','engine'])assert.ok(S.punchPower(1500,part)*S.config.parts[part]>=max*.5,'a full punch removes half its health through the '+part);
 assert.equal(S.punchPower(300,'turret'),300,'hardpoints keep their own health pools');
 assert.ok(S.punchPower(300,'hull')*S.config.parts.hull<max*.2,'a weak punch stays weak');
 A.damage.hurt(S.combatUnit,S.punchPower(1500,'hull'),at('hull'),'hull');A.step(.1);
 assert.ok(S.combatUnit.alive&&S.damageSeverity()>0&&S.damageSeverity()<.1,'first full punch leaves it just under half and smoking');
 const smoke=S.fx.diagnostics?.();A.step(1);
 A.damage.hurt(S.combatUnit,S.punchPower(1500,'hull'),at('hull'),'hull');assert.ok(!S.combatUnit.alive,'second full punch destroys it');
 const B=await arena({heroes:[hero('a',0,50)]}),T=B.ship;T.spawn({x:0,z:0},0,{intro:'none'});B.step(.1);T.combatUnit.health=T.combatUnit.maxHealth*.25;B.step(.1);
 {let blasts=0;const w=T.fx.weaponBlast.bind(T.fx);T.fx.weaponBlast=(...a)=>{blasts++;return w(...a);};for(let i=0;i<120;i++)B.step(.05);assert.equal(blasts,0,'a damaged ship smokes but has no inner explosions until it dies');}
 assert.ok(Math.abs(T.damageSeverity()-.5)<.01&&T.ship.hullMaterial.userData.uniforms.uHeat.value>.3,'half-dead hull glows red');
}

// ---- death: it falls, crashes into the city and sinks away ----------------------------------------------------------------------------------
{
 const a=hero('a',0,20),A=await arena({heroes:[a]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});A.step(.2);
 A.damage.hurt(S.combatUnit,1e7,S.root.position.clone(),'bridge');
 assert(S.mode==='dying'&&!S.combatUnit.alive&&S.combatUnit.shapes.length===0,'destroyed: no longer a target');
 assert(A.events.some(e=>/going down/.test(e)),'the fall is announced');
 const y0=height(S);A.until(()=>S.mode==='dead',20);
 assert(S.walkableDecks().length>0,'the wreck can still be stood on');
 assert(S.crashed&&A.deaths.length===1&&height(S)<y0-15,'crashed into the street ('+height(S).toFixed(1)+' m)');
 assert(S.ship.body.rotation.x>.1,'nosed over as it fell');
 assert(S.turrets.every(t=>t.dead)&&S.gatlings.every(g=>g.dead)&&S.sys.cannon.dead,'the crash destroys every surviving turret, deck gun and the keel cannon');
 assert(A.impacts.length>=3&&A.events.some(e=>/DREADNOUGHT destroyed/.test(e)),'crash blasts the city');
 {const yc=S.root.position.y;let up=0,skid=0;const x0=S.root.position.clone();A.step(3,1/60,()=>{up=Math.max(up,S.root.position.y-yc);});skid=S.root.position.distanceTo(x0);assert(up<4,'a heavy wreck does not bounce back up ('+up.toFixed(2)+' m)');assert(S.slide===null||S.slide.length()<1.5,'it skids to a halt');report.skid=+skid.toFixed(1);}
 assert(S.debris.pieces.length>=18&&S.debris.torn.length===0,'the hull sheds plates; the gun mounts ride on the two halves ('+S.debris.pieces.length+' pieces)');
 {const before=S.debris.pieces.map(q=>q.mesh.position.y);A.step(.5);assert(S.debris.pieces.every(q=>q.rest||q.sliding||q.mesh.position.y!==before[S.debris.pieces.indexOf(q)]),'debris is settling or in flight');A.step(4);assert(S.debris.pieces.every(q=>q.rest||q.mesh.position.y<q.half+60),'plates come down');assert(S.debris.pieces.filter(q=>q.own&&q.age<=q.life).every(q=>q.mesh.position.y>=-1&&q.mesh.position.y<30),'plates land on the street, not through it (until they start to sink)');}
 {assert(S.split.active&&S.split.halves.length===2,'it broke in half');const low=S.split.clearance();assert(low<1.5&&low>-3,'both halves rest on the ground ('+low.toFixed(1)+' m)');
  // The hull's own body (not the narrow hanging gun mounts, which sink into the street) must lie near the ground: the mounts used to hold the wreck ~7 m up.
  S.split.halves.forEach(h=>{h.g.updateMatrixWorld(true);let lowest=Infinity;const b=new THREE.Box3(),sz=new THREE.Vector3();h.g.traverse(o=>{if(!o.isMesh||!o.geometry)return;for(let n=o;n;n=n.parent)if(!n.visible)return;if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);b.getSize(sz);if(sz.x>6&&sz.z>6&&isFinite(b.min.y))lowest=Math.min(lowest,b.min.y);});assert(lowest<3,'the hull body lies on the ground, not propped up by the guns ('+lowest.toFixed(1)+' m up)');});
 }
 A.step(DREADNOUGHT.death.sinkAfter+DREADNOUGHT.death.sinkSeconds+.5);assert(!S.root.visible,'the wreck sinks away');assert(S.walkableDecks().length===0,'and its decks go with it');
 assert(S.debris.pieces.length===0,'debris sinks away with the wreck');
 S.reset();assert(S.turrets.every(x=>x.art.yaw.parent!==S.scene)&&S.debris.torn.length===0,'reset puts the torn-off gun mounts back on the hull');assert(!S.spawned&&!S.root.visible&&!A.damage.units.some(u=>u.entity===S),'reset clears it');
 report.death={impacts:A.impacts.length};
}
// ---- every weapon system can be destroyed one by one: keel cannon, each VLS block, the hangar ---------------------------------
{
 const A=await arena({heroes:[hero('a',0,40)]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});A.step(.1);
 const parts=new Set(S.combatUnit.shapes.map(s=>s.part));assert(parts.has('vls-0')&&parts.has('vls-1')&&parts.has('cannon'),'weapons have hit boxes');
 // Doors: they swing open downward (not into the hull) and ease.
 S.ship.setBay(1);const d=S.ship.hangar.doors[1];const tip=d.door.localToWorld(new THREE.Vector3(-d.side*.65,0,0)),hingeP=d.hinge.getWorldPosition(new THREE.Vector3());assert(tip.y<hingeP.y-.5,'open bay doors hang below the hull');S.ship.setBay(0);
 S.ship.setBay(1);A.step(.05);assert(S.combatUnit.shapes.some(s=>s.part==='hangar'),'open hangar is a target');
 A.damage.hurt(S.combatUnit,600,S.root.position.clone(),'hangar');assert(S.sys.hangar.dead,'hangar destroyed');A.step(.05);
 assert(!S.combatUnit.shapes.some(s=>s.part==='hangar')&&S.ship.bay===0,'a dead hangar is closed and no longer a target');
 S.lastAttack='x';assert(S.chooseAttack()!=='drones','no more drone launches');
 A.damage.hurt(S.combatUnit,1500,S.root.position.clone(),'cannon');assert(S.sys.cannon.dead,'cannon destroyed');
 for(let i=0;i<20;i++){S.lastAttack=null;assert(S.chooseAttack()!=='cannon','the dead cannon never fires');}
 A.damage.hurt(S.combatUnit,900,S.root.position.clone(),'vls-0');assert(S.sys.vls[0].dead&&!S.sys.vls[1].dead,'one missile block down');
 S.lastAttack=null;S.beginAttack('missiles');S.launchMissile(0);S.launchMissile(1);assert(S.missiles.length===2,'the other block still fires');
 A.damage.hurt(S.combatUnit,900,S.root.position.clone(),'vls-1');S.lastAttack=null;S.toIdle();
 assert(S.chooseAttack()!=='missiles'&&S.chooseAttack()===null,'with every weapon gone it stops attacking big');
 assert(A.events.some(e=>/keel ion cannon destroyed/.test(e))&&A.events.some(e=>/hangar destroyed/.test(e))&&A.events.some(e=>/missile blocks destroyed/.test(e)),'announced');
 S.reset();S.spawn({x:0,z:0},0,{intro:'none'});assert(!S.sys.cannon.dead&&!S.sys.hangar.dead&&S.sys.vls.every(x=>!x.dead),'reset revives every system');
 // Light Volley: three comets destroy any hardpoint (damageRobotHit raises each comet to a third of its full health).
 {const full=p=>S.hardpointHealth(p);assert.equal(full('vls-0'),250);assert.equal(full('cannon'),250);assert.equal(full('hull'),0,'the hull is not a hardpoint');
  const turretId=S.turrets[0].id,gat=S.gatlings[0].id;assert.equal(full(turretId),250);assert.equal(full(gat),250);
  for(const id of [turretId,gat,'vls-0','cannon']){const comet=full(id)/3+.01;for(let i=0;i<3;i++)A.damage.hurt(S.combatUnit,comet,S.root.position.clone(),id);}
  assert(S.turrets[0].dead&&S.gatlings[0].dead&&S.sys.vls[0].dead&&S.sys.cannon.dead,'three comets destroy a turret, the gatling, a VLS block and the cannon');}
 report.systems='ok';
}
// ---- torpedoes burst against another enemy robot without hurting it -------------------------------------------------------------
{
 const A=await arena({heroes:[hero('a',0,60)]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});S.state.duration=1e9;A.step(.1);
 const t=S.turrets[0],muzzle=S.ship.muzzle(t.art,0),dir=new THREE.Vector3(0,0,1);
 const other=A.damage.add('other-robot','robot',{},1000);other.shapes=[{part:'hull',center:muzzle.clone().addScaledVector(dir,12),half:{x:4,y:4,z:4},rotation:new THREE.Quaternion()}];
 S.fireRound(t,muzzle.clone().addScaledVector(dir,40));assert(S.rounds.length===1,'torpedo launched');
 const before=A.impacts.length,hp=other.health;let burst=false;for(let i=0;i<120&&S.rounds.length;i++){A.step(1/60,1/60);}
 assert(S.rounds.length===0,'the torpedo burst');assert(other.health===hp,'no friendly fire on the other robot');
 report.torpedoAlly='ok';
}
// ---- lost lock: 7 s behind cover drops the target and the ship flies on toward the last-seen bearing ----------------------------
{
 const h=hero('a',60,0),A=await arena({heroes:[h]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});S.state.duration=1e9;A.step(2);
 assert(S.targets().length===1,'visible hero is a target');
 const wall=[{body:{position:{x:30,y:20,z:0},quaternion:{x:0,y:0,z:0,w:1}},size:[4,80,200],state:'intact'}];
 S.options.trace=(a,b)=>{const hit=traceImpact(a,b,{sections:wall,targets:[],radius:.15});return hit;};
 A.step(5,1/30);assert(S.targets().length===1,'5 s behind cover: still locked');
 A.step(4,1/30);assert(S.targets().length===0,'over 7 s behind cover: lock lost');
 const x0=S.root.position.x;A.step(8,1/30);
 assert(S.root.position.x>x0+.5,'drifts toward the last-seen side ('+(S.root.position.x-x0).toFixed(1)+' m)');
 report.lostLock='ok';
}
// ---- the 2.4 m beam is stopped by the edge of a tower it would only graze with a thin line ----------------------------------------------------
{
 const wall=section(1.4,30,32,1,80,4),h=hero('a',0,70),A=await arena({heroes:[h],sections:[wall]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});S.state.duration=1e9;A.step(.1);
 S.force('cannon');A.until(()=>S.beam&&S.beam.phase==='fire',30);A.step(.4);
 assert(S.beam.end.z<35,'the beam stops at the tower edge it only grazes ('+S.beam.end.toArray().map(v=>v.toFixed(1))+')');
 report.beamGraze='ok';
}
// ---- a hero who moves behind cover while the beam is tracking him is not burnt, even right at the edge of the burn splash --------------------
{
 const wall=section(0,30,30,20,70,3),h=hero('a',26,70),A=await arena({heroes:[h],sections:[wall]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});S.state.duration=1e9;A.step(.1);
 S.force('cannon');A.until(()=>S.beam&&S.beam.phase==='fire',30);
 for(let i=0;i<30;i++)A.step(1/30);assert(S.stats.beamTicks>0,'the exposed hero is burnt first');
 for(let i=0;i<60;i++){A.step(1/30);if(h.root.position.x>0)h.root.position.x-=14/30;}
 const ticks=S.stats.beamTicks;for(let i=0;i<30;i++)A.step(1/30);
 assert.equal(S.stats.beamTicks,ticks,'no more damage once he is behind the tower');
 report.beamCover='ok';
}
// ---- a hero riding the deck: the keel guns cannot fire through the hull; missiles come down on the deck, never on the ship ----------------------
{
 const h=hero('a',0,60),A=await arena({heroes:[h]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});S.state.duration=1e9;A.step(.5);
 const stand=()=>{h.root.position.copy(S.ship.point([0,1.3,-4.7]));};stand();A.step(.1);stand();
 assert(S.riding(S.targets()[0]),'standing on the rear deck counts as riding');
 const hp0=S.combatUnit.health;let rounds=0,missiles=0,exploded=0;
 const orig=S.explodeMissile.bind(S);S.explodeMissile=(m,hit)=>{if(m.rel)exploded++;return orig(m,hit);};
 const of=S.fireRound.bind(S);S.fireRound=(t,aim)=>{rounds++;return of(t,aim);};
 S.toIdle?.();S.state.t=S.state.duration;
 for(let i=0;i<60*14;i++){stand();A.step(1/60);if(S.missiles.some(m=>m.rel))missiles++;}
 assert.equal(rounds,0,'no torpedo is fired up through the hull at a rider');
 assert(missiles>0&&exploded>0,'deck-defence missiles were launched and came down ('+exploded+' exploded)');
 assert.equal(S.combatUnit.health,hp0,'the ship takes no damage from its own missiles');
 assert(h.knocks.length+h.hits.length>0,'the rider is hit and thrown');
 report.rider='ok';
}
// ---- the dorsal gatling sits high enough to see a hero on the foredeck over the bridge (checked against the real hull mesh) --------------------
{
 const A=await arena({heroes:[hero('a',0,60)]}),S=A.ship;S.spawn({x:0,z:0},0,{intro:'none'});A.step(.2);S.root.updateMatrixWorld(true);
 const eye=S.gatlingEye(),ray=new THREE.Raycaster(),blocked=[];
 for(const [x,z] of [[0,6.6],[0,9],[-1.5,5],[1.5,5],[0,3],[-2,7.5],[2,7.5]]){
  const to=S.ship.point([x,1.9,z]),dir=to.clone().sub(eye),dist=dir.length();ray.set(eye,dir.normalize());ray.far=dist-.3;
  const hits=ray.intersectObjects(S.ship.meshes,true).filter(h=>h.object!==undefined&&!h.object.userData.actorSilhouette);
  if(hits.length)blocked.push([x,z,+hits[0].distance.toFixed(1),+dist.toFixed(1)]);
 }
 assert.equal(blocked.length,0,'the gatling sees the whole foredeck: '+JSON.stringify(blocked));
 report.gatlingSight='ok';
}
console.log('PASS DREADNOUGHT battleship:',JSON.stringify(report));
