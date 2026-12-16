// Vampire bat-flight animation controller: beat cadence, glide/dive holds, and bounded frame deltas.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const dist=path.join(__dirname,'../dist');
(async()=>{const b=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||undefined});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname==='/')return r.fulfill({body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>',contentType:'text/html'});const file=path.join(dist,u.pathname);if(!fs.existsSync(file))return r.abort();r.fulfill({body:fs.readFileSync(file),contentType:'text/javascript'});});
 await p.goto('http://x.test/');const out=await p.evaluate(async()=>{const T=await import('/vendor/three.module.js'),{VampireFlyer,VAMPIRE}=await import('/vampire-flyer.js');
 const h={heading:new T.Vector3(0,0,1),speed:22,batT:0,flapW:1,trailT:0,bat:{position:new T.Vector3()},batAction:{time:0,weight:0,getClip:()=>({duration:1}),setEffectiveWeight(w){this.weight=w;}},batMixer:{update(){}},trail(){this.trails=(this.trails||0)+1;}};
 const tick=(dt)=>VampireFlyer.prototype.flapBat.call(h,dt,true);
 tick(1/60);const cruise=h.batT,cruiseY=h.bat.position.y;
 h.speed=34;tick(1/60);const boostDelta=h.batT-cruise;
 h.gliding=true;h.heading.y=-.6;for(let i=0;i<90;i++)tick(1/60);const glidePhase=((h.batT%1)+1)%1,glideY=h.bat.position.y;
 h.gliding=false;h.diving=true;for(let i=0;i<90;i++)tick(1/60);const divePhase=((h.batT%1)+1)%1;
 h.diving=false;h.mist=true;const before=h.batT;tick(1);const bounded=h.batT-before;
 return {cruise,cruiseY,boostDelta,glidePhase,glideY,divePhase,bounded,trails:h.trails||0,weight:h.batAction.weight};});
 // Public checkouts use the procedural fallback. Verify both full rigs when present.
 if(['model','bat'].every(id=>fs.existsSync(path.join(dist,'city-assets/licensed-characters/vampire-'+id+'.glb')))){
  const rig=await p.evaluate(async()=>{
   const T=await import('/vendor/three.module.js'),{GLTFLoader}=await import('/vendor/GLTFLoader.js');
   const {VampireFlyer,VAMPIRE}=await import('/vampire-flyer.js');
   const load=id=>new GLTFLoader().loadAsync('/city-assets/licensed-characters/vampire-'+id+'.glb');
   const [model,batModel]=await Promise.all(['model','bat'].map(load));
   const hero=new VampireFlyer(new T.Scene(),{model,batModel});
   hero.setEnabled(true);
   const c=hero.character,pose=()=>hero.posePredator(1/60);
   hero.pounce={age:VAMPIRE.pounce.time/2};pose();
   const leap=c.current;
   hero.pounce=null;hero.latched={};hero.stagger=.25;hero.rakeLeft=true;
   pose();const brace=c.hand('L');
   hero.swinging=.12;pose();const rake=c.hand('L').distanceTo(brace),feeding=c.current;
   hero.latched=null;hero.cancelAttack();pose();const detached=c.current;
   hero.form='air';hero.heading.set(0,0,1);hero.harpoonCharge=1;
   for(let i=0;i<60;i++)hero.flapBat(1/60,true);
   const flex=()=>hero.batWingBones.map(({bone,base})=>base.clone().invert().multiply(bone.quaternion).z);
   const tuck=flex();hero.harpoonCharge=0;hero.harpoonRelease=.28;
   hero.flapBat(1/60,true);
   const flare=flex();
   hero.harpoonRelease=0;hero.diving=true;hero.speed=46;hero.flapBat(1/60,true);
   const folded=hero.batWingBones.map(({bone,base})=>base.angleTo(bone.quaternion));
   hero.diving=false;hero.form='ground';hero.landing=.4;pose();
   const planted=c.hand('R').y,feet=['L','R'].map(side=>c.world('B_'+side+'_Foot').y);
   hero.landing=0;hero.stagger=0;hero.latched={};hero.tearTime=.36;pose();
   const grip=c.hand('R');
   hero.tearTime=.18;pose();
   const pull=grip.distanceTo(c.hand('R'));
   return {leap,feeding,detached,rake,tuck,flare,folded,planted,feet,pull};
  });
  assert.equal(rig.leap,'Jump');assert.equal(rig.feeding,'Idle');assert.equal(rig.detached,'Stunned');
  assert.ok(rig.folded.every(a=>a>.3)&&rig.planted>0&&rig.planted<.3&&rig.feet.every(y=>Math.abs(y-.12)<.03)&&rig.pull>.15,JSON.stringify(rig));
  assert.ok(rig.rake>.15,JSON.stringify(rig));
  assert.ok(rig.tuck.length>=2&&rig.tuck[0]*rig.tuck[1]<0&&rig.tuck.every((value,i)=>value*rig.flare[i]<0),JSON.stringify(rig));
  console.log('PASS Vampire private rigs',rig);
 }
 assert.ok(out.cruise>0,'cruise wings cycle');assert.ok(out.boostDelta>0,'boost advances wing cycle');assert.ok(Math.abs(out.glidePhase-.28)<.04,'glide eases to spread pose: '+out.glidePhase);assert.ok(Math.abs(out.divePhase-.08)<.04,'dive eases to tucked pose: '+out.divePhase);assert.ok(out.bounded<=.091,'large frame delta is clamped: '+out.bounded);assert.ok(out.weight>.9,'animation retains full pose weight');const source=fs.readFileSync(path.join(dist,'vampire-flyer.js'),'utf8');assert.match(source,/wingFlex:/,'procedural wing flex is configured');assert.match(source,/pitchAnticipation:/,'flight pitch anticipation is configured');assert.match(source,/rollAnticipation:/,'turn roll anticipation is configured');assert.match(source,/wing\|membrane/,'named wing bones are collected for secondary deformation');assert.deepEqual(errs,[]);console.log('PASS vampire bat flight animation');await b.close();})();
