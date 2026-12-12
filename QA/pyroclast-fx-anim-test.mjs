import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {buildPyroclast} from '../dist/pyroclast-model.js';
import {PyroclastRig} from '../dist/pyroclast-rig.js';
import {PyroclastJets} from '../dist/pyroclast-jets.js';
import {PyroclastFX, FlameTornado} from '../dist/pyroclast-fx.js';
import {MeteorShowerFX} from '../dist/pyroclast-meteor-fx.js';
import {Pyroclast} from '../dist/pyroclast.js';
import {PYROCLAST} from '../dist/pyroclast-config.js';
import {DUEL} from '../dist/pyroclast-duel.js';

function assertFiniteEuler(obj, label){
 for(const v of [obj.rotation.x,obj.rotation.y,obj.rotation.z]){
  assert(Number.isFinite(v),`${label} rotation must be finite`);
 }
}

function makeDamage(){
 return {
  units:[],
  add(id,team,entity,health){const u={id,team,entity,health,maxHealth:health,alive:true,shapes:[]};this.units.push(u);return u;},
 };
}

function heroTarget(pos=new THREE.Vector3(0,1,30)){
 return {id:'hero',team:'hero',alive:true,entity:{active:true,receiveEyeHit(){}},shapes:[{part:'torso',center:pos.clone(),half:new THREE.Vector3(.5,.8,.4)}]};
}

test('PyroclastRig produces distinct finite poses for dash, dashPending, burnedOut, reignite, and tasset flare across framerates', () => {
 for(const dt of [1/30,1/60,1/120]){
  const model=buildPyroclast(PYROCLAST.height);
  const rig=new PyroclastRig(model);
  const baseCtx={
   t:1.2,mode:'flying',state:{name:'pause',t:0,duration:1},attack:null,stunned:false,
   burnedOut:false,dashing:false,dashPending:0,dashLocalDir:null,reignite:0,
   localVel:new THREE.Vector3(0,0,12),localAccel:new THREE.Vector3(0,0,0),thrust:.7,
   look:{pitch:.1,yaw:.25},throw:{last:null,next:'R',untilNext:Infinity,remaining:0},
  };
  const steps=Math.max(1,Math.round(.4/dt));
  for(let i=0;i<steps;i++)rig.update(dt,{...baseCtx,t:i*dt});
  assert(model.parts.tassetL.rotation.x<-.05,`tassetL flares with flight flow at dt=${dt}`);
  assert(model.parts.tassetR.rotation.x<-.05,`tassetR flares with flight flow at dt=${dt}`);
  assert(Math.abs(model.parts.torso.rotation.y)>1e-3,'hover torso counter-rotates with look yaw');

  rig.reset();
  for(let i=0;i<steps;i++)rig.update(dt,{...baseCtx,t:i*dt,dashPending:.33-Math.min(.3,i*dt)});
  const pendingTorso=model.parts.torso.rotation.x;
  assert(pendingTorso<-.08,`dashPending coils back (${pendingTorso.toFixed(3)})`);

  for(let i=0;i<steps;i++)rig.update(dt,{...baseCtx,t:i*dt,dashing:true,dashLocalDir:new THREE.Vector3(0,0,-1)});
  assert(model.parts.ankleL.rotation.x>.45,'dashing points ankles into thrust');
  assertFiniteEuler(model.parts.torso,`dashing dt=${dt}`);

  rig.reset();
  for(let i=0;i<steps;i++)rig.update(dt,{...baseCtx,t:i*dt,burnedOut:true,stunned:true});
  assert(model.parts.torso.rotation.x>.3,'burnedOut torso slumps');
  assert(model.parts.head.rotation.x>.4,'burnedOut head droops');

  rig.reset();
  for(let i=0;i<steps;i++)rig.update(dt,{...baseCtx,t:i*dt,reignite:.5});
  assert(model.parts.torso.rotation.x<-.15,'reignite arches torso upward');
  assert(Math.abs(model.parts.shoulderL.rotation.z)>.6,'reignite flares shoulders open');
 }
});

test('PyroclastRig meteor fist pumps alternate hands, gather above the head, then slam without discontinuities', () => {
 const model=buildPyroclast(PYROCLAST.height);
 const rig=new PyroclastRig(model);
 let prevL=null,maxStep=0;
 let peakGather=0,slamDrop=0,prevX=null;
const M=PYROCLAST.meteors,total=M.spawnSeconds+M.gatherSeconds+M.slamSeconds+.3;
for(let i=0;i<Math.round(total*60);i++){
  const t=i/60;
  rig.update(1/60,{
   t,mode:'flying',state:{name:'attack',t,duration:total},attack:'meteors',meteors:M,stunned:false,
   burnedOut:false,dashing:false,dashPending:0,dashLocalDir:null,reignite:0,
   localVel:new THREE.Vector3(),localAccel:new THREE.Vector3(),thrust:.6,
   look:{pitch:.2,yaw:0},throw:{last:null,next:'R',untilNext:Infinity,remaining:0},
  });
  const curL=model.parts.shoulderL.rotation.x;
  if(prevL!==null)maxStep=Math.max(maxStep,Math.abs(curL-prevL));
  prevL=curL;
  if(t>M.spawnSeconds+M.gatherSeconds-.1&&t<M.spawnSeconds+M.gatherSeconds)peakGather=Math.min(peakGather,curL);
  if(t>M.spawnSeconds+M.gatherSeconds+M.slamSeconds+.15)slamDrop=Math.max(slamDrop,curL);
 }
 assert(maxStep<.35,`smooth pump transition max step=${maxStep.toFixed(3)}`);
 assert(peakGather<-2.3,`both arms are raised overhead while gathering (${peakGather.toFixed(2)})`);
 assert(slamDrop>-1.4,`arms come down after the slam (${slamDrop.toFixed(2)})`);
});

