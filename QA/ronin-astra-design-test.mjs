// Astra Ronin ASTRA MK-II redesign (purpose-built low-poly armour on the VANGUARD-07 rig). Checks:
// - it is the default look ('vanguard'); VANGUARD-07, the original armour and back again switch bodies, capes,
//   swords and themes cleanly;
// - a lower triangle budget than VANGUARD-07, every piece rigid on a real Ronin joint, left/right symmetric;
// - the palette: white main armour, crimson second, navy joints/helmet, a little gold, glowing red eyes, nothing else;
// - the head: one gold V-crest (two bars meeting at the brow), a dark faceplate and two eyes;
// - the katana: on the sword node, tip unchanged, dark blade with a glowing gold edge, the old blade and plasma
//   sheath hidden; the swing trail restrained;
// - the clean cape: angular folds, split hem, gold outline; hangs from the mantle and streams like the old one;
// - walking keeps the soles on the street, wreck snapshots come from this body only, joints stay finite in combat.
// Run: node QA/ronin-astra-design-test.mjs   (uses the public dist/city-assets/forge-mecha/vanguard-07-starfox.glb)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {AstraRonin}=await import('../dist/astra-ronin.js');const {UnitDamage}=await import('../dist/combat-collision.js');
const {ASTRA_DESIGN}=await import('../dist/ronin-astra-design.js');
const bytes=fs.readFileSync(new URL('../dist/city-assets/forge-mecha/vanguard-07-starfox.glb',import.meta.url));
const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
function make(heroZ=70){
 const hero={root:new THREE.Group(),motion:{velocity:V()}};hero.root.position.set(0,0,heroZ);
 const unit={id:'h',kind:'hero',alive:true,entity:hero,shapes:[{center:V(0,1.4,heroZ),half:{x:.5,y:1,z:.5}}]};
 const r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{vanguardModel:gltf,getTargets:()=>[unit],visible:()=>true,isPathClear:()=>true,onEvent(){},spawnPosition:{x:0,y:0,z:0}});
 r.reset();r.spawn();return r;
}
const r=make(),m=r.model,look=m.vanguard,d=r.diagnostics().appearance;
// ---- default look, bodies and budget
assert.equal(d.selected,'vanguard');assert.equal(d.model,'ASTRA MK-II','ASTRA MK-II is the default');
const mk2=look.bodies['ASTRA MK-II'],old=look.bodies['VANGUARD-07'],count=x=>x.geometry.attributes.position.count/3;
assert(mk2.visible&&!old.visible&&look.original.every(o=>!o.mesh.visible),'MK-II shown, VANGUARD-07 and the original armour hidden');
assert(count(mk2)<count(old)&&count(mk2)<1600,'fewer triangles than VANGUARD-07 ('+count(mk2)+' vs '+count(old)+')');
// ---- rigid pieces on real joints, symmetric
const g=mk2.geometry,pos=g.attributes.position,col=g.attributes.color,glow=g.attributes.glow,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,bones=mk2.skeleton.bones;
const perJoint={},sumX={};
for(let i=0;i<pos.count;i++){assert.equal(sw.getX(i),1,'rigid');const b=bones[si.getX(i)];assert(m.parts[b.name]===b,'bound to Ronin joint '+b.name);}
for(let i=0;i<pos.count;i+=3){const b=bones[si.getX(i)].name;perJoint[b]=(perJoint[b]||0)+1;sumX[b]=(sumX[b]||0)+pos.getX(i);}
for(const j of ['skirt','upper-arm','lower-arm','hand','upper-leg','lower-leg','foot']){assert.equal(perJoint['left-'+j],perJoint['right-'+j],'symmetric '+j);assert(sumX['left-'+j]<0&&sumX['right-'+j]>0,j+' on its own side');}
for(const j of ['head','torso','hips'])assert(perJoint[j]>20,j+' armour');
// ---- palette by area
{const C=ASTRA_DESIGN.colors,keys=Object.entries(C).map(([k,[hex]])=>[k,new THREE.Color(hex)]),area={},tri=new THREE.Triangle();
 for(let i=0;i<col.count;i+=3){const k=keys.find(([,c])=>Math.abs(c.r-col.getX(i))+Math.abs(c.g-col.getY(i))+Math.abs(c.b-col.getZ(i))<1e-4)?.[0];assert(k,'only palette colours');
  tri.setFromAttributeAndIndices(pos,i,i+1,i+2);area[k]=(area[k]||0)+tri.getArea();}
 assert(area.white>area.crimson&&area.crimson>area.gold&&area.navy>area.gold,'white primary, crimson second, gold accent '+JSON.stringify(Object.fromEntries(Object.entries(area).map(([k,v])=>[k,+v.toFixed(1)]))));
 assert(area.eyes>0&&area.eyes<area.gold,'small glowing eyes');
 let eyeGlow=0;for(let i=0;i<glow.count;i++)if(glow.getX(i)>C.gold[1]+.2)eyeGlow++;assert(eyeGlow>0&&C.eyes[1]>C.gold[1],'eyes glow brighter than the gold trim');}
