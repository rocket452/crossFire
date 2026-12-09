// Vampire Flyer stages 1-5: runs the real module in Chromium with a stub arena (flat ground, one dummy robot).
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const dist=path.join(__dirname,'../dist');
(async()=>{const b=await chromium.launch();const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route('**/*',r=>{const u=new URL(r.request().url());const f=u.pathname==='/'?null:path.join(dist,u.pathname);
 if(!f)return r.fulfill({body:'<!doctype html><div id=v></div><canvas id=c></canvas>',contentType:'text/html'});
 r.fulfill({body:fs.readFileSync(f),contentType:'text/javascript'});});
await p.goto('http://x.test/');
const out=await p.evaluate(async()=>{
 const T=await import('/vendor/three.module.js'),{VampireFlyer,VampirePlayer,VAMPIRE,predatorColor}=await import('/vampire-flyer.js');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera();const hits=[];
 const robot={alive:true,kind:'robot',shapes:[{center:new T.Vector3(0,1,40),half:{x:1.5,y:1.5,z:1.5},part:'body'}]};
 const v=new VampireFlyer(scene,{getUnits:()=>[robot],onHit:(h,pt,power)=>hits.push(power)});
 v.player=new VampirePlayer(v,{camera,canvas:document.getElementById('c'),viewport:document.getElementById('v'),controls:{},inputMode:{desktop:false},spawn:{x:0,y:0,z:0},bounds:{minX:-116,maxX:116,minZ:-116,maxZ:116},terrain:()=>0,getPlatforms:()=>[],blocked:()=>null,paused:()=>false,getBoxes:()=>[{minX:50,maxX:60,minZ:-10,maxZ:20,top:20}]});
 v.setEnabled(true);v.player.enter({yaw:0,pitch:0});const r={};const run=(s)=>{for(let i=0;i<s*60;i++)v.update(1/60);};
 r.startForm=v.form;v.player.press('Space');r.afterTakeoff=[v.form,v.fuel];
 // Turn radius: aim 180 deg behind; after .5 s heading must not have flipped yet.
 run(1);const h0=v.heading.clone();v.player.yaw=Math.PI;run(.5);r.turned=h0.angleTo(v.heading);r.speed=v.speed;
 const f0=v.fuel;run(2);r.cruiseDrain=f0-v.fuel;
 v.player.keys.add('KeyW');const f1=v.fuel;run(1);r.boostDrain=f1-v.fuel;v.player.keys.delete('KeyW');
 // Dive onto the robot from above.
 v.root.position.set(0,25,30);v.heading.set(0,0,1);v.player.yaw=0;v.player.pitch=-1.2;v.form='air';v.diving=false;v.diveCooldown=0;
 v.player.press('Fire');run(1.5);r.diveHits=hits.length;r.afterDive=v.form;
 // Missed dive: stagger on the ground.
 v.form='air';v.diving=false;v.diveCooldown=0;v.root.position.set(-80,20,-80);v.player.pitch=-1.3;const fm=v.fuel;v.player.press('Fire');run(1.5);r.miss=[v.form,v.stagger>0||v.lastEvent,fm-v.fuel];
 // Land onto a roof.
 v.form='air';v.root.position.set(55,30,0);v.heading.set(0,0,1);v.speed=15;v.player.press('KeyE');run(2);r.roof=[v.form,+v.root.position.y.toFixed(2)];
 // Perch: stand still on the roof -> predator vision + trickle regen.
 v.fuel=50;run(1);r.perch=[v.perched,v.predatorVision,v.fuel>50];v.player.keys.add('KeyW');run(.2);r.unperch=v.perched;v.player.keys.delete('KeyW');
 r.colors=[predatorColor(1).getHexString(),predatorColor(.5).getHexString(),predatorColor(.1,0).r>.9];
 // Zero fuel: cannot take off.
 v.fuel=0;v.player.press('Space');r.zeroTakeoff=v.form;
 r.debug=document.querySelector('.vampire-debug').textContent.includes('fuel');
 return r;});
console.log(out);
assert.equal(out.startForm,'ground');assert.equal(out.afterTakeoff[0],'air');assert.equal(out.afterTakeoff[1],100-15);
assert.ok(out.turned<1.2,'limited turn rate');assert.ok(out.speed>=14,'no hover');
assert.ok(out.boostDrain>out.cruiseDrain/2*1.5,'boost drains faster');
assert.ok(out.diveHits>=1,'dive bomb damages robot');assert.equal(out.miss[0],'ground');
assert.deepEqual(out.roof,['ground',20]);assert.equal(out.zeroTakeoff,'ground');assert.ok(out.debug);
assert.deepEqual(out.perch,[true,true,true]);assert.equal(out.unperch,false);assert.equal(out.colors[0],'3dff6e');assert.equal(out.colors[1],'ffd21a');assert.ok(out.colors[2]);
assert.deepEqual(errs,[]);console.log('PASS vampire flyer stages 1-5');await b.close();})();