test('PyroclastJets drives overdrive on dash and sputter on burnout', () => {
 const scene=new THREE.Scene();
 const jets=new PyroclastJets(scene,1);
 const sparks=[];
 const frame=(extra={})=>({
  flying:true,stunned:false,burnedOut:false,dashing:false,fury:1,
  velocity:new THREE.Vector3(0,0,10),
  bootL:new THREE.Vector3(-.4,2,0),bootR:new THREE.Vector3(.4,2,0),
  handL:new THREE.Vector3(-1,3,0),handR:new THREE.Vector3(1,3,0),
  pelvis:new THREE.Vector3(0,2.5,0),fwd:new THREE.Vector3(0,0,1),side:new THREE.Vector3(-1,0,0),
  spark:(...a)=>sparks.push(a),
  ...extra,
 });
 for(let i=0;i<20;i++)jets.update(1/30,i/30,frame({dashing:true}));
 assert(jets.thrust>1.25,`dash increases thrust (${jets.thrust.toFixed(2)})`);
 assert(jets.boots[0].material.uniforms.uHeat.value>1.3,'dash raises uHeat overdrive');
 assert(jets.hands[0].mesh.visible,'dash vents fire from hands');

 for(let i=0;i<30;i++)jets.update(1/30,1+i/30,frame({burnedOut:true,stunned:true}));
 assert(jets.thrust<.35,`burnout collapses thrust (${jets.thrust.toFixed(2)})`);
 assert(jets.boots[0].material.uniforms.uHeat.value<.45,'burnout drops uHeat into sputter band');
 assert(!jets.hands[0].mesh.visible&&!jets.hands[1].mesh.visible,'burnout shuts off hand vents');

 jets.clear();
 assert(!jets.group.visible,'clear hides jet group');
});

test('FlameTornado embers, MeteorShowerFX, and fireball tails animate cleanly', () => {
 const scene=new THREE.Scene();
 const fx=new PyroclastFX(scene);
 const tornado=new FlameTornado(fx.group,PYROCLAST.tornadoes);
 tornado.root.visible=true;
 const initial=Float32Array.from(tornado.emberPos.array);
 tornado.update(1/60,1.25,1);
 assert(!tornado.emberPos.array.every((v,i)=>v===initial[i]),'FlameTornado updates swirling ember positions');
 for(const v of tornado.emberPos.array)assert(Number.isFinite(v),'ember coordinate finite');

 const mfx=new MeteorShowerFX(fx);
 mfx.openRift(new THREE.Vector3(0,40,0),16);
 const b=mfx.beam(new THREE.Vector3(5,0,5),4);
 mfx.setBeam(b,.65);
 mfx.impact(new THREE.Vector3(5,0,5),5,0);
 for(let i=0;i<20;i++)mfx.update(1/30);
 assert(mfx.riftState.open>0,'sky rift opens over time');
 assert(mfx.smoke.some(s=>s.mesh.visible),'impact emits smoke');
 assert(mfx.debris.some(d=>d.mesh.visible),'impact launches molten debris');
 tornado.dispose();
});

test('Pyroclast duel integration drives fireball tails, dash wake, burnout embers, and reignite surge', () => {
 const scene=new THREE.Scene();
 const damage=makeDamage();
 const hero=heroTarget();
 damage.units.push(hero);
 const pyro=new Pyroclast(scene,damage,{getTargets:()=>[hero]},{...PYROCLAST,duel:DUEL});
 pyro.spawn(new THREE.Vector3(0,6,0));

 // Fireball throw uses spinning orb + trailing tail aligned opposite velocity.
 pyro.beginAttack('fireballs');
 pyro.state={name:'attack',t:0,duration:2};
 pyro.launchFireball();
 assert.equal(pyro.fireballs.length,1);
 const fb=pyro.fireballs[0];
 assert(fb.art.orb&&fb.art.tail,'fireball art includes spinning orb and fiery tail');
 pyro.update(1/30);
 assert(fb.art.tail.material.uniforms.time.value>0,'fireball tail shader time advances');

 // Flare Dash tell -> burst -> burnout -> reignition.
 pyro.duel.pending=.2;
 pyro.animate(1/60);
 assert(pyro.model.uniforms.heat.value>1.1,'dash tell flares body heat');

 pyro.beginDash(new THREE.Vector3(1,0,0));
 for(let i=0;i<10;i++)pyro.update(1/60);
 assert(pyro.duel.patches.length>=1,'dash spawns burning ground patches');
 assert(pyro.jets.thrust>1.1,'dash engages flight jet overdrive');

 pyro.duel.startBurnout();
 pyro.beginBurnout();
 pyro.animate(1/60);
 assert(pyro.model.uniforms.heat.value<.5,'burnout dims body heat to smoldering');

 // End burnout -> triggers reignite surge clock.
 pyro.duel.burnout=.005;
 pyro.stepDuel(1/60,hero.shapes[0].center);
 assert(pyro.reigniteClock>.4,'recovering from burnout triggers reignite surge clock');
 pyro.animate(1/60);
 assert(pyro.model.uniforms.heat.value>1.3,'reignite surges body flame heat');
});