// ---- head: one V-crest = gold head triangles in two mirrored groups meeting near the brow, above the faceplate.
{const gold=new THREE.Color(ASTRA_DESIGN.colors.gold[0]),pts=[];
 for(let i=0;i<pos.count;i++)if(bones[si.getX(i)].name==='head'&&Math.abs(col.getX(i)-gold.r)<1e-4&&Math.abs(col.getY(i)-gold.g)<1e-4)pts.push(V().fromBufferAttribute(pos,i));
 const top=Math.max(...pts.map(p=>p.y)),low=Math.min(...pts.map(p=>p.y)),span=Math.max(...pts.map(p=>p.x))-Math.min(...pts.map(p=>p.x));
 // Mirror-symmetric (distinct corner x values; the two bars' triangle fans differ, not their shape).
 const xs=[...new Set(pts.map(p=>+p.x.toFixed(3)))].sort((a,b)=>a-b),mirror=xs.map(x=>-x).sort((a,b)=>a-b);
 assert(xs.length>0&&xs.every((x,i)=>Math.abs(x-mirror[i])<2e-3),'a mirror-symmetric V');
 // Its two arms rise from the brow: the lowest gold points sit near the centre, the highest at the outer tips.
 const lowest=pts.filter(p=>p.y<low+.3),highest=pts.filter(p=>p.y>top-.3);assert(lowest.every(p=>Math.abs(p.x)<.4)&&highest.every(p=>Math.abs(p.x)>1),'a V rising from the brow');assert(span>2&&top-low>1.4,'bold crest ('+span.toFixed(2)+' wide, '+(top-low).toFixed(2)+' tall)');}
// ---- katana
{const k=look.katana;assert(k&&k.visible&&k.parent===m.sword,'katana on the sword node');
 for(const c of m.sword.children)if(c.isMesh&&c!==k)assert(!c.visible,'old blade/hilt/sheath hidden: '+c.name);
 k.geometry.computeBoundingBox();const b=k.geometry.boundingBox;assert(b.max.z>=m.tip.position.z-.05&&b.max.z-b.min.z>6,'long blade to the tip ('+b.min.z.toFixed(2)+'..'+b.max.z.toFixed(2)+')');
 const kc=k.geometry.attributes.color,kg=k.geometry.attributes.glow,kp=k.geometry.attributes.position,tri=new THREE.Triangle(),c=new THREE.Color();let dark=0,total=0,edge=0;
 for(let i=0;i<kc.count;i+=3){c.setRGB(kc.getX(i),kc.getY(i),kc.getZ(i));const hsl={};c.getHSL(hsl);tri.setFromAttributeAndIndices(kp,i,i+1,i+2);if(kg.getX(i)>.8)edge++;const mid=V();tri.getMidpoint(mid);if(mid.z<1.2)continue;const a=tri.getArea();total+=a;if(hsl.l<.2)dark+=a;}
 assert(dark>total*.75&&edge>0,'dark blade (beyond the guard, '+(dark/total*100).toFixed(0)+'% by area) with a glowing gold edge');
 assert(Math.abs(m.animation.ribbon.material.opacity-.38)<1e-6,'restrained swing trail');}
