// Tag fear + predator-vision lock-on: real EvacRaider AI (group marching on the hero), real VampireFlyer tag shot.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const dist=path.join(__dirname,'../dist');
(async()=>{const b=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||undefined});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route('**/*',r=>{const u=new URL(r.request().url());const f=u.pathname==='/'?null:path.join(dist,u.pathname);
 if(!f)return r.fulfill({body:'<!doctype html><div id=v></div><canvas id=c></canvas>',contentType:'text/html'});
 if(!fs.existsSync(f))return r.fulfill({status:404,body:''});r.fulfill({body:fs.readFileSync(f),contentType:f.endsWith('.js')?'text/javascript':'application/octet-stream'});});
await p.goto('http://x.test/');
const out=await p.evaluate(async()=>{
 const T=await import('/vendor/three.module.js'),{VampireFlyer,VampirePlayer,VAMPIRE}=await import('/vampire-flyer.js'),{EvacRaider}=await import('/evac-raider.js'),{UnitDamage}=await import('/combat-collision.js');
 class Elite extends EvacRaider{get resistsFear(){return true;}}
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),damage=new UnitDamage(()=>{});
 const boxes=[];let heroPos=new T.Vector3();
 const mk=(Cls,id,x,z)=>{const r=new Cls(scene,damage,{id,getTargets:()=>[],visible:()=>true,trace:()=>null,objective:()=>heroPos.clone(),spawnPosition:{x,y:.1,z},bounds:{minX:-116,maxX:116,minZ:-116,maxZ:116}});r.root.position.set(x,.1,z);r.spawn();r.age=10;r.sync();return r;};
 const group=[-14,-7,0,7,14].map((x,i)=>mk(EvacRaider,'g'+i,x,70));const elite=mk(Elite,'elite',30,70);const edge=mk(EvacRaider,'edge',-60,106);const all=[...group,elite,edge];
 const v=new VampireFlyer(scene,{getUnits:()=>all.map(r=>r.combatUnit),onHit:()=>{}});
 v.player=new VampirePlayer(v,{camera,canvas:document.getElementById('c'),viewport:document.getElementById('v'),controls:{},inputMode:{desktop:false},spawn:{x:0,y:0,z:0},bounds:{minX:-116,maxX:116,minZ:-116,maxZ:116},terrain:()=>0,getPlatforms:()=>[],blocked:()=>null,paused:()=>false,getBoxes:()=>boxes});
 v.setEnabled(true);v.player.enter({yaw:0,pitch:0});heroPos=v.root.position;
 let time=0;const run=s=>{for(let i=0;i<s*60;i++){time+=1/60;v.update(1/60);for(const r of all)r.update(1/60,time);}};
 const aimAt=(r,offX=0)=>{const c=r.combatUnit.shapes[0].center,o=camera.position.lengthSq()?camera.position.clone():v.player.chest(),dx=c.x-o.x+offX,dz=c.z-o.z;v.player.yaw=Math.atan2(dx,dz);v.player.pitch=Math.atan2(c.y-o.y,Math.hypot(dx,dz));};
 const nearestAlly=r=>Math.min(...group.filter(g=>g!==r).map(g=>g.root.position.distanceTo(r.root.position)));
 const res={};run(1);v.form='ground';v.fuel=0;// zero fuel
 const t=group[2],before=nearestAlly(t),d0=t.root.position.distanceTo(heroPos);
 aimAt(t);v.player.press('KeyT');run(.1);
 res.tagged=[v.tags.has(t.combatUnit),!!t.fear,v.lastEvent,v.fuel];
 run(3);res.isolated=[+before.toFixed(1),+nearestAlly(t).toFixed(1),+(t.root.position.distanceTo(heroPos)-d0).toFixed(1),+group.filter(g=>g!==t).reduce((a,g)=>a+g.root.position.distanceTo(heroPos),0)/4-d0+0];
 // one at a time + cooldown: tag a second raider while the first flees
 const u=group[0];aimAt(u);v.tagCooldown=0;v.player.press('KeyT');run(.1);res.second=[!!u.fear,v.lastEvent];
 // fear ends and everything returns to normal behaviour
 run(VAMPIRE.tag.fear.duration+.2);res.ended=[t.fear,v.fearCooldown>=0];
 const a0=t.root.position.distanceTo(heroPos);run(2);res.returns=a0-t.root.position.distanceTo(heroPos);
 // elite resists
 aimAt(elite);v.fearCooldown=0;v.player.press('KeyT');run(.2);res.elite=[v.tags.has(elite.combatUnit),elite.fear,v.lastEvent];
 const e0=elite.root.position.distanceTo(heroPos);run(1.5);res.eliteMoved=e0-elite.root.position.distanceTo(heroPos);
 // predator vision lock-on, cover and the line-of-sight flag (group[0] stands alone on the left)
 const w=group[0];v.fearCooldown=0;v.tagCooldown=0;boxes.push({minX:-40,maxX:40,minZ:20,maxZ:30,top:50});
 const tag=(off=0)=>{v.tags.clear();v.tagCooldown=0;v.fearCooldown=0;for(const r of all)r.fear=null;aimAt(w,off);v.player.press('KeyT');run(.05);return [v.tags.has(w.combatUnit),v.lastEvent];};
 v.visionToggle=false;res.offAimNoVision=tag(-9);
 v.visionToggle=true;res.offAimVision=tag(-9);
 res.behindCover=tag();
 VAMPIRE.tag.requireLineOfSight=true;res.coverNeedsLos=tag();VAMPIRE.tag.requireLineOfSight=false;
 res.debugLine=(()=>{const r=tag();run(.1);return [w.fear?1:0,v.fx.fleeLine.visible];})();
 v.fearCooldown=0;v.tagCooldown=0;for(const r of all)r.fear=null;edge.root.position.set(-60,.1,108);edge.sync();aimAt(edge);v.player.press('KeyT');run(.1);const ez=edge.root.position.z;run(6);res.edge=[!!edge.fear,+ez.toFixed(1),+edge.root.position.z.toFixed(1)];
 return res;});
