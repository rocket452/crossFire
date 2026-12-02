import * as THREE from './vendor/three.module.js';
// Pyroclast's fiery aura: two nested, translucent shells that wrap the whole body (the way a super-saiyan glow does).
// Each shell glows at its silhouette (fresnel) and a noise field scrolls upward through it, so tongues of flame lick
// up around the body; the vertex shader ripples the outline the same way. Additive, depth-tested, no depth writes,
// two draw calls. `fury` raises it during attacks, `surge` adds a short flare (for example when he is hit).
const vertex=`uniform float uTime;uniform float uSeed;varying vec3 vObj;varying vec3 vNormal;varying vec3 vView;
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
void main(){vObj=position;float ang=atan(position.x,position.z),up=smoothstep(-.2,1.,position.y);
 float d=vnoise(vec2(ang*4.5+uSeed,position.y*2.6-uTime*2.4))*.6+vnoise(vec2(ang*9.-uSeed,position.y*5.-uTime*3.8))*.4;
 float tip=pow(d,1.6);vec3 p=position*(1.+.1*d+.22*up*tip);p.y+=.3*up*tip;
 vec4 world=modelMatrix*vec4(p,1.);vNormal=normalize(mat3(modelMatrix)*normal);vView=normalize(cameraPosition-world.xyz);gl_Position=projectionMatrix*viewMatrix*world;}`;
const fragment=`uniform float uTime;uniform float uSeed;uniform float uFury;uniform float uOpacity;uniform vec3 uCore;uniform vec3 uTip;varying vec3 vObj;varying vec3 vNormal;varying vec3 vView;
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
void main(){
 float fres=pow(1.-abs(dot(normalize(vNormal),normalize(vView))),1.5);
 float ang=atan(vObj.x,vObj.z),h=vObj.y;
 float n=vnoise(vec2(ang*4.5+uSeed+sin(h*2.4),h*2.2-uTime*1.9))*.6+vnoise(vec2(ang*9.-uSeed*1.7,h*3.8-uTime*3.1))*.4;
 float tongues=smoothstep(.4,.68,n);
 float fade=1.-smoothstep(.55,1.,h);          // flames thin out toward the top...
 float foot=smoothstep(-1.,-.45,h);            // ...and the shell dissolves under the feet
 float a=(.1+.9*fres)*(.2+1.0*tongues)*fade*foot*uFury*uOpacity;
 vec3 c=mix(uCore,uTip,clamp(tongues*.85+h*.25,0.,1.));
 gl_FragColor=vec4(c*(.75+.5*tongues),a);}`;

export function createFieryAura(height){
 const group=new THREE.Group();group.name='Pyroclast aura';group.renderOrder=6;
 const shells=[{radii:[.36,.6,.3],seed:1.7,opacity:.5,core:'#ff4a10',tip:'#ffb02e'},{radii:[.27,.5,.22],seed:5.3,opacity:.42,core:'#ff7a1a',tip:'#ffe38a'}].map(s=>{
  const material=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,fog:false,
   uniforms:{uTime:{value:0},uSeed:{value:s.seed},uFury:{value:1},uOpacity:{value:s.opacity},uCore:{value:new THREE.Color(s.core)},uTip:{value:new THREE.Color(s.tip)}}});
  material.customProgramCacheKey=()=>'pyroclast-aura';
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,36,26),material);mesh.scale.set(s.radii[0]*height,s.radii[1]*height,s.radii[2]*height);mesh.position.y=height*.5;mesh.frustumCulled=false;mesh.renderOrder=6;
  group.add(mesh);return {mesh,material};
 });
 return {group,shells,
  update(time,fury=1,surge=0){const breathe=1+.035*Math.sin(time*3.1)+.05*surge;
   shells.forEach((s,i)=>{s.material.uniforms.uTime.value=time*(1+i*.25);s.material.uniforms.uFury.value=fury*(1+.6*surge);});
   group.scale.set(breathe,1+.03*Math.sin(time*2.3+1),breathe);},
  dispose(){for(const s of shells){s.mesh.geometry.dispose();s.material.dispose();}}};
}
