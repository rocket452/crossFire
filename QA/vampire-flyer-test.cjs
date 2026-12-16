// Vampire Flyer stages 1-5: runs the real module in Chromium with a stub arena (flat ground, one dummy robot).
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const dist=path.join(__dirname,'../dist');
(async()=>{const b=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||undefined});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route('**/*',r=>{const u=new URL(r.request().url());const f=u.pathname==='/'?null:path.join(dist,u.pathname);
 if(!f)return r.fulfill({body:'<!doctype html><div id=v></div><canvas id=c></canvas>',contentType:'text/html'});
 r.fulfill({body:fs.readFileSync(f),contentType:'text/javascript'});});
await p.goto('http://x.test/');
const out=await p.evaluate(async()=>{
 const T=await import('/vendor/three.module.js'),{VampireFlyer,VampirePlayer,VAMPIRE,predatorColor}=await import('/vampire-flyer.js');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera();const hits=[],kinds=[];
 const stuns=[];const hull=new T.Mesh(new T.BoxGeometry(3,3,3),new T.MeshStandardMaterial());hull.position.set(0,1,40);hull.updateMatrixWorld(true);const robot={entity:{stun:s=>stuns.push(s),root:hull},alive:true,kind:'robot',shapes:[{center:new T.Vector3(0,1,40),half:{x:1.5,y:1.5,z:1.5},part:'body'}]};const units=[robot];let killOnHit=false;
 const v=new VampireFlyer(scene,{getUnits:()=>units,onHit:(h,pt,power,kind)=>{hits.push(power);kinds.push(kind);if(killOnHit&&h.unit)h.unit.alive=false;}});
 v.player=new VampirePlayer(v,{allowRefill:true,camera,canvas:document.getElementById('c'),viewport:document.getElementById('v'),controls:{},inputMode:{desktop:false},spawn:{x:0,y:0,z:0},bounds:{minX:-116,maxX:116,minZ:-116,maxZ:116},terrain:()=>0,getPlatforms:()=>[],blocked:()=>null,paused:()=>false,getBoxes:()=>[{minX:50,maxX:60,minZ:-10,maxZ:20,top:20}]});
 v.setEnabled(true);v.player.enter({yaw:0,pitch:0});const r={};const run=(s)=>{for(let i=0;i<s*60;i++)v.update(1/60);};
 r.startForm=v.form;v.player.press('KeyC');r.afterTakeoff=[v.form,v.fuel];r.takeoffDamageMult=v.damageTakenMultiplier();
 // Turn radius: aim 180 deg behind; after .5 s heading must not have flipped yet.
 run(1);const h0=v.heading.clone();v.player.yaw=Math.PI;run(.5);r.turned=h0.angleTo(v.heading);r.speed=v.speed;
 {run(2);const hd=v.heading.clone(),p0=v.root.position.clone();v.player.keys.add('KeyD');run(.6);const side=new (v.heading.constructor)().crossVectors(new (v.heading.constructor)(0,1,0),hd).normalize();r.strafe=-v.root.position.clone().sub(p0).dot(side);r.strafeRoll=v.roll;v.player.keys.delete('KeyD');run(1);const y0=v.root.position.y;v.player.keys.add('Space');run(.5);r.climb=v.root.position.y-y0;v.player.keys.delete('Space');v.player.keys.add('KeyW');run(2);r.throttle=v.speed;v.player.keys.delete('KeyW');}
 const f0=v.fuel;run(2);r.cruiseDrain=f0-v.fuel;
 v.player.keys.add('AltLeft');const f1=v.fuel;run(1);r.boostDrain=f1-v.fuel;v.player.keys.delete('AltLeft');r.airDamageMult=v.damageTakenMultiplier();
 // Dive onto the robot from above.
 v.root.position.set(0,25,30);v.heading.set(0,0,1);v.player.yaw=0;v.player.pitch=-1.2;v.form='air';v.diving=false;v.diveCooldown=0;
 v.player.press('KeyQ');run(1.5);r.diveHits=hits.length;r.afterDive=v.form;r.grabbed=v.latched===robot;v.player.unlatch();
 // Missed dive: stagger on the ground.
 v.form='air';v.diving=false;v.diveCooldown=0;v.root.position.set(-80,20,-80);v.player.pitch=-1.3;const fm=v.fuel;v.player.press('KeyQ');run(1.5);r.miss=[v.form,v.stagger>0||v.lastEvent,fm-v.fuel];
 // Land onto a roof.
 v.form='air';v.root.position.set(55,30,0);v.heading.set(0,0,1);v.speed=15;v.player.press('KeyE');run(2);r.roof=[v.form,+v.root.position.y.toFixed(2)];
 // Perch: stand still on the roof -> predator vision + trickle regen.
 v.fuel=50;run(1);r.perch=[v.perched,v.predatorVision,v.fuel>50];v.player.keys.add('KeyW');run(.2);r.unperch=v.perched;v.player.keys.delete('KeyW');
 r.colors=[predatorColor(1).getHexString(),predatorColor(.5).getHexString(),predatorColor(.1,0).r>.9];

 // ---- attacks: claw combo, drain bite, mist step
 robot.shapes[0].center.set(0,1,40);v.form='ground';v.fuel=40;v.root.position.set(0,0,38);v.player.yaw=0;v.player.pitch=0;v.heading.set(0,0,1);v.mist=null;v.invuln=false;v.stagger=0;
 kinds.length=0;hits.length=0;v.comboIdx=0;v.comboTimer=0;v.chainTimer=0;v.chainCount=0;v.pendingHit=-1;v.swingLock=0;run(.3);
 v.fuel=10;const z0=v.root.position.z;v.player.press('Fire');run(.05);r.slashFx=v.shards.filter(x=>x.slash).length;run(.9);v.player.keys.delete('Fire');run(.15);r.stepped=Math.abs(v.root.position.z-z0)+Math.abs(v.root.position.x)>1;r.finFuel=v.fuel-10;r.blood=v.shards.length>10||v.stats.finisher===1;
 r.claw=[kinds.filter(k=>k==='vampire-claw').length,hits.slice(0,3).map(Math.round)];r.clawStuns=stuns.length;
 run(1);v.fuel=20;kinds.length=0;v.root.position.set(0,0,20);v.player.press('Shield');run(.05);r.groundLunge=[v.form,!!v.gdash,v.invuln];run(1.2);r.bite=[kinds.filter(k=>k==='vampire-bite').length,v.fuel>20,v.biting&&!!v.latched];
 // human-form lunge dash was invincible, latched, and a hit does not interrupt the drain
 v.receiveEyeHit({},5);r.biteInterrupt=!v.biting;v.player.keys.delete('Shield');v.player.press('KeyE');run(.5);v.biting=false;v.latched=null;v.form='ground';v.stagger=0;v.root.position.set(0,0,38);v.lunge=null;run(1);
 // a harpoon-marked robot drops blood pickups when it dies (works at zero blood)
 v.form='air';v.fuel=0;v.root.position.set(0,1.6,0);v.heading.set(0,0,1);v.speed=15;v.player.yaw=0;v.player.pitch=0;v.player.camera.position.set(0,2.2,0);
 v.tags.set(robot,{time:5,harpoonMark:true});run(.05);robot.alive=false;run(.05);r.leak=v.pickups.length>0;robot.alive=true;run(.05);
 v.root.position.set(0,1,0);v.form='air';v.speed=15;v.fuel=0;
 for(const pk of v.pickups)pk.mesh.position.set(0,1.5,0);
 run(.2);r.pickupFuel=v.fuel;
 // mist step: ends in flight, dodge refund
 v.form='ground';v.root.position.set(-60,0,-60);v.fuel=50;v.mistCooldown=0;v.stagger=0;v.player.keys.clear();const mistStart=v.root.position.clone();v.player.press('ShiftLeft');run(.05);
 r.mistActive=[v.invuln,!!v.mist,v.form];v.receiveEyeHit({},10);r.perfect=[v.stats.perfect,v.mistCooldown<2.5];
 run(.6);r.mistEnd=[v.form,v.invuln,!v.mist,v.mistCooldown>0];r.mistDistance=v.root.position.distanceTo(mistStart);
 // R in flight no longer charges a blood bomb: holding it drops nothing and spends no blood
 v.form='air';v.fuel=100;v.root.position.set(0,30,-14);v.heading.set(0,0,1);v.speed=22;v.mistCooldown=0;kinds.length=0;
 v.player.keys.add('KeyR');run(1.1);v.player.keys.delete('KeyR');run(.5);
 r.noBomb=[v.bombs===undefined,v.bombCharge===undefined,v.fuel>=99,!kinds.includes('vampire-bomb')];
 // first strike from a perch
 v.form='ground';v.root.position.set(55,20,0);v.fuel=50;v.perched=false;v.wasPerched=false;run(1);r.firstStrike=v.firstStrikeReady;

 // bite lunge: flying into a robot transforms him and drains it; hitting the ground only transforms
 v.tags.clear();robot.shapes[0].center.set(0,1,40);v.form='air';v.fuel=60;v.root.position.set(0,6,16);v.heading.set(0,-.2,1).normalize();v.speed=22;v.player.yaw=0;v.player.pitch=-.23;v.lungeCooldown=0;v.mistCooldown=0;kinds.length=0;v.stagger=0;v.biting=false;v.diving=false;
 const fl0=v.fuel;v.player.press('Shield');run(.1);r.lungeStart=[!!v.lunge,v.fuel<fl0];
 run(1);r.latch=[v.form,!!v.latched,v.biting,kinds.filter(k=>k==='vampire-bite').length>=2];
 // physics-style latch: the vampire sits one body-radius off the real mesh surface (no clipping into it) and faces it
 {const c=v.player.chest(),b=new T.Box3().setFromObject(hull),q=b.clampPoint(c,new T.Vector3());r.latchGap=+c.distanceTo(q).toFixed(2);r.latchInside=b.containsPoint(c);}
 // a latch lasts 3 s at most, then ends in an automatic Crimson Reversal
 v.fuel=60;kinds.length=0;run(1.5);r.latchHeld=!!v.latched;run(1.2);r.autoReversal=[!v.latched,kinds.includes('vampire-reversal')];
 // boss: keep draining until voluntary takeoff
 v.player.keys.delete('Shield');v.latched=null;v.biting=false;v.form='air';v.lunge=null;robot.entity.isBoss=true;robot.shapes[0].center.set(0,1,40);v.root.position.set(0,6,16);v.heading.set(0,-.2,1).normalize();v.speed=22;v.lungeCooldown=0;v.fuel=60;v.player.pitch=-.23;stuns.length=0;kinds.length=0;
 v.player.press('Shield');run(1);const bl=[!!v.latched,stuns.length];v.player.keys.delete('Shield');run(1.3);r.bossLatch=[bl,!v.latched,v.form,!!v.backflip,kinds.filter(k=>k==='vampire-bite').length>=6];v.player.press("KeyC");run(.8);r.bossAfter=[v.form,v.backflip,v.speed>10];robot.entity.isBoss=false;v.form='air';v.lungeCooldown=0;v.root.position.set(0,6,16);v.heading.set(0,-.2,1).normalize();v.speed=22;v.player.press('Shield');run(1);
 v.player.keys.delete('Shield');run(.3);r.heldAfterRelease=!!v.latched;v.player.press('KeyE');run(.3);r.unlatch=[!v.latched,v.form];run(1);
 v.form='air';v.fuel=60;v.root.position.set(-80,8,-80);v.heading.set(0,-.2,1).normalize();v.speed=22;v.player.pitch=-.4;v.lungeCooldown=0;v.player.press('Shield');run(2);r.lungeGround=[v.form,!v.latched,!v.lunge];

 // lunge into a building lands him on its roof; a bite hit does not interrupt draining
 v.form='air';v.fuel=60;v.root.position.set(40,15,0);v.heading.set(1,-.1,0).normalize();v.speed=22;v.player.yaw=Math.PI/2;v.player.pitch=-.05;v.lungeCooldown=0;v.latched=null;v.biting=false;v.stagger=0;v.player.press('Shield');run(.7);
 r.lungeRoof=[v.form,+v.root.position.y.toFixed(1),v.root.position.x>=50];
 v.form='air';v.fuel=60;v.root.position.set(0,6,16);v.heading.set(0,-.2,1).normalize();v.speed=22;v.player.yaw=0;v.player.pitch=-.23;v.lungeCooldown=0;v.player.press('Shield');run(1);
 v.receiveEyeHit({},5);r.drainSurvivesHit=[v.biting,v.stagger===0,!!v.latched];v.player.keys.delete('Shield');run(1.5);
 // Zero fuel: cannot take off.
 v.form='ground';v.stagger=0;v.fuel=0;v.player.press('KeyC');r.zeroTakeoff=[v.form,v.fuel];
 {v.form='ground';v.fuel=100;v.stagger=0;v.root.position.set(-60,0,-60);v.player.keys.clear();v.player.press('KeyW');run(.5);const z0=v.root.position.clone();run(.5);const walk=v.root.position.distanceTo(z0);v.player.press('AltLeft');run(.1);const z1=v.root.position.clone();run(.5);const sprint=v.root.position.distanceTo(z1);v.player.keys.clear();run(.3);
  v.player.press('Space');r.jump=[v.form,v.velocity.y>5];run(.15);r.jumpUp=v.root.position.y>.3;v.player.press('KeyC');r.jumpTakeoff=v.form;r.sprintRatio=sprint/walk;v.form='ground';v.fuel=100;}
 r.bursts=v.stats.bursts;r.stuns=stuns.length;r.debugText=document.querySelector('.vampire-debug').textContent;r.debug=r.debugText.includes('fuel');
 // Chain-assassin pounce: approach a target from outside claw range, land adjacent, and resolve claw one.
 v.form='ground';v.fuel=100;v.stagger=0;v.swingLock=0;v.pounce=null;v.pounceCooldown=0;v.comboIdx=0;v.comboTimer=0;v.chainTimer=0;v.player.keys.clear();v.root.position.set(0,0,0);v.player.yaw=0;v.player.pitch=0;v.player.camera.position.set(0,2,0);robot.alive=true;robot.shapes[0].center.set(0,1,15);units.length=1;hits.length=0;kinds.length=0;stuns.length=0;
 v.player.press('Fire');run(.9);r.pounceLanding=[!v.pounce,v.root.position.z,Math.abs(v.root.position.z-15),kinds.includes('vampire-claw'),v.comboIdx,!!v.latched];
 const second={entity:{health:100,maxHealth:100,stun:s=>stuns.push(s)},alive:true,kind:'robot',shapes:[{center:new T.Vector3(0,1,29),half:{x:1.5,y:1.5,z:1.5},part:'body'}]};units.push(second);killOnHit=true;robot.alive=true;v.root.position.set(0,0,11);v.pounceCooldown=VAMPIRE.pounce.cooldown;v.comboTimer=VAMPIRE.pounce.chainWindow;v.chainTimer=VAMPIRE.pounce.chainWindow;v.comboIdx=1;v.player.press('Fire');run(.9);const firstKill=[v.pounceCooldown,v.chainCount,v.comboIdx,v.comboTimer];v.player.press('Fire');run(.8);r.snowball=[firstKill[0],firstKill[1],firstKill[2],firstKill[3],second.alive,kinds.filter(k=>k==='vampire-claw').length];killOnHit=false;
 robot.alive=true;run(.02);v.tags.set(robot,{time:5,harpoonMark:true});v.comboTimer=1;v.chainTimer=1;v.pounceCooldown=VAMPIRE.pounce.cooldown;const bloodBefore=v.pickups.length;robot.alive=false;run(.02);r.taggedKillLeaks=v.pickups.length-bloodBefore;
 r.damageMultipliers=[(()=>{v.form='ground';v.takeoffVulnerability=0;return v.damageTakenMultiplier();})(),(()=>{v.form='air';return v.damageTakenMultiplier();})()];
 return r;});