console.log(out);
assert.deepEqual(out.tagged.slice(0,2),[true,true],'tag marks and scares');assert.ok(out.tagged[3]===0,'zero fuel: still works');
assert.ok(out.isolated[1]>out.isolated[0]+5&&out.isolated[2]>5,'tagged enemy leaves the group and flees from the hero');
assert.ok(out.second[0]===false,'only one fleeing enemy at a time');assert.equal(out.ended[0],null,'fear ends');assert.ok(out.returns>0.5,'then marches on the hero again');
assert.deepEqual([out.elite[0],out.elite[1]],[true,null],'elite is tagged but resists fear');assert.ok(out.eliteMoved>0.5,'elite keeps its normal behaviour');
assert.equal(out.offAimVision[0],true,'predator vision locks on');assert.equal(out.offAimNoVision[0],false,'no lock-on without vision');
assert.equal(out.behindCover[0],true,'enemy behind cover is taggable under vision');assert.equal(out.coverNeedsLos[0],false,'line-of-sight flag blocks it');
assert.ok(out.edge[0]&&out.edge[2]<=111.01&&out.edge[1]>100,'fleeing raider stays inside the arena bounds');assert.deepEqual(out.debugLine,[1,true],'debug flee line');assert.deepEqual(errs,[]);
const src=f=>fs.readFileSync(path.join(dist,f),'utf8');
for(const f of['evac-raider.js','combat-drone.js'])assert.match(src(f),/fearDirection\(this\)/,f+' steers away while afraid');
for(const f of['mireguard.js','assault-sentinel.js','titan.js','dreadnought.js','pyroclast.js','bastion.js','dreadnought-bruiser.js','walker-sniper.js','siege-walker.js'])assert.match(src(f),/get resistsFear\(\)\{return true;\}/,f+' resists tag fear');
console.log('PASS vampire tag fear + predator-vision targeting');await b.close();})().catch(e=>{console.error(e);process.exit(1);});
