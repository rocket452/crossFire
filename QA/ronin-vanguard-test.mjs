// Astra Ronin on VANGUARD-07 (CC0 FORGE mecha, ultra-low-poly cyberpunk build). Checks:
// - it is the default look when the model is given;
// - the triangle budget;
// - mirroring (sword hand on the Ronin's sword side, shield arm on its shield side);
// - the Ronin joints taking the Vanguard proportions, and restoring them when another look is picked;
// - planted feet while walking, and the sword staying visible in the Vanguard hand;
// - the original armour hidden, the head's visor and V-crest, and wreck snapshots.
// Run: node QA/ronin-vanguard-test.mjs   (uses the public dist/city-assets/forge-mecha/vanguard-07-starfox.glb)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {AstraRonin}=await import('../dist/astra-ronin.js');const {UnitDamage}=await import('../dist/combat-collision.js');const {VANGUARD_RONIN}=await import('../dist/ronin-vanguard.js');
const bytes=fs.readFileSync(new URL('../dist/city-assets/forge-mecha/vanguard-07-starfox.glb',import.meta.url));
const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
function make(heroZ=70,options={}){
 const hero={root:new THREE.Group(),motion:{velocity:V()}};hero.root.position.set(0,0,heroZ);
 const unit={id:'h',kind:'hero',alive:true,entity:hero,shapes:[{center:V(0,1.4,heroZ),half:{x:.5,y:1,z:.5}}]};
 const r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{vanguardModel:gltf,getTargets:()=>[unit],visible:()=>true,isPathClear:()=>true,onEvent(){},spawnPosition:{x:0,y:0,z:0},...options});
 r.reset();r.spawn();return r;
}
const r=make(),m=r.model,look=m.vanguard,local=n=>m.root.worldToLocal(n.getWorldPosition(V()));
// Default look and budget.
assert.equal(r.diagnostics().appearance.selected,'vanguard','VANGUARD-07 is the default look');
const tris=look.meshes.reduce((n,x)=>n+x.geometry.attributes.position.count/3,0);
assert(tris<1800&&tris>1200,'ultra-low-poly: '+tris+' triangles');
assert(look.meshes.every(x=>x.visible)&&look.original.every(o=>!o.mesh.visible),'Vanguard shown, original armour hidden');
let swordShown=0;m.sword.traverse(o=>{if(o.isMesh&&o.visible&&o!==m.flash)swordShown++;});assert(swordShown>=1&&!look.original.some(o=>{let p=o.mesh;while(p){if(p===m.sword)return true;p=p.parent;}return false;}),'the energy sword stays');
// Mirroring: pieces bound to the sword hand sit on the sword side (+x), the shield arm's on the other side.
{const g=look.meshes[0].geometry,p=g.attributes.position,si=g.attributes.skinIndex,bones=look.meshes[0].skeleton.bones;const sum={};
 for(let i=0;i<p.count;i++){const n=bones[si.getX(i)].name;(sum[n]??=[0,0]);sum[n][0]+=p.getX(i);sum[n][1]++;}
 const mean=n=>sum[n][0]/sum[n][1];
 assert(mean('right-hand')>0&&mean('left-lower-arm')<0,'sword hand on +x, shield arm on -x');
 assert(sum['head'][1]>40,'head with visor and V-crest');}
// Proportions: the Ronin joints take the Vanguard's, and come back with another look.
const thigh=m.parts['right-lower-leg'].position.length(),vanguardThigh=look.proportions.vanguard.get(m.parts['right-lower-leg']).length();
assert(Math.abs(thigh-vanguardThigh)<1e-6&&m.ankleHeight>.6,'Vanguard limb lengths and ankle height');
r.setModelVariant('original');
assert(Math.abs(m.parts['right-lower-leg'].position.length()-look.proportions.original.get(m.parts['right-lower-leg']).length())<1e-6&&m.ankleHeight===.37,'original proportions restored');
assert(look.meshes.every(x=>!x.visible)&&look.original.every(o=>o.mesh.visible===o.visible),'original armour back');
assert.equal(r.setModelVariant('vanguard'),'vanguard');
// Walking: the Vanguard soles stay on the street (rigid pieces follow the Ronin IK at Vanguard proportions).
{const w=make(70);let lowest=Infinity,highestLow=-Infinity;const mesh=w.model.vanguard.meshes[0],p=mesh.geometry.attributes.position,v=V();
 for(let f=0;f<150;f++){w.update(1/60,f/60);if(f%10)continue;w.model.root.updateMatrixWorld(true);mesh.skeleton.update();let low=Infinity;
  for(let i=0;i<p.count;i+=3){mesh.getVertexPosition(i,v);low=Math.min(low,v.y);}lowest=Math.min(lowest,low);highestLow=Math.max(highestLow,low);}
 const moved=w.root.position.length();assert(moved>3,'walked '+moved.toFixed(1)+' m');
 assert(lowest>-.6&&highestLow<.6,'soles stay at street level ('+lowest.toFixed(2)+' to '+highestLow.toFixed(2)+')');
 // The sword hand: the Ronin sword's grip sits at the Vanguard hand joint.
 const hand=w.model.parts['right-hand'].getWorldPosition(V()),grip=w.model.sword.getWorldPosition(V());assert(hand.distanceTo(grip)<1.5*w.model.root.scale.y,'sword in the Vanguard hand');}
// Wreck snapshots break up the Vanguard body.
for(const id of ['torso','head','right-upper-arm','left-upper-leg']){const snap=look.wreck(id);let n=0;snap.traverse(o=>{if(o.isMesh)n+=o.geometry.attributes.position.count/3;});snap.removeFromParent();assert(n>10,'wreck piece '+id+': '+n);}
// The shared joints stay finite through an attack.
{const w=make(10);for(let f=0;f<240;f++)w.update(1/60,f/60);w.model.root.updateMatrixWorld(true);for(const n of Object.values(w.model.parts)){const e=n.matrixWorld.elements;assert(e.every(Number.isFinite));}}
console.log('PASS Astra Ronin on VANGUARD-07:',JSON.stringify({triangles:tris,scale:look.scale.toFixed(3),ankle:+m.ankleHeight.toFixed(2),palette:VANGUARD_RONIN.palette.length}));
