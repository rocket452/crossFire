import * as THREE from './vendor/three.module.js';

// Kage's slash tears a hole in the game. Behind the blade a lens-shaped rip opens along the cut: its lips are jagged
// and glitch crimson and cyan, and through it you see what the world is made of, a dark void full of scrolling 0s and
// 1s. Splinters of the scene break off the lips and fly away, then the tear stitches itself shut in stepped jumps.
export const KAGE_TEAR=Object.freeze({
 height:.95,segments:72,
 // Seconds since the slash began: open quickly, hold, then stitch shut.
 openSeconds:.16,holdUntil:.52,closeSeconds:.3,steps:6,
 columns:58,rows:10,shards:{pool:150,life:[.5,1.1],speed:[2,6]}
});
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};

export const TEAR_VERTEX=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const TEAR_FRAGMENT=`
uniform float uSweep;uniform float uOpen;uniform float uTime;uniform float uStep;uniform float uColumns;uniform float uRows;varying vec2 vUv;
float h(float n){return fract(sin(n*12.9898+4.1414)*43758.5453);}
// A pixel-font 0 or 1 inside a cell (c in 0..1).
float glyph(vec2 c,float one){
 vec2 d=abs(c-.5);
 if(one>.5){float stem=step(d.x,.075)*step(d.y,.36);float flag=step(abs(c.x-.36),.1)*step(abs(c.y-.78),.07);return max(stem,flag);}
 float outer=step(d.x,.24)*step(d.y,.36),inner=step(d.x,.12)*step(d.y,.24);return outer*(1.-inner);
}
void main(){
 float t=vUv.x,v=vUv.y;
 float behind=uSweep-t;if(behind<0.)discard;
 float lens=sin(3.14159*clamp(t,0.,1.));
 // The rip trails the blade: it widens over a short distance behind the tip.
 float hf=lens*uOpen*smoothstep(0.,.14,behind+.02);
 float jag=(h(floor(t*64.)+uStep*.7)-.5)*.5+(h(floor(abs(v)*9.)+floor(t*40.)*3.1+uStep)-.5)*.16;
 float edge=hf+jag*(.18+hf*.55)-abs(v);
 if(edge<0.||hf<.02)discard;
 // The void: scrolling binary columns.
 float col=floor(t*uColumns),speed=.5+h(col*3.7)*1.9;
 float rowPos=(v*.5+.5)*uRows+uTime*speed*(h(col*9.1)<.5?1.:-1.);
 float row=floor(rowPos);vec2 cell=vec2(fract(t*uColumns),fract(rowPos));
 float bit=h(col*17.3+row*5.1+floor(uTime*2.+h(col)*4.));
 float lit=step(.32,h(col*5.3+floor(row*.5)))*glyph(cell,step(.5,bit));
 float head=smoothstep(.0,1.,fract(rowPos*.35+h(col)));
 vec3 digits=mix(vec3(.12,.7,.85),vec3(.85,1.,1.),head*head);
 digits=mix(digits,vec3(1.,.2,.3),step(.93,h(col*2.9+row)));
 vec3 c=vec3(.008,.02,.035)+digits*lit*(.55+.45*head);
 // Faint scan grid so the void reads as a screen.
 c+=vec3(.0,.05,.07)*step(.5,fract(v*uRows*1.))*.5;
 // Glitching lips.
 float lip=1.-smoothstep(0.,.07,edge);
 float phase=step(.5,h(floor(t*30.)+uStep));
 vec3 lipColor=mix(vec3(.2,.95,1.),vec3(1.,.15,.3),phase);
 c=mix(c,lipColor*1.6,lip);
 c+=vec3(1.)*step(edge,.012)*.8;
 gl_FragColor=vec4(c,1.);
}`;

