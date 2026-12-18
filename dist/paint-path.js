import * as T from './vendor/three.module.js';

const palette=[0x10faff,0x079aff,0x723aff,0xff12bf,0xff5940,0xffce24];
const V=()=>new T.Vector3();
const maxSegments=640,flowSteps=14;
// Each pair of adjoining segments uses the same edge at the shared sample. UVs
// are in metres along the stroke so trimming old points never slides the paint.
function ribbon(){
 const geometry=new T.BufferGeometry();
 const vertexCount=(maxSegments+flowSteps)*4;
 for(const [name,width] of [['position',3],['stroke',4]]){
  geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(vertexCount*width),width).setUsage(T.DynamicDrawUsage));
 }
 const indices=[];
 for(let i=0;i<vertexCount;i+=4)indices.push(i,i+1,i+2,i+2,i+1,i+3);
 geometry.setIndex(indices);geometry.setDrawRange(0,0);
 const material=new T.ShaderMaterial({
  side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,forceSinglePass:true,
  uniforms:{clock:{value:0}},
  vertexShader:`
   attribute vec4 stroke;
   varying vec4 ink;
   void main(){
    ink=stroke;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec4 ink;
   uniform float clock;
   float hash(float v){return fract(sin(v*73.37)*491.73);}
   float noise(float x){return mix(hash(floor(x)),hash(floor(x)+1.),smoothstep(0.,1.,fract(x)));}
   vec3 paint(float v){
    vec3 a=mix(vec3(.01,.91,1.),vec3(.025,.15,1.),smoothstep(.10,.30,v));
    a=mix(a,vec3(.32,.015,.98),smoothstep(.26,.45,v));
    a=mix(a,vec3(1.,.006,.41),smoothstep(.39,.55,v));
    a=mix(a,vec3(1.,.085,.02),smoothstep(.64,.82,v));
    return mix(a,vec3(1.,.65,.03),smoothstep(.77,.97,v));
   }
   void main(){
    float x=ink.x,d=ink.y,age=ink.z,lead=ink.w;
    float crossStroke=x+.06*sin(d*1.9+x*3.)+.13*sin(d*.63)+.07*(noise(d*2.8)-.5);
    float bristle=noise(crossStroke*35.+d*.35);
    float width=.79+.14*(noise(d*3.+sign(x)*7.)-.5)+.30*(bristle-.5);
    float edge=width-abs(x);
    float front=lead-.66*bristle-.15*sin(x*10.);
    float alpha=smoothstep(-.02,.02,edge)*smoothstep(-.35,.03,front);
    float streak=pow(bristle,4.);
    float fade=1.-smoothstep(4.9,6.,age);
    if(alpha*fade<.015)discard;
    float hue=.5+.49*sin(2.85*crossStroke+.86*sin(d*.7)+.29*d+.38*bristle);
    vec3 rgb=paint(hue)*(.72+.45*bristle);
    rgb+=vec3(.25,.44,.62)*(streak+.65*exp(-22.*abs(edge)));
    rgb+=vec3(.68,.86,1.)*exp(-front*front*3.5);
    float glint=pow(max(0.,cos(d*1.8-clock*6.+x*2.)),14.);
    rgb+=.28*glint*streak;
    gl_FragColor=vec4(rgb,alpha*fade*(.96-.28*smoothstep(.6,4.,age)));
    #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Paint · brush strokes';mesh.frustumCulled=false;mesh.count=0;
 return mesh;
}

export function createPaint(scene,sim){
 const track=ribbon(),{position,stroke}=track.geometry.attributes;
 const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({toneMapped:false}),168);
 sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);sparks.frustumCulled=false;sparks.count=0;
 sparks.name='Paint · spray';scene.add(track,sparks);
 const pool=Array.from({length:sparks.instanceMatrix.count},()=>({p:V(),v:V(),life:0}));
 const dummy=new T.Object3D(),color=new T.Color(),up=new T.Vector3(0,1,0);
 let next=0,seed=592,spray=0,lastTrack=null,lastMode='ground';
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
 function splash(p,count,power=1){
  for(let i=0;i<count;i++){
   const a=pool[next++%pool.length],angle=random()*Math.PI*2,speed=(.7+random()*3)*power;
   a.p.copy(p);a.v.set(Math.sin(angle)*speed,(.6+random()*3)*power,Math.cos(angle)*speed);
   a.life=a.max=.18+.32*random();a.size=(.022+random()*.059)*power;
   a.color=palette[Math.floor(random()*palette.length)];
  }
 }
 function edge(i,p,tip){
  const dx=Math.cos(p.yaw)*.86,dz=Math.sin(p.yaw)*.86;
  position.setXYZ(i,p.x-dx,p.y,p.z-dz);position.setXYZ(i+1,p.x+dx,p.y,p.z+dz);
  for(let k=0;k<2;k++)stroke.setXYZW(i+k,k*2-1,p.s,sim.clock-p.time,tip-p.s);
 }
 const flow=V(),direction=V();
 function streamEdge(i,u,brush,tip){
  const wave=Math.sin(u*Math.PI),w=.038+.23*u*u;
  const side=wave*.14*Math.sin(9*u-sim.clock*8);
  flow.copy(brush).lerp(tip,u);
  for(let k=0;k<2;k++){
   const offset=side+(k*2-1)*w;
   position.setXYZ(i+k,flow.x+offset*Math.cos(sim.yaw),flow.y+wave*.38,flow.z+offset*Math.sin(sim.yaw));
   stroke.setXYZW(i+k,k*2-1,u*3-sim.clock*6,0,3);
  }
 }
 function draw(dt,brush,painting){
  let n=0;
  for(const t of sim.tracks){
   const points=t.points,tip=points.at(-1).s;
   for(let j=1;j<points.length&&n<maxSegments;j++,n++){
    edge(n*4,points[j-1],tip);edge(n*4+2,points[j],tip);
   }
  }
  track.count=n;
  if(sim.track&&painting&&Math.abs(sim.speed)>2){
   const tip=sim.track.points.at(-1);
   for(let j=0;j<flowSteps;j++,n++){
    streamEdge(n*4,j/flowSteps,brush,tip);
    streamEdge(n*4+2,(j+1)/flowSteps,brush,tip);
   }
  }
  track.geometry.setDrawRange(0,n*6);track.material.uniforms.clock.value=sim.clock;
  if(n)for(const a of [position,stroke]){
   a.clearUpdateRanges();a.addUpdateRange(0,n*4*a.itemSize);a.needsUpdate=true;
  }
  if(sim.track){
   const tip=sim.track.points.at(-1);
   if(lastTrack!==sim.track)splash(sim,22);
   if(spray!==tip){splash(tip,4,.86);spray=tip;}
   if(painting&&dt>0&&Math.abs(sim.speed)>2){
    // A continuous flick from the brush to the wet edge of the stroke.
    for(let i=0;i<Math.ceil(dt*300);i++){
     const u=(i+random())/Math.ceil(dt*300);
     dummy.position.copy(brush).lerp(tip,u);
     dummy.position.y+=Math.sin(Math.PI*u)*.38;
     dummy.position.x+=Math.sin(11*u+sim.clock*7)*.095;
     const a=pool[next++%pool.length];
     a.p.copy(dummy.position);a.v.set(0,0,0);a.life=a.max=.045;
     a.size=.026+.048*u;a.color=palette[Math.floor(u*6)];
    }
   }
  }else if(lastMode==='air'&&sim.mode!=='air')splash(sim,20);
  lastTrack=sim.track;lastMode=sim.mode;
  let index=0;
  for(const a of pool){
   if(a.life<=0)continue;
   const w=a.size*a.life/a.max;
   dummy.scale.set(w,w*1.8,w);
   dummy.quaternion.setFromUnitVectors(up,direction.copy(a.v).normalize());
   dummy.position.copy(a.p);dummy.updateMatrix();
   sparks.setMatrixAt(index,dummy.matrix);sparks.setColorAt(index++,color.setHex(a.color));
   a.p.addScaledVector(a.v,dt);a.v.y-=12*dt;a.life-=dt;
  }
  sparks.count=index;
  if(index){sparks.instanceMatrix.needsUpdate=true;sparks.instanceColor.needsUpdate=true;}
 }
 function reset(){
  for(const a of pool)a.life=0;
  lastTrack=null;lastMode='ground';spray=0;track.count=sparks.count=0;track.geometry.setDrawRange(0,0);
 }
 return {track,sparks,draw,splash,reset};
}
