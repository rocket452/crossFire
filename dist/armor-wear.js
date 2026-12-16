import * as T from './vendor/three.module.js';
import {contactShape} from './hit-react.js?v=feedback-1';

// Leave the original materials in place during simulation. The render pass
// borrows isolated copies so an enemy never stains its squadmates or wrecks.
export const wearStage=f=>f<=.1?4:f<=.25?3:f<=.5?2:f<=.75?1:0;
const limit=20,slots=3;
const fragment=`
 float wearDistance=2.;
 for(int i=0;i<3;i++){
  vec3 delta=(wearPos-wearMarks[i].xyz)*wearMarks[i].w;
  wearDistance=min(wearDistance,dot(delta,delta));
 }
 if(wearDistance<1.){
  // A soft, slightly darkened patch: no cracks, grit or glowing seams.
  float dark=1.-smoothstep(.12,1.,sqrt(wearDistance));
  outgoingLight*=1.-dark*(.18+.07*wearLevel.x);
 }
`;
function coat(material,state){
 // Some imported models store cyclic Object3D references in userData.
 const data=material.userData;
 let copy;
 try{material.userData={};copy=material.clone();}finally{material.userData=data;}
 copy.userData=data;
 const key=material.customProgramCacheKey();
 copy.customProgramCacheKey=()=>key+'-armor-wear-2';
 copy.onBeforeCompile=(shader,renderer)=>{
  material.onBeforeCompile.call(copy,shader,renderer);
  shader.uniforms.wearMarks=state.marks;
  shader.uniforms.wearLevel=state.level;
  shader.vertexShader='varying vec3 wearPos;\n'+shader.vertexShader.replace('#include <project_vertex>',
   '#include <project_vertex>\nwearPos=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='varying vec3 wearPos; uniform vec4 wearMarks[3]; uniform vec2 wearLevel;\n'+shader.fragmentShader
   .replace('#include <opaque_fragment>',fragment+'\n#include <opaque_fragment>');
 };
 return copy;
}
const inv=new T.Quaternion(),p=new T.Vector3();
export class ArmorWear{
 constructor(emit){this.emit=emit;this.states=new Map();this.saved=[];}
 release(unit){
  const state=this.states.get(unit);
  if(!state)return;
  for(const mat of state.copies.values())mat.dispose();
  this.states.delete(unit);
 }
 clear(){this.end();for(const unit of this.states.keys())this.release(unit);}
 hit(unit,part,point){
  const e=unit.entity,stage=wearStage(unit.health/unit.maxHealth);
  if(unit.kind!=='robot'||!stage||unit.health<=0||!e.root?.isObject3D||e.type==='pyroclast'||e.suppressDamageFlash)return;
  const shape=contactShape(unit,part,point);
  if(!shape)return;
  let s=this.states.get(unit);
  if(!s){
   if(this.states.size>=limit)this.release(this.states.keys().next().value);
   s={stage:0,spots:[],copies:new Map(),meshes:[],next:0,
    marks:{value:Array.from({length:slots},()=>new T.Vector4(1e5,1e5,1e5,1))},level:{value:new T.Vector2()}};
   e.root.traverse(mesh=>{
    const m=mesh.material;
    if(mesh.isMesh&&!mesh.isInstancedMesh&&m?.isMeshStandardMaterial&&!m.transparent&&!m.wireframe)
     s.meshes.push({mesh,source:m});
   });
   this.states.set(unit,s);
  }
  // Record at most one new wound per threshold, never per continuous beam tick.
  if(stage<=s.stage)return;
  s.stage=stage;
  const h=shape.half,offset=new T.Vector3().copy(point||shape.center).sub(shape.center);
  if(shape.rotation)offset.applyQuaternion(inv.copy(shape.rotation).invert());
  offset.clamp(p.copy(h).negate(),h);
  const radius=T.MathUtils.clamp(Math.max(h.x,h.y,h.z)*.85,.48,5.5);
  s.spots.unshift({part:shape.part,bone:shape.bone,index:unit.shapes.indexOf(shape),offset,radius});
  if(s.spots.length>slots)s.spots.pop();
 }
 update(dt,units,time){
  for(const [unit,s] of this.states){
   if(!unit.alive||unit.health<=0||unit.health>=unit.maxHealth||!units.includes(unit)){this.release(unit);continue;}
   if(unit.hidden||!unit.entity.root.visible)continue;
   const stage=s.stage=wearStage(unit.health/unit.maxHealth);
   s.level.value.set(stage>=3?1:0,0);
   s.next-=dt;
   for(let i=0;i<s.spots.length;i++){
    const spot=s.spots[i],mark=s.marks.value[i];
    let shape=unit.shapes[spot.index];
    if(!shape||shape.part!==spot.part||shape.bone!==spot.bone)
     shape=unit.shapes.find(a=>a.part===spot.part&&a.bone===spot.bone);
    if(!shape){mark.set(1e5,1e5,1e5,1);continue;}
    p.copy(spot.offset);if(shape.rotation)p.applyQuaternion(shape.rotation);
    p.add(shape.center);
    mark.set(p.x,p.y,p.z,1/(spot.radius*(.9+.2*stage)));
    if(stage>=2&&s.next<=0&&dt>0){
     this.emit(p,stage);s.next=[0,0,1.6,.84,.38][stage]+.08*(spot.index%4);
    }
   }
  }
 }
 begin(camera){
  for(const [unit,s] of this.states){
   const e=unit.entity;
   if(!unit.alive||unit.hidden||!s.stage||!e.root.visible||e.suppressDamageFlash||e.pulseCharging||
    e.root.position.distanceToSquared(camera.position)>210*210)continue;
   // Temporary damage flashes own their materials and dispose them independently.
   for(const {mesh,source} of s.meshes){
    if(!mesh.visible||mesh.material!==source||source.transparent)continue;
    let copy=s.copies.get(source);
    if(!copy){copy=coat(source,s);s.copies.set(source,copy);}
    copy.color.copy(source.color);copy.emissive.copy(source.emissive);copy.emissiveIntensity=source.emissiveIntensity;
    this.saved.push([mesh,source]);mesh.material=copy;
   }
  }
 }
 end(){for(const [mesh,source] of this.saved)mesh.material=source;this.saved.length=0;}
}
