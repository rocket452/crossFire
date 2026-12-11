import * as THREE from './vendor/three.module.js';
// Lasting ground marks that make the world remember a hit. One pool of 24 flat, unlit, transparent quads (oldest recycled), no lights.
//  bolt   : branching blue burn from an electric bomb, ~2.5 m wide; flickers 1.5 s, fades over 4 s
//  crater : Sky Strike ring that cools white -> orange -> black over 3 s, then fades
//  line   : Sunlance scorch streak along the beam, fades over 2 s
export const SCORCH={pool:24,bolt:{size:2.5,flicker:1.5,fade:4},crater:{size:4.2,cool:3,fade:3},line:{width:.7,fade:2,hold:.6}};
function canvasTexture(draw,w=256,h=256){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function boltTexture(){return canvasTexture((g,w,h)=>{
 const grad=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);grad.addColorStop(0,'rgba(8,16,28,.85)');grad.addColorStop(.5,'rgba(10,22,40,.4)');grad.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=grad;g.fillRect(0,0,w,h);
 g.lineCap='round';let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const branch=(x,y,a,len,depth)=>{if(depth<0||len<6)return;g.beginPath();g.moveTo(x,y);let px=x,py=y;
  for(let i=0;i<5;i++){a+=(rnd()-.5)*.9;px+=Math.cos(a)*len/5;py+=Math.sin(a)*len/5;g.lineTo(px,py);}
  g.strokeStyle='rgba(120,215,255,'+(.35+depth*.18)+')';g.lineWidth=1+depth*1.2;g.shadowColor='#58c8ff';g.shadowBlur=8;g.stroke();
  if(rnd()<.8)branch(px,py,a+(rnd()-.5)*1.6,len*.62,depth-1);if(rnd()<.7)branch(px,py,a+(rnd()<.5?1:-1)*(.5+rnd()*.8),len*.55,depth-1);};
 for(let i=0;i<7;i++)branch(w/2,h/2,i*Math.PI*2/7+rnd()*.5,w*.34,3);});}
function craterTexture(){return canvasTexture((g,w,h)=>{
 const grad=g.createRadialGradient(w/2,h/2,w*.08,w/2,h/2,w/2);grad.addColorStop(0,'rgba(255,255,255,.95)');grad.addColorStop(.45,'rgba(255,255,255,.75)');grad.addColorStop(.62,'rgba(255,255,255,.35)');grad.addColorStop(1,'rgba(255,255,255,0)');
 g.fillStyle=grad;g.fillRect(0,0,w,h);g.globalCompositeOperation='destination-out';const hole=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w*.2);hole.addColorStop(0,'rgba(0,0,0,.55)');hole.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=hole;g.fillRect(0,0,w,h);});}
function lineTexture(){return canvasTexture((g,w,h)=>{
 const grad=g.createLinearGradient(0,0,0,h);grad.addColorStop(0,'rgba(0,0,0,0)');grad.addColorStop(.5,'rgba(255,255,255,.9)');grad.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=grad;g.fillRect(0,0,w,h);},64,64);}
const FLAT=new THREE.Euler(-Math.PI/2,0,0),FLATQ=new THREE.Quaternion().setFromEuler(FLAT),AXIS_Y=new THREE.Vector3(0,1,0);
const COOL_ORANGE=new THREE.Color('#ff8a2a'),COOL_CHAR=new THREE.Color('#150d0a'),LINE_CHAR=new THREE.Color('#1a120c');
export class ScorchMarks{
 constructor(){this.scene=null;this.marks=[];this.next=0;this.tex=null;this.geometry=null;}
 attach(scene){this.scene=scene;}
 ensure(){
  if(this.tex||!this.scene||typeof document==='undefined')return !!this.tex;
  this.tex={bolt:boltTexture(),crater:craterTexture(),line:lineTexture()};this.geometry=new THREE.PlaneGeometry(1,1);
  for(let i=0;i<SCORCH.pool;i++){const m=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,opacity:0,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,blending:THREE.NormalBlending});
   const mesh=new THREE.Mesh(this.geometry,m);mesh.rotation.copy(FLAT);mesh.visible=false;mesh.renderOrder=2;mesh.frustumCulled=true;this.scene.add(mesh);this.marks.push({mesh,age:0,kind:null,life:0});}
  return true;
 }
 place(kind,point,{yaw=0,length=1,width=1}={}){
  if(!this.ensure())return null;
  const mark=this.marks[this.next];this.next=(this.next+1)%this.marks.length;
  const m=mark.mesh;m.material.map=this.tex[kind];m.material.needsUpdate=true;
  m.position.set(point.x,point.y+.04,point.z);m.quaternion.setFromAxisAngle(AXIS_Y,yaw).multiply(FLATQ);
  mark.kind=kind;mark.age=0;m.visible=true;return {mark,m};
 }
 bolt(point){const c=SCORCH.bolt,r=this.place('bolt',point,{yaw:Math.random()*6.283});if(!r)return;r.m.scale.set(c.size,c.size,1);r.m.material.color.set('#9fe3ff');r.mark.life=c.flicker+c.fade;}
 crater(point){const c=SCORCH.crater,r=this.place('crater',point,{yaw:Math.random()*6.283});if(!r)return;r.m.scale.set(c.size,c.size,1);r.m.material.color.set('#ffffff');r.mark.life=c.cool+c.fade;}
 // from -> to: ground-projected streak along the beam; call with points near the ground only.
 line(from,to){const c=SCORCH.line,dx=to.x-from.x,dz=to.z-from.z,len=Math.hypot(dx,dz);if(len<.5)return;
  const mid={x:(from.x+to.x)/2,y:Math.min(from.y,to.y),z:(from.z+to.z)/2},r=this.place('line',mid);if(!r)return;
  r.m.quaternion.setFromAxisAngle(AXIS_Y,Math.atan2(-dz,dx)).multiply(FLATQ);r.m.scale.set(len,c.width,1);
  r.m.material.color.set('#ffb84a');r.mark.life=c.fade+c.hold;}
 update(dt){
  for(const k of this.marks){if(!k.mesh.visible)continue;k.age+=dt;const m=k.mesh.material;
   if(k.age>=k.life){k.mesh.visible=false;m.opacity=0;continue;}
   if(k.kind==='bolt'){const c=SCORCH.bolt,f=k.age<c.flicker?.65+.35*Math.sin(k.age*46)*Math.sin(k.age*13):1-(k.age-c.flicker)/c.fade;m.opacity=Math.max(0,f)*(k.age<c.flicker?1:1);}
   else if(k.kind==='crater'){const c=SCORCH.crater;if(k.age<c.cool){const t=k.age/c.cool;m.color.setRGB(1,1,1).lerp(COOL_ORANGE,Math.min(1,t*2)).lerp(COOL_CHAR,Math.max(0,t*2-1));m.opacity=.95;}else{m.color.set('#150d0a');m.opacity=.9*(1-(k.age-c.cool)/c.fade);}}
   else{const c=SCORCH.line,t=k.age<c.hold?0:(k.age-c.hold)/c.fade;m.color.setRGB(1,.72,.29).lerp(LINE_CHAR,Math.min(1,t*2));m.opacity=.9*(1-t);}
  }
 }
}
export const scorch=new ScorchMarks();