console.log(out);
assert.equal(out.startForm,'ground');assert.equal(out.afterTakeoff[0],'air');assert.equal(out.afterTakeoff[1],100);assert.ok(out.takeoffDamageMult>1,'takeoff vulnerability applies');assert.ok(out.airDamageMult<1,'bat damage reduction applies');
assert.ok(out.strafe>3,'D strafes right: '+out.strafe);assert.ok(out.strafeRoll>.3,'bank into strafe');assert.ok(out.climb>2,'Space climbs: '+out.climb);assert.ok(out.throttle>24,'W throttles: '+out.throttle);assert.ok(out.turned<1.2,'limited turn rate');assert.ok(out.speed>=14,'no hover');
assert.equal(out.cruiseDrain,0,'cruise is free');assert.equal(out.boostDrain,0,'boost is free');
assert.ok(out.diveHits>=1,'dive bomb damages robot');assert.ok(out.grabbed);assert.equal(out.miss[0],'ground');assert.equal(out.miss[2],10);
assert.deepEqual(out.roof,['ground',20]);assert.deepEqual(out.zeroTakeoff,['air',0],'takeoff works at zero blood');assert.ok(out.sprintRatio>1.5,'Alt runs faster: '+out.sprintRatio);assert.deepEqual(out.jump,['falling',true],'space jumps');assert.ok(out.jumpUp);assert.equal(out.jumpTakeoff,'air','C takes off mid-jump');assert.ok(out.debug);assert.ok(out.debugText.includes('pounce')&&out.debugText.includes('chain'),'debug reports pounce and chain');assert.ok(out.pounceLanding[0]&&out.pounceLanding[5]&&out.pounceLanding[3]&&out.pounceLanding[2]<4.5,'pounce lands adjacent and claw one hits: '+out.pounceLanding);assert.ok(out.snowball[0]<1.2&&out.snowball[1]>0&&out.snowball[3]>0&&!out.snowball[4]&&out.snowball[5]>=2,'kill refunds pounce and chains to the second target: '+out.snowball);assert.ok(out.damageMultipliers[0]>1&&out.damageMultipliers[1]<1,'ground/bat damage multipliers apply');assert.ok(out.taggedKillLeaks>=2,'tagged kills leak extra blood pickups: '+out.taggedKillLeaks);assert.ok(out.stuns>3,'draining stuns the victim');assert.ok(out.bursts>=2,'transformation bursts');
assert.equal(out.claw[0],3,'holding LMB chains exactly the three-hit combo before release');assert.ok(out.clawStuns>=3,'each claw hit stuns its target: '+out.clawStuns);assert.equal(out.slashFx,5,'each swing draws a slash arc');assert.ok(out.finFuel>=22,'finisher grants blood: '+out.finFuel);assert.ok(out.blood,'finisher sprays blood');assert.ok(out.claw[1][2]>out.claw[1][0]*1.5,'finisher is heavier');
assert.deepEqual(out.groundLunge,['ground',true,true],'human-form bite starts an invincible ground dash');assert.deepEqual(out.bossLatch,[[true,0],false,'ground',false,true],'boss latch persists without stun until takeoff');assert.deepEqual(out.bossAfter.slice(0,2),['air',null]);assert.ok(out.bite[0]>=3&&out.bite[1]&&out.bite[2],'lunge latches and drains/refuels');
assert.ok(out.leak,'marked robots drop blood pickups when they die');assert.ok(out.pickupFuel>0,'pickup restores fuel');
assert.deepEqual(out.mistActive,[true,true,'ground'],'Shift starts a brief mist dash without changing form');assert.equal(out.perfect[0],1);assert.ok(out.perfect[1]);assert.deepEqual(out.mistEnd,['ground',false,true,true]);assert.ok(out.mistDistance>11&&out.mistDistance<13,'mist step travels a 12m dash: '+out.mistDistance);
assert.deepEqual(out.noBomb,[true,true,true,true],'the Blood Bomb is gone from the kit');assert.ok(out.firstStrike,'perch arms first strike');
assert.equal(out.heldAfterRelease,true,'drain keeps channelling after RMB release');assert.deepEqual(out.lungeStart,[true,true]);assert.deepEqual(out.latch,['ground',true,true,true],'lunge latches and drains');assert.ok(out.unlatch[0]&&['falling','ground'].includes(out.unlatch[1]));assert.deepEqual(out.lungeGround,['ground',true,true],'ground hit only transforms');
assert.deepEqual(out.lungeRoof,['ground',20,true],'lunge lands on the rooftop');assert.deepEqual(out.drainSurvivesHit,[true,true,true],'draining cannot be interrupted');
assert.deepEqual(out.perch,[true,true,true]);assert.equal(out.unperch,false);assert.equal(out.colors[0],'3dff6e');assert.equal(out.colors[1],'ffd21a');assert.ok(out.colors[2]);
assert.equal(out.latchInside,false,'never inside the mesh');assert.ok(Math.abs(out.latchGap-.62)<.12,'one body radius off the surface: '+out.latchGap);assert.equal(out.latchHeld,true,'still latched at 2.5 s');assert.deepEqual(out.autoReversal,[true,true],'auto-reversal at 3 s');assert.deepEqual(errs,[]);console.log('PASS vampire flyer stages 1-5');await b.close();})();
