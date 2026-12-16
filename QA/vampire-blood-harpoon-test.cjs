// Focused checks for Vampire blood, Crimson Harpoon, latch and escape rules.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const dist=path.join(__dirname,'../dist');
(async()=>{const b=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||undefined}),p=await b.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/*',r=>{const u=new URL(r.request().url()),f=u.pathname==='/'?null:path.join(dist,u.pathname);if(!f)return r.fulfill({body:'<!doctype html><div id=v></div><canvas id=c></canvas>',contentType:'text/html'});r.fulfill({body:fs.readFileSync(f),contentType:'text/javascript'});});await p.goto('http://x.test/');
 const out=await p.evaluate(async()=>{const T=await import('/vendor/three.module.js'),{VampireFlyer,VampirePlayer,VAMPIRE}=await import('/vampire-flyer.js'),scene=new T.Scene(),camera=new T.PerspectiveCamera(),hits=[];
 const unit={entity:{health:500,maxHealth:500},alive:true,kind:'robot',shapes:[{center:new T.Vector3(0,6.2,25),half:{x:1,y:1,z:1},part:'body'}]},units=[unit],v=new VampireFlyer(scene,{getUnits:()=>units,onHit:(hit,pt,power,kind)=>hits.push({power,kind})});
 v.player=new VampirePlayer(v,{camera,canvas:document.getElementById('c'),viewport:document.getElementById('v'),controls:{},inputMode:{desktop:false},spawn:{x:0,y:0,z:0},bounds:{minX:-116,maxX:116,minZ:-116,maxZ:116},terrain:()=>0,getPlatforms:()=>[],blocked:()=>null,paused:()=>false,getBoxes:()=>[]});v.setEnabled(true);v.player.enter({yaw:0,pitch:0});const r={},run=s=>{for(let i=0;i<s*60;i++)v.update(1/60);};
 const pc=v.player;
 // Actual same-frame release + secondary input. Bite outruns the shot here.
 const resetRun=()=>{
  pc.keys.clear();v.reset();v.form='air';v.speed=22;v.root.position.set(0,6,0);
  pc.yaw=pc.pitch=0;v.heading.set(0,0,1);unit.shapes[0].center.set(0,7.2,48);hits.length=0;
 };
 for(const delay of [0,.5]){
  resetRun();pc.press('Fire');run(.55);pc.keys.delete('Fire');run(delay);
  pc.press('Shield');run(.53);
  r['combo'+delay]=[v.latched===unit,v.marks.size,hits.filter(h=>h.kind==='vampire-harpoon').length,
   hits.filter(h=>h.kind==='vampire-execution').map(h=>h.power),v.tornLance.visible];
 }
 resetRun();pc.press('Fire');run(.55);pc.keys.delete('Fire');run(.5);
 unit.shapes[0].center.x=18;pc.press('Shield');run(.85);
 r.missedBite=[!!v.latched,v.marks.has(unit),hits.some(h=>h.kind==='vampire-execution')];
 resetRun();pc.pitch=-Math.PI/2;v.root.position.set(0,45,0);
 const target=unit.shapes[0];target.center.set(0,3,0);
 v.markPrey({unit,shape:target,part:target.part,point:target.center.clone()},new T.Vector3(0,-1,0));
 pc.press('KeyQ');run(.1);pc.press('KeyQ');r.diveStart=[v.fuel,v.fx.wake.visible];run(1.1);
 r.grab=[v.latched===unit,v.marks.size,hits.filter(h=>h.kind==='vampire-dive').map(h=>h.power),
  hits.filter(h=>h.kind==='vampire-execution').length,v.fx.wake.visible];
 for(const height of [2,45]){
  resetRun();pc.pitch=-Math.PI/2;v.root.position.y=height;target.center.set(3,1,0);
  pc.press('KeyQ');for(let i=0;i<100&&!v.landing;i++)v.update(1/60);
  const power=hits.find(h=>h.kind==='vampire-dive')?.power;
  pc.press('KeyC');pc.press('ShiftLeft');run(.1);
  r['land'+height]=[v.form,v.fuel,!!v.mist,v.stagger>0,power,v.diveCooldown>0];
  run(.4);pc.press('KeyC');r.recovered=v.form;
 }
 resetRun();
 // A secondary robot takes one smaller wave and is pushed away from the grab.
 resetRun();pc.pitch=-Math.PI/2;v.root.position.y=45;target.center.set(0,3,0);
 const light={root:new T.Group(),sync(){},isPathClear:()=>true,stun(t){this.stunned=t;}};
 light.root.position.set(3,3,0);
 units.push({entity:light,alive:true,kind:'robot',shapes:[{center:light.root.position,half:{x:1,y:1,z:1}}]});
 pc.press('KeyQ');run(1.15);units.pop();
 r.wave=[v.latched===unit,light.root.position.x>3,light.stunned>0,hits.filter(h=>h.kind==='vampire-dive').map(h=>h.power)];
 resetRun();pc.pitch=-Math.PI/2;v.root.position.y=22;target.center.set(0,3,0);
 unit.missile={};pc.press('KeyQ');run(.8);
 r.missile=[hits.filter(h=>h.kind==='vampire-dive').length,!!v.latched];delete unit.missile;
 resetRun();
 // Fly a shot into a moving target, then execute with actual ground input.
 const body=unit.shapes[0],markHits=()=>hits.filter(x=>x.kind==='vampire-execution');
 v.form='air';v.root.position.set(0,3,0);v.heading.set(0,0,1);v.speed=20;
 body.center.set(0,4.2,25);
 pc.press('Fire');run(.55);pc.keys.delete('Fire');run(.3);
 const mark=v.marks.get(unit),initial=mark.mesh.position.clone();
 body.center.x+=2;run(.05);
 r.embedded=[mark.mesh.parent===scene,mark.mesh.position.x-initial.x];
 body.center.set(0,1.2,15);
 const pounce=()=>{
  pc.keys.clear();v.form='ground';v.root.position.set(0,0,0);v.pounceCooldown=0;
  pc.press('Fire');pc.keys.delete('Fire');run(.58);
 };
 pounce();
 r.opener=[!!v.latched,markHits().length,markHits()[0]?.power,v.marks.size,!!mark.mesh.parent,v.tornLance.visible];
 run(.55);r.tornDown=!v.tornLance.visible;
 v.fuel=24;pc.press('KeyR');r.poorReversal=[!!v.latched,v.fuel];
 pc.keys.delete('KeyR');v.fuel=50;pc.press('KeyR');run(.08);
 r.reversal=[v.form,!v.latched,v.fuel,!!v.mist,v.invuln,hits.filter(x=>x.kind==='vampire-reversal').map(x=>x.power)];
 run(.25);r.exit=[v.heading.y>0,v.heading.z<0,v.speed>24];
 pounce();r.once=markHits().length;
 pc.unlatch();
 const markAgain=()=>v.markPrey({unit,shape:body,part:'body',point:body.center.clone()},new T.Vector3(0,0,1));
 markAgain();pounce();r.coexist=[true,markHits().length];
 pc.unlatch();markAgain();run(7.1);r.expired=[v.marks.size,true];
 pounce();r.expiredHits=markHits().length;
 pc.unlatch();v.tags.clear();
 // On tall enemies target the marked armor, even when the feet are closer.
 const armor={part:'torso',center:new T.Vector3(0,8,15),half:{x:2,y:2,z:2}};
 unit.shapes.push(armor);
 v.markPrey({unit,shape:armor,point:new T.Vector3(0,8,13),part:'torso'},new T.Vector3(0,0,1));
 pounce();r.highContact=[v.latchAnchor?.part,v.root.position.y>6,markHits().length];
 pc.unlatch();unit.shapes.pop();v.root.position.y=0;
 // Speed carries through a bank and an upward escape, even from a committed dive.
 r.banks=[];
 for(const key of ['KeyW','KeyS','KeyA','KeyD','Space']){
  v.form='air';v.root.position.set(0,20,0);v.heading.set(0,-.8,.6);v.diving=true;
  v.mistCooldown=0;v.fuel=70;v.speed=40;pc.keys.clear();pc.press(key);pc.press('ShiftLeft');
  run(10/60);
  r.banks.push([v.speed,...v.heading.toArray().map(x=>Math.round(x)||0),v.diving]);
 }
 pc.enter({yaw:0,pitch:0});hits.length=0;body.center.set(0,6.2,25);
 // The last shot can empty the meter without stranding the player.
 v.fuel=0;v.player.press('KeyC');v.player.press('AltLeft');run(1);
 r.emptyFlight=[v.form,v.fuel,v.speed>VAMPIRE.flight.cruiseSpeed,v.root.position.y>1];
 v.player.keys.clear();
 // Airborne primary fire requires a held charge and release, then travels along a fixed forward vector.
 v.form='air';v.root.position.set(0,5,0);v.heading.set(0,0,1);v.speed=14;v.fuel=70;v.player.keys.add('Fire');run(.5);r.chargeNoShot=[v.harpoons.length,v.fuel,v.harpoonCharge>=VAMPIRE.harpoon.minCharge];v.player.keys.delete('Fire');run(.02);r.released=[v.harpoons.length,v.fuel,!!v.harpoons[0],v.harpoons[0]?.direction.toArray()];run(.5);r.hit=[hits.some(x=>x.kind==='vampire-harpoon'),v.tags.has(unit),v.fuel,Math.max(...hits.filter(x=>x.kind==='vampire-harpoon').map(x=>x.power),0)];
 // Isolate the launch frame so every shot uses the same charge and range.
 const player=v.player,H=VAMPIRE.harpoon,center=unit.shapes[0].center;
 function shoot(speed,down=0,x=0,hold=1){
  v.tags.clear();v.form='air';v.root.position.set(0,40,0);
  v.heading.set(0,-down,Math.sqrt(1-down*down));v.speed=speed;v.lift=0;
  v.fuel=70;v.harpoonCooldown=0;
  center.copy(player.chest()).addScaledVector(v.heading,25);center.x=x;
  player.press('Fire');player.harpoonStep(hold);player.keys.delete('Fire');player.harpoonStep(0);
 }
 function resolve(){
  const before=hits.length;
  for(let i=0;i<100;i++)v.updateEffects(1/60);
  return hits.length>before?hits.at(-1).power:0;
 }
 shoot(25,0,0,.2);r.early=[v.harpoons.length,v.fuel];
 shoot(25,0,0,H.maxHold+.01);r.timeout=[v.harpoons.length,v.fuel];
 shoot(25);center.x=20;v.heading.set(1,0,0);r.noHome=[resolve(),v.harpoons.length,v.fuel];
 v.heading.set(0,0,1);v.harpoonCooldown=0;
 // A miss pays the full cost. A hit refunds only the small configured amount.
 units.length=0;v.harpoons.length=0;v.form='air';v.fuel=60;v.heading.set(0,0,1);v.speed=14;v.player.keys.add('Fire');run(.5);v.player.keys.delete('Fire');run(1.8);r.miss=[v.harpoons.length,v.fuel];
 v.form='air';v.fuel=VAMPIRE.harpoon.cost-1;v.harpoonCooldown=0;v.player.keys.add('Fire');run(.5);v.player.keys.delete('Fire');run(.02);r.poor=[v.harpoons.length,v.fuel];
 v.form='ground';v.fuel=80;v.harpoonCooldown=0;v.player.keys.add('Fire');run(.5);v.player.keys.delete('Fire');run(.02);r.grounded=v.harpoons.length;
 // Separate execution quality by comparing forward straight and fast downward shots.
 units.push(unit);
 r.skill=[[0],[25],[40],[40,.8],[40,.8,1]].map(args=>{shoot(...args);return resolve();});
 unit.shapes[0].half.y=7;shoot(40,0,1.5);r.nearMiss=resolve();unit.shapes[0].half.y=1;
 const clear=player.blocked;player.blocked=()=>({t:.4});shoot(40);r.wall=resolve();player.blocked=clear;
 // Shielded targets that reject damage never pay blood, healing or marks.
 const damage=v.onHit;v.onHit=()=>0;
 shoot(40);resolve();r.blockedShot=[v.fuel,v.tags.has(unit)];
 v.fuel=10;player.latch(unit);run(.55);r.blockedFeed=[v.fuel,v.stats.bite,v.stats.claw];
 player.unlatch();v.onHit=damage;
 shoot(40);resolve();v.fuel=30;
 let received=0;v.onLiberationHit=d=>{received+=d;};
 player.latch(unit);const start=v.root.position.x;
 center.x+=2;v.applyKnockback({x:4});run(.05);
 r.follow=[!!v.latched,v.root.position.x-start];
 v.applyKnockback({x:22});r.displaced=[!v.latched,!v.latchAnchor,v.velocity.x];
 // Ordinary damage and standard stagger leave feeding latched; explicit knockback breaks it and cleans state.
 v.player.latch(unit);v.receiveEyeHit({},8);v.stagger=.25;run(.05);r.hurt=received;r.stable=[!!v.latched,v.biting,v.stagger>0];v.receiveRagdollHit({},8);r.knockback=[!v.latched,!v.biting,v.form,v.invuln];
 v.player.latch(unit);v.lunge={t:1};v.gdash={t:1};v.invuln=true;v.swinging=.4;v.player.unlatch(true);r.forced=[!v.latched,!v.biting,v.form,!v.lunge,!v.gdash,!v.invuln,v.swinging];
 v.player.latch(unit);v.player.press('ShiftLeft');v.player.keys.add('Fire');run(.05);
 const attacks=hits.length;for(const key of ['Shield','Fire','KeyR','KeyQ'])v.player.press(key);
 run(1/60);r.mistLock=[hits.length-attacks,!!v.lunge,!!v.diving];r.escapeAttack=[v.harpoons.length,v.harpoonCharge||0];v.player.keys.delete('Fire');r.escape=[!v.latched,!!v.mist,v.form,v.invuln];run(.06);r.escapeBrief=[!!v.mist,v.invuln];run(.1);r.escapeEnd=[!v.mist,v.form];v.player.keys.clear();units.length=0;v.fuel=80;v.harpoonCooldown=0;const harpoonsBefore=v.stats.harpoon||0;v.player.keys.add('Fire');run(.5);v.player.keys.delete('Fire');run(.02);r.postEscapeAttack=[(v.stats.harpoon||0)-harpoonsBefore,v.form];
 v.player.keys.clear();units.push(unit);v.fuel=10;v.player.latch(unit);run(.26);r.biteGain=v.fuel-10;run(.24);r.feeding=[v.fuel-10,v.biting,!!v.latched];v.onLiberationHit=()=>v.onDeath();v.receiveEyeHit({},500);r.death=[!v.latched,!v.biting,v.dead,v.form];v.setEnabled(false);r.cleanup=[!v.latched,!v.biting,v.form];
 return r;});console.log(out);
 for(const delay of [0,.5])assert.deepEqual(out['combo'+delay],[true,0,1,[60],true]);
 assert.deepEqual(out.missedBite,[false,true,false]);
 assert.deepEqual(out.wave,[true,true,true,[80,200]]);assert.deepEqual(out.missile,[1,false]);
 assert.deepEqual(out.diveStart,[90,true]);assert.deepEqual(out.grab,[true,0,[200],1,false]);
 assert.deepEqual(out.land45,['ground',90,false,true,200,true]);
 assert.ok(out.land2[4]>=60&&out.land2[4]<out.land45[4]);assert.equal(out.recovered,'air');
 assert.deepEqual(out.embedded,[true,2]);
 assert.deepEqual(out.opener,[true,1,60,0,false,true]);assert.ok(out.tornDown);
 assert.deepEqual(out.poorReversal,[true,24]);
 assert.deepEqual(out.reversal,['air',true,25,true,false,[56]]);
 assert.deepEqual(out.exit,[true,true,true]);assert.equal(out.once,1);
 assert.deepEqual(out.coexist,[true,2]);assert.deepEqual(out.expired,[0,true]);assert.equal(out.expiredHits,2);
 assert.deepEqual(out.highContact,['torso',true,3]);
 assert.deepEqual(out.banks,[[40,0,0,1,false],[40,0,0,-1,false],[40,1,0,0,false],[40,-1,0,0,false],[40,0,1,0,false]]);
 assert.deepEqual(out.emptyFlight,['air',0,true,true]);
 assert.equal(out.biteGain,6.5,'one confirmed bite');assert.equal(out.feeding[0]-2*out.biteGain,3,'attached claw pays less than a bite');
 assert.deepEqual(out.chargeNoShot.slice(0,2),[0,70]);assert.ok(out.chargeNoShot[2]);assert.ok(out.released[0]&&out.released[1]<70&&out.released[3][2]>.99,'release spends blood and fires forward');assert.ok(out.hit[0]&&out.hit[1]&&out.hit[2]>out.released[1]&&out.hit[2]-out.released[1]<=8,'hit applies mark and small refund');
 assert.deepEqual(out.noHome,[0,0,38],'shot never turns toward a moving target');assert.deepEqual(out.miss,[0,28],'miss consumes cost without refund');assert.deepEqual(out.poor,[0,31],'insufficient blood blocks launch');assert.equal(out.grounded,0,'grounded cannot launch Harpoon');assert.deepEqual(out.early,[0,70]);assert.deepEqual(out.timeout,[0,70]);
 const [still,slow,fast,dive,edge]=out.skill;
 assert.ok(still>0&&still<slow&&slow<fast&&dive>fast+70&&edge>0&&edge<dive,'speed, descent and precise aim all matter');
 assert.deepEqual(out.blockedShot,[38,false]);assert.deepEqual(out.blockedFeed,[10,0,0]);
 assert.equal(out.nearMiss,0);assert.equal(out.wall,0);assert.ok(out.hurt>0);
 assert.deepEqual(out.follow,[true,2]);assert.deepEqual(out.displaced,[true,true,22]);
 assert.deepEqual(out.mistLock,[0,false,false]);
 assert.deepEqual(out.stable,[true,true,true],'ordinary damage and stagger do not break latch');assert.deepEqual(out.knockback,[true,true,'falling',false]);assert.deepEqual(out.forced,[true,true,'falling',true,true,true,0]);assert.deepEqual(out.escapeAttack,[0,0],'attacks are cancelled during transformation');assert.deepEqual(out.escape,[true,true,'air',true]);assert.deepEqual(out.escapeBrief,[true,false],'escape remains mobile after brief invulnerability');assert.deepEqual(out.escapeEnd,[true,'air']);assert.deepEqual(out.postEscapeAttack,[1,'air'],'attacks work again after escape');assert.ok(out.feeding[0]===16&&out.feeding[1]&&out.feeding[2],'feeding replenishes a meaningful amount of blood');assert.deepEqual(out.death,[true,true,true,'falling'],'death clears a latch and stops the hero');assert.deepEqual(out.cleanup,[true,true,'ground'],'reset cleans a latched state');assert.deepEqual(errs,[]);console.log('PASS vampire blood, harpoon, latch and escape');await b.close();})();
