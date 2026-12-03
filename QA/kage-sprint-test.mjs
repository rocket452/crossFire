// Kage's forward run = the UAL1 sprint (CC0) retargeted at load onto the private Kage rig. Needs the private runtime
// asset dist/city-assets/licensed-characters/kage-model.glb (or kage-cyber.glb); skips without it.
// Run: node QA/kage-sprint-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
globalThis.self??=globalThis;const quiet=console.error;console.error=(...a)=>{if(!/texture|Couldn/.test(String(a[0])))quiet(...a);};
const THREE=await import('../dist/vendor/three.module.js');const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {useKageSprint,buildKageSprint}=await import('../dist/kage-sprint.js');
const file=['kage-model.glb','kage-cyber.glb'].map(f=>new URL('../dist/city-assets/licensed-characters/'+f,import.meta.url)).find(u=>fs.existsSync(u));
if(!file){console.log('SKIP Kage sprint: private Kage model not present');process.exit(0);}
const load=async()=>{const b=fs.readFileSync(file);return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');};
// Not a Kage rig -> left alone.
assert.equal(buildKageSprint(new THREE.Group()),null,'other rigs are untouched');
const oldG=await load(),newG=await load(),oldRun=oldG.animations.find(c=>c.name==='Run');
assert(useKageSprint(newG),'sprint applied');assert(useKageSprint(newG),'second call is a no-op that still reports applied');
const run=newG.animations.filter(c=>c.name==='Run');assert.equal(run.length,1,'one Run clip');assert(Math.abs(run[0].duration-oldRun.duration)<1e-6,'keeps the old cadence length');
assert(newG.animations.find(c=>c.name==='RunBack'),'other clips kept');
// Sample both clips: feet in the rig's world frame.
function sample(g,clip,n=32){const scene=g.scene,mixer=new THREE.AnimationMixer(scene);mixer.clipAction(clip).play();const out=[];
 const get=n=>scene.getObjectByName(n).getWorldPosition(new THREE.Vector3());
 for(let i=0;i<n;i++){mixer.setTime(clip.duration*i/n);scene.updateMatrixWorld(true);out.push({l:get('B_L_Foot'),r:get('B_R_Foot'),lh:get('B_L_Hand'),rh:get('B_R_Hand'),pelvis:get('B_Pelvis'),head:get('B_Head')});}
 mixer.stopAllAction();return out;}
const A=sample(oldG,oldRun),B=sample(newG,run[0]);
// Forward axis from the old run: the way its head leans over the pelvis.
const fwd=A.reduce((v,f)=>v.add(new THREE.Vector3(f.head.x-f.pelvis.x,0,f.head.z-f.pelvis.z)),new THREE.Vector3()).normalize();const along=(p,f)=>(p.x-f.pelvis.x)*fwd.x+(p.z-f.pelvis.z)*fwd.z;
const reachF=Math.max(...B.map(f=>Math.max(along(f.l,f),along(f.r,f)))),reachB=Math.min(...B.map(f=>Math.min(along(f.l,f),along(f.r,f))));
assert(reachF>.25&&reachB<-.25,'feet stride fore and aft: '+reachF.toFixed(2)+' / '+reachB.toFixed(2));
const lead=B.map(f=>along(f.l,f)-along(f.r,f));assert(Math.max(...lead)>.4&&Math.min(...lead)<-.4,'legs alternate');
// Arms counter-swing the legs.
let counter=0;for(const f of B)counter+=Math.sign(along(f.l,f)-along(f.r,f))!==Math.sign(along(f.lh,f)-along(f.rh,f))?1:0;
assert(counter>B.length*.7,'arms swing against the legs ('+counter+'/'+B.length+')');
// Upright, head over the pelvis, feet near the ground, no foot sinking far below the rest sole.
const restFoot=Math.min(...A.map(f=>Math.min(f.l.y,f.r.y)));
for(const f of B){assert(f.head.y>f.pelvis.y+.3,'upright');assert(Math.min(f.l.y,f.r.y)>restFoot-.12,'feet do not sink: '+Math.min(f.l.y,f.r.y).toFixed(2)+' vs '+restFoot.toFixed(2));}
const lowest=Math.min(...B.map(f=>Math.min(f.l.y,f.r.y)));assert(lowest<restFoot+.15,'a foot reaches the ground');
// Lean into the sprint: the head is ahead of the pelvis on average.
const lean=B.reduce((s,f)=>s+along(f.head,f),0)/B.length;assert(lean>0,'leans forward ('+lean.toFixed(2)+')');
console.log('PASS Kage sprint: '+JSON.stringify({reachF:+reachF.toFixed(2),reachB:+reachB.toFixed(2),counter,lean:+lean.toFixed(2),lowest:+lowest.toFixed(2),restFoot:+restFoot.toFixed(2)}));
