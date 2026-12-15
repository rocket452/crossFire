// Blood Siphon regression: remote fuel gain, range/LOS gating, visible links and diminishing returns.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const dist=path.join(__dirname,'../dist');
(async()=>{const b=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||undefined});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route('**/*',r=>{const u=new URL(r.request().url()),f=u.pathname==='/'?null:path.join(dist,u.pathname);
 if(!f)return r.fulfill({body:'<!doctype html><div id=v></div><canvas id=c></canvas>',contentType:'text/html'});
 if(!fs.existsSync(f))return r.fulfill({status:404,body:''});r.fulfill({body:fs.readFileSync(f),contentType:f.endsWith('.js')?'text/javascript':'application/octet-stream'});});
await p.goto('http://x.test/');
const out=await p.evaluate(async()=>{
 const T=await import('/vendor/three.module.js'),{VampireFlyer,VAMPIRE}=await import('/vampire-flyer.js');
 const scene=new T.Scene(),mk=(z)=>({alive:true,kind:'robot',shapes:[{center:new T.Vector3(0,1,z),half:new T.Vector3(1,1,1)}]});
 const near=mk(12),far=mk(35),outOfRange=mk(90),units=[near,far,outOfRange];
 const v=new VampireFlyer(scene,{getUnits:()=>units,onHit:()=>{}});
 v.active=true;v.fuel=0;v.player={chest:()=>new T.Vector3(0,1,0),lineOfSight:()=>true};
 v.tags.set(near,{time:8,leak:20,exposed:false});v.tags.set(far,{time:8,leak:20,exposed:false});v.tags.set(outOfRange,{time:8,leak:20,exposed:false});
 v.updateEffects(1);const twoTargetFuel=v.fuel,links=v.siphonTethers.size;
 v.fuel=0;v.player.lineOfSight=(a,b)=>b.z<20;v.updateEffects(1);const losFuel=v.fuel,losLinks=v.siphonTethers.size;
 v.fuel=0;v.active=false;v.updateEffects(1);const inactiveFuel=v.fuel;
 return {twoTargetFuel,links,losFuel,losLinks,inactiveFuel,configured:VAMPIRE.siphon};
});
console.log(out);
assert.ok(out.twoTargetFuel>3.8&&out.twoTargetFuel<4.2,'two targets yield base plus diminishing siphon: '+out.twoTargetFuel);
assert.equal(out.links,2,'one visible tether per eligible target');
assert.ok(out.losFuel>2.4&&out.losFuel<2.6,'LOS excludes blocked target');
assert.equal(out.losLinks,1);
assert.equal(out.inactiveFuel,0,'siphon pauses while hero is inactive');
assert.deepEqual(errs,[]);console.log('PASS vampire blood siphon');await b.close();})().catch(e=>{console.error(e);process.exit(1);});
