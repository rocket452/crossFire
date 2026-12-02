import * as THREE from './vendor/three.module.js';
// Pyroclast's fiery trail: a camera-facing ribbon that follows the centre of his body through the air. Points are dropped
// every so often (older ones age out), the ribbon is widest and hottest at his back and thins to a ragged, dark-red tail.
// A scrolling noise field cuts flame tongues out of it. The ribbon is built from the point list each frame (about 100 vertices)
// and the shader turns each vertex sideways to face the camera, so it reads from any angle. Additive, depth-tested.
const MAX=72,LIFE=1.35,SPACING=.4;
const vertex=`attribute vec3 tangent;attribute vec2 info;uniform float uWidth;varying vec2 vInfo;varying vec3 vWorld;varying float vFacing;
void main(){vInfo=info;vec3 toCam=normalize(cameraPosition-position);vec3 cr=cross(tangent,toCam);vFacing=length(cr);vec3 side=cr/max(vFacing,1e-3);
 float taper=smoothstep(0.,.08,1.-info.y)*(1.-info.y*.55);       // thin at the very head, narrowing toward the tail
 vec3 p=position+side*info.x*uWidth*taper;vWorld=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const fragment=`uniform float uTime;uniform float uPower;varying vec2 vInfo;varying vec3 vWorld;varying float vFacing;
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
void main(){
 float age=vInfo.y,x=vInfo.x;
 float n=vn(vec2(x*1.8+vWorld.x*.05,age*7.-uTime*3.2))*.6+vn(vec2(x*4.1,age*15.-uTime*5.1))*.4;
 float core=smoothstep(1.,.0,abs(x));                      // brightest down the middle
 float lick=smoothstep(.3+age*.5,.85,n+core*.45);          // ragged flame edge that eats in as it ages
 float fade=pow(1.-age,1.35);
 // Seen end-on (flying toward or away from the camera) the ribbon would be a flat sheet; it fades instead.
 float a=lick*core*fade*uPower*smoothstep(.12,.55,vFacing);
 vec3 hot=vec3(1.,.5,.1),mid=vec3(1.,.28,.03),cool=vec3(.55,.05,.01);
 vec3 c=mix(mix(hot,mid,smoothstep(.0,.35,age+(1.-core)*.35)),cool,smoothstep(.35,.9,age+(1.-n)*.25));
 gl_FragColor=vec4(c*(.8+.3*core*(1.-age)),a);}`;

export class FireTrail {
 constructor(scene){
  this.points=[];this.width=2.6;this.power=0;
  const n=MAX*2,position=new Float32Array(n*3),tangent=new Float32Array(n*3),info=new Float32Array(n*2),index=[];
  for(let i=0;i<MAX;i++){info[i*4]=-1;info[i*4+2]=1;}
  for(let i=0;i<MAX-1;i++){const a=i*2;index.push(a,a+1,a+2,a+1,a+3,a+2);}
  const g=new THREE.BufferGeometry();
  this.position=new THREE.BufferAttribute(position,3).setUsage(THREE.DynamicDrawUsage);this.tangent=new THREE.BufferAttribute(tangent,3).setUsage(THREE.DynamicDrawUsage);this.info=new THREE.BufferAttribute(info,2).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position',this.position);g.setAttribute('tangent',this.tangent);g.setAttribute('info',this.info);g.setIndex(index);g.setDrawRange(0,0);
  this.material=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,fog:false,
   uniforms:{uTime:{value:0},uPower:{value:1},uWidth:{value:1}}});
  this.mesh=new THREE.Mesh(g,this.material);this.mesh.name='Pyroclast fire trail';this.mesh.frustumCulled=false;this.mesh.renderOrder=5;this.mesh.visible=false;scene.add(this.mesh);
  this.clock=0;
 }
 clear(){this.points.length=0;this.mesh.geometry.setDrawRange(0,0);this.mesh.visible=false;}
 // origin: where the trail starts (his back); speed: m/s; strength: 0..1.3 (attacks flare it); emit: false lets it burn out.
 update(dt,origin,speed,strength=1,emit=true){
  this.clock+=dt;
  // this.points holds the fixed points left behind (newest first); the live head point is always at `origin`.
  for(const p of this.points)p.age+=dt/LIFE;
  while(this.points.length&&this.points[this.points.length-1].age>=1)this.points.pop();
  const last=this.points[0];
  if(emit&&(!last||last.position.distanceTo(origin)>=SPACING)){this.points.unshift({position:origin.clone(),age:0});if(this.points.length>MAX-1)this.points.pop();}
  const pts=emit?[{position:origin,age:0},...this.points]:this.points,count=pts.length;
  this.mesh.visible=count>1;if(count<2){this.mesh.geometry.setDrawRange(0,0);return;}
  const pos=this.position.array,tan=this.tangent.array,inf=this.info.array,t=new THREE.Vector3();
  for(let i=0;i<count;i++){
   const a=pts[Math.max(0,i-1)].position,b=pts[Math.min(count-1,i+1)].position;t.copy(a).sub(b);if(t.lengthSq()<1e-8)t.set(0,1,0);t.normalize();
   const p=pts[i].position,age=pts[i].age;
   for(let s=0;s<2;s++){const v=i*2+s;pos[v*3]=p.x;pos[v*3+1]=p.y;pos[v*3+2]=p.z;tan[v*3]=t.x;tan[v*3+1]=t.y;tan[v*3+2]=t.z;inf[v*2]=s?1:-1;inf[v*2+1]=age;}
  }
  this.position.needsUpdate=this.tangent.needsUpdate=this.info.needsUpdate=true;
  this.mesh.geometry.setDrawRange(0,(count-1)*6);
  // Faster flight burns a wider, brighter trail.
  const fast=THREE.MathUtils.clamp(speed/13,0,1);
  this.material.uniforms.uTime.value=this.clock;this.material.uniforms.uWidth.value=this.width*(.4+.6*fast)*Math.min(1.2,.8+.4*strength);this.material.uniforms.uPower.value=(.55+.5*fast)*Math.min(1.3,strength);
 }
 dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.material.dispose();}
}
