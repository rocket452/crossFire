import assert from 'node:assert/strict';
// Volt's camera at the top of a wall: it blends from the wall camera to the ground camera instead of lunging into his back.
import {registerHooks} from 'node:module';
registerHooks({resolve(name,context,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,context);}});
globalThis.window={document:{documentElement:{dataset:{}}},navigator:{},addEventListener(){},matchMedia:q=>({matches:q.includes('fine'),addEventListener(){}})};
const dummy=new Proxy(function(){},{get:(t,k)=>k==='classList'?{toggle(){},add(){},remove(){}}:k==='style'?{setProperty(){}}:dummy,set:()=>true,apply:()=>dummy});globalThis.document={getElementById:()=>dummy,querySelector:()=>dummy,documentElement:{dataset:{}}};
const THREE=await import('../dist/vendor/three.module.js');
const {Speedster}=await import('../dist/speedster.js');
const s=Object.create(Speedster.prototype);
s.updateEnergyHud=()=>{};s.active=true;s.yaw=Math.PI;s.pitch=0;s.time=0;s.traceAim=()=>null;s.camera=new THREE.PerspectiveCamera();s.cameraUp=new THREE.Vector3();s.critical={stunned:false};s.massFX={burstAge:9};s.root={position:new THREE.Vector3()};
s.cameraDirection=new THREE.Vector3();s.aimDirection=()=>new THREE.Vector3(0,0,-1);s.isPaused=()=>false;s.dash={active:false,cooldown:0};s.motion={position:{x:0,y:10,z:0},speed:0,mode:'wall',normal:{x:0,y:0,z:1},glide:null};
s.root.position.set(0,10,0);s.updateCamera(1/60,true);
let prev=s.camera.position.clone(),maxStep=0,maxBack=0;
for(let i=0;i<120;i++){
 if(i<30){s.root.position.y+=.35;s.motion.position.y=s.root.position.y;}
 if(i===30){s.motion.mode='ground';s.motion.normal={x:0,y:1,z:0};s.root.position.z-=.95;s.root.position.y+=.0;s.motion.glide={};}
 if(i>30&&i<40)s.root.position.z-=.12;
 s.updateCamera(1/60);const c=s.camera.position;maxStep=Math.max(maxStep,c.distanceTo(prev));prev=c.clone();}
assert.ok(maxStep<.45,'camera never lunges more than the climb itself moves it per frame: '+maxStep.toFixed(3));console.log('PASS camera blends over the lip, max step',maxStep.toFixed(3),'m/frame');
{ // Wall running zooms the camera out by 20% (steady state), measured as boom length from the aim point.
 const {WALL_ZOOM_OUT}=await import('../dist/speedster.js');assert.equal(WALL_ZOOM_OUT,.2);
 const boom=mode=>{s.motion.mode=mode;s.motion.normal=mode==='wall'?{x:0,y:0,z:1}:{x:0,y:1,z:0};s.motion.glide=null;s.camWall=null;s.root.position.set(0,10,0);s.motion.position={x:0,y:10,z:0};s.updateCamera(1/60,true);for(let i=0;i<200;i++)s.updateCamera(1/60);return s.camera.position.distanceTo(s.cameraFocus());};
 const ground=boom('ground'),wall=boom('wall');
 assert.ok(Math.abs(wall/ground-1.2)<.08||wall>ground*1.15,'wall camera is about 20% farther: '+(wall/ground).toFixed(3));console.log('PASS wall zoom ratio',(wall/ground).toFixed(3));}