export class KageSlashTear {
 constructor(parent,config=KAGE_TEAR){
  this.config=config;this.group=new THREE.Group();this.group.name='Kage code tear';parent.add(this.group);
  this.material=new THREE.ShaderMaterial({vertexShader:TEAR_VERTEX,fragmentShader:TEAR_FRAGMENT,transparent:false,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
   uniforms:{uSweep:{value:0},uOpen:{value:0},uTime:{value:0},uStep:{value:0},uColumns:{value:config.columns},uRows:{value:config.rows}}});
  this.mesh=new THREE.Mesh(new THREE.BufferGeometry(),this.material);this.mesh.frustumCulled=false;this.mesh.renderOrder=5;this.group.add(this.mesh);
  // Splinters of the scene: dark slabs with a cyan edge glow that fly out of the rip.
  const S=config.shards;
  this.shardMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({toneMapped:false}),S.pool);this.shardMesh.frustumCulled=false;this.shardMesh.count=0;this.shardMesh.renderOrder=6;this.group.add(this.shardMesh);
  this.dummy=new THREE.Object3D();this.color=new THREE.Color();
  this.radius=0;this.reset();
 }
 reset(){this.age=Infinity;this.head=0;this.lastProgress=1;this.live=false;this.shards=[];this.shardMesh.count=0;this.group.visible=false;}
 // Rebuilds the curtain when the slash radius changes (it is the same crescent the blade draws).
 build(radius){
  if(this.radius===radius)return;this.radius=radius;
  const C=this.config,positions=[],uvs=[],indices=[];
  for(let i=0;i<=C.segments;i++){
   const t=i/C.segments,a=THREE.MathUtils.lerp(-1,1,t),x=Math.sin(a)*radius,y=.32*x,z=Math.cos(a)*radius;
   for(const v of [-1,1]){positions.push(x,y+v*C.height,z);uvs.push(t,v);}
   if(i>0){const j=i*2;indices.push(j-2,j-1,j,j-1,j+1,j);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);
  this.mesh.geometry.dispose();this.mesh.geometry=g;
 }
 openAmount(){
  const C=this.config;
  if(this.age<C.holdUntil)return smooth(0,C.openSeconds,this.age);
  // Stitching shut in a few visible jumps.
  const k=Math.min(1,(this.age-C.holdUntil)/C.closeSeconds);return 1-Math.floor(k*C.steps)/C.steps-(k>=1?1/C.steps:0);
 }
 lipPoint(f,side){const C=this.config,a=THREE.MathUtils.lerp(-1,1,f),x=Math.sin(a)*this.radius,h=Math.sin(Math.PI*f)*C.height*.9;return new THREE.Vector3(x,.32*x+side*h,Math.cos(a)*this.radius);}
 spawnShards(from,to){
  const S=this.config.shards,steps=Math.max(1,Math.ceil((to-from)*40));
  for(let s=0;s<steps;s++){
   if(Math.random()>.55)continue;
   const f=from+(to-from)*(s+.5)/steps,side=Math.random()<.5?-1:1,p=this.lipPoint(f,side);
   if(this.shards.length>=S.pool)this.shards.shift();
   const out=new THREE.Vector3(p.x,0,p.z).normalize(),life=S.life[0]+Math.random()*(S.life[1]-S.life[0]);
   this.shards.push({p,v:out.multiplyScalar((Math.random()-.3)*S.speed[1]*.7).add(new THREE.Vector3((Math.random()-.5)*2,side*(S.speed[0]+Math.random()*S.speed[1]*.5),(Math.random()-.5)*2)),
    spin:new THREE.Vector3(Math.random()*8-4,Math.random()*8-4,Math.random()*8-4),rot:new THREE.Euler(Math.random()*6,Math.random()*6,0),size:new THREE.Vector3(.1+Math.random()*.22,.04+Math.random()*.08,.1+Math.random()*.2),
    life,max:life,glow:Math.random()<.3});
  }
 }
 update(dt,{head=0,progress=0,time=0,active=false,radius=3}={}){
  const C=this.config;
  if(progress<this.lastProgress-1e-6&&active){this.age=0;this.head=0;this.shards.length=0;this.group.visible=true;}
  this.lastProgress=progress;
  if(!Number.isFinite(this.age)){this.stepShards(dt);this.live=this.shards.length>0;return;}
  this.build(radius);
  this.age+=dt;
  if(active&&head>this.head+1e-4){this.spawnShards(this.head,Math.min(1,head));this.head=Math.min(1,head);}
  const open=this.openAmount();
  if(this.age>C.holdUntil+C.closeSeconds||open<=0&&this.age>C.holdUntil){this.age=Infinity;this.group.visible=false;this.live=this.shards.length>0;this.stepShards(dt);return;}
  const u=this.material.uniforms;u.uSweep.value=this.head>0?Math.min(1.02,this.head+.02):0;u.uOpen.value=open;u.uTime.value=time;u.uStep.value=Math.floor(time*24);
  this.mesh.visible=this.head>0;this.stepShards(dt);this.live=true;
 }
 stepShards(dt){
  const C=this.config;let n=0;this.shards=this.shards.filter(s=>(s.life-=dt)>0);
  for(const s of this.shards){
   s.v.y-=7*dt;s.p.addScaledVector(s.v,dt);s.rot.x+=s.spin.x*dt;s.rot.y+=s.spin.y*dt;s.rot.z+=s.spin.z*dt;
   const t=s.life/s.max;this.dummy.position.copy(s.p);this.dummy.rotation.copy(s.rot);this.dummy.scale.copy(s.size).multiplyScalar(t<.3?t/.3:1);this.dummy.updateMatrix();
   this.shardMesh.setMatrixAt(n,this.dummy.matrix);this.shardMesh.setColorAt(n,this.color.set(s.glow?'#3fe6ff':'#18222d'));n++;
  }
  this.shardMesh.count=n;this.shardMesh.instanceMatrix.needsUpdate=true;if(this.shardMesh.instanceColor)this.shardMesh.instanceColor.needsUpdate=true;
  if(!Number.isFinite(this.age)&&!this.shards.length)this.live=false;
 }
 diagnostics(){return{age:this.age,open:+this.openAmount().toFixed(2),head:+this.head.toFixed(2),shards:this.shards.length,live:this.live};}
}