// ---- cape
{const cape=look.cape;assert(cape&&cape.visible&&cape.parent===m.parts.torso&&!look.capes['VANGUARD-07'].visible,'clean cape shown on the torso');
 assert.equal(cape.geometry.parameters.widthSegments,ASTRA_DESIGN?8:8,'two columns per fold');
 assert(/abs\(fract\(cu\*4\.\)/.test(cape.material.onBeforeCompile.toString())||cape.material.customProgramCacheKey()==='ronin-astra-cape-clean','clean cape shader');
 const u=cape.material.userData.cape,scarf=m.scarf.userData.scarf;assert(u.uStream===scarf.uStream&&u.uSway===scarf.uSway,'streams with the scarf uniforms');
 m.root.updateMatrixWorld(true);cape.onBeforeRender();assert(u.uDown.value.y<-.9,'hangs toward gravity at rest');}
// ---- switching
{r.setModelVariant('vanguard-07');assert(old.visible&&!mk2.visible&&!look.katana.visible&&look.capes['VANGUARD-07'].visible&&!look.capes['ASTRA MK-II'].visible,'VANGUARD-07 body, cape and old sword');
 let swordShown=0;m.sword.traverse(o=>{if(o.isMesh&&o.visible&&o!==m.flash)swordShown++;});assert(swordShown>=3,'old energy sword back');assert(Math.abs(m.animation.ribbon.material.opacity-.9)<1e-6);
 r.setModelVariant('original');assert(!old.visible&&!mk2.visible&&!look.katana.visible&&!look.cape?.visible&&look.original.every(o=>o.mesh.visible===o.visible),'original armour back');
 assert.equal(r.setModelVariant('vanguard'),'vanguard');assert(mk2.visible&&look.katana.visible,'back to MK-II');}
// ---- walking, wreck, combat
{const w=make(70),mesh=w.model.vanguard.bodies['ASTRA MK-II'],p=mesh.geometry.attributes.position,v=V();let lowest=Infinity,highestLow=-Infinity;
 for(let f=0;f<150;f++){w.update(1/60,f/60);if(f%10)continue;w.model.root.updateMatrixWorld(true);mesh.skeleton.update();let low=Infinity;for(let i=0;i<p.count;i+=3){mesh.getVertexPosition(i,v);low=Math.min(low,v.y);}lowest=Math.min(lowest,low);highestLow=Math.max(highestLow,low);}
 assert(w.root.position.length()>3,'walked');assert(lowest>-.6&&highestLow<.6,'soles on the street ('+lowest.toFixed(2)+' to '+highestLow.toFixed(2)+')');}
for(const id of ['torso','head','right-upper-arm','left-upper-leg']){const snap=look.wreck(id);let n=0;snap.traverse(o=>{if(o.isMesh)n+=o.geometry.attributes.position.count/3;});snap.removeFromParent();
 const own=Object.entries(perJoint).filter(([b])=>id==='head'?b==='head':id==='torso'?['torso','hips','left-skirt','right-skirt'].includes(b):b.startsWith(id.split('-')[0]+'-')&&(id.includes('arm')?/arm|hand/.test(b):/leg|foot/.test(b))).reduce((a,[,c])=>a+c,0);
 assert(n>10&&n<=own,'wreck '+id+' from the MK-II body only ('+n+' of '+own+')');}
{const w=make(10);for(let f=0;f<240;f++)w.update(1/60,f/60);w.model.root.updateMatrixWorld(true);for(const n of Object.values(w.model.parts))assert(n.matrixWorld.elements.every(Number.isFinite));}
console.log('PASS Astra Ronin ASTRA MK-II:',JSON.stringify({triangles:count(mk2),vanguard07:count(old),katana:look.katana.geometry.attributes.position.count/3,joints:Object.keys(perJoint).length}));
