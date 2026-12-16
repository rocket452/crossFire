import * as T from './vendor/three.module.js';
import {missionSkyMaterial} from './mission-sky.js?v=city-life-1';

// A shared palette for the dome, its horizon fog and the existing sun and fill.
const looks=[null,
 ['#6c729e','#090e32','#262459','#644c99','#becfff','#ffbed9'],
 ['#bb947a','#172943','#456076','#ac7a60','#ffe2c0','#ffca85'],
 ['#a74f49','#230e24','#611f36','#af3828','#ffc1a4','#ff8256'],
 ['#996f91',null,null,null,'#ffcfc6','#ffa971']];
export function citySky(id,horizon){
 const [fog,zenith,upper,lower]=looks[id];
 horizon.set(fog);
 return missionSkyMaterial(horizon,{zenith,upper,lower,stars:[0,440,45,0][id],clouds:id===3?250:150,
  cloud:id===3?[118,44,44]:id===2?[160,132,99]:null});
}
export function lightCity(id,scene,fill,sun){
 scene.fog.color.copy(scene.background);
 fill.color.set(looks[id][4]);sun.color.set(looks[id][5]);
 if(id===3)fill.groundColor.set('#cf6652');
}

// Draw the entire sign atlas once. Scanlines and the evacuation takeover use UVs.
function signs(id){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
 const c=canvas.getContext('2d');
 const panels=[['NOVA','NIGHT RAIL','#49faff'],['PULSE','AFTER HOURS','#ff5cb8'],['SOLIS','ORBITAL AIR','#ffc96d'],
  ['ALERT',['','EVACUATE','AIR RAID','ASHFALL','BOARD NOW'][id],id===4?'#67ffdf':'#ff8555']];
 panels.forEach(([name,tag,color],i)=>{
  c.save();c.translate(0,128*i);c.fillStyle='#060d22';c.fillRect(0,0,512,128);
  c.fillStyle=color;c.fillRect(0,0,512,5);c.fillRect(0,121,512,3);
  for(let j=0;j<3;j++){c.beginPath();c.moveTo(18+j*31,94);c.lineTo(47+j*31,26);c.lineTo(67+j*31,26);c.lineTo(38+j*31,94);c.fill();}
  c.font='900 74px sans-serif';c.fillText(name,148,75);c.fillStyle='#ffffff';
  c.font='bold 27px monospace';c.fillText(tag.split('').join(' '),152,108,338);
  c.restore();
 });
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 return map;
}

const dummy=new T.Object3D(),dark='#182134',steel='#617188',ivory='#d1dce1';
const hidden=new T.Matrix4().makeScale(0,0,0);
function apartmentPower(mat,clock,alert){
 const previous=mat.onBeforeCompile,key=mat.customProgramCacheKey();
 mat.customProgramCacheKey=()=>key+'-apartment-grid';
 mat.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  shader.uniforms.seconds=clock;shader.uniforms.alertAge=alert;
  shader.vertexShader='varying float power; uniform float seconds,alertAge;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   power=1.;
   #ifdef USE_INSTANCING
    vec3 p=instanceMatrix[3].xyz;
    float phase=fract(dot(p,vec3(.37,.61,.17)));
    float localAge=alertAge-length(p.xz)*.047;
    float onGrid=step(.17,fract(phase*17.+floor(seconds*.18+phase)*.147));
    if(localAge>0. && localAge<2.)onGrid=step(.45,fract(localAge*2.+phase));
    power=mix(.068,1.,onGrid);
   #endif
  `);
  shader.fragmentShader='varying float power;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
   #include <emissivemap_fragment>
   totalEmissiveRadiance*=power;
  `);
 };
 mat.needsUpdate=true;
}

export class CityLife{
 constructor(scene,id,buildings,physics,roads,bounds,host,batches,sfx){
  this.id=id;this.bounds=bounds;this.mounts=new Map();this.clock={value:0};this.alert={value:-1};
  this.root=new T.Group();this.root.name='City life';scene.add(this.root);
  const boxes=[],panels=[];
  // mode 0: solid, 2: district beacon, 3: service lamp
  const box=(x,y,z,w,h,d,color,mode=0,owner=null,yaw=0)=>boxes.push({x,y,z,w,h,d,color,mode,owner,yaw});
  buildings.forEach((b,i)=>{
   if(b.asset==='relay')return;
   const parts=physics.buildings.get(b.id)?.chunks;
   if(!parts?.length)return;
   const top=parts.reduce((a,c)=>c.y+c.size[1]/2>a.y+a.size[1]/2?c:a);
   const X=b.x,Z=b.z,Y=top.y+top.size[1]/2,r=(b.footprint||10)/2;
   const roof=(x,y,z,w,h,d,col,m=0)=>box(X+x,Y+y,Z+z,w,h,d,col,m,top);
   // Leave the centre open for traversal. Compressors, grille slats and antenna arrays.
   roof(-2.6,.52,-2.4,2.4,1.04,1.8,steel);
   for(let j=0;j<4;j++)roof(-3.4+j*.53,1.07,-2.4,.28,.08,1.6,dark);
   roof(2.9,.35,2.6,1.1,.7,1.1,dark);
   roof(2.9,2,2.6,.14,4,.14,ivory);
   if(i%2===0)for(const s of [-1,1])roof(2.9+s*.37,2.7,2.6,.2,1.58,.38,steel);
   roof(2.9,4.1,2.6,.38,.37,.38,'#ff3928',2);
   for(let side=0;side<4;side++){
    const yaw=side*Math.PI/2,s=Math.sin(yaw),c=Math.cos(yaw);
    const facade=(u,y)=>({x:X+s*(r+.17)+u*c,z:Z+c*(r+.17)-u*s,y});
    const anchor=p=>parts.reduce((a,v)=>Math.hypot(v.x-p.x,v.y-p.y,v.z-p.z)<Math.hypot(a.x-p.x,a.y-p.y,a.z-p.z)?v:a);
    if(side===(i+2)%4&&Y>6){
     const p=facade(0,Y*.68);
     panels.push({...p,yaw,w:8,h:2,d:1,owner:anchor(p),mode:i%3,color:'#ffffff'});
    }
   }
  });
  this.cars=park(roads,buildings,box);
  if(id===2)refinery(bounds,box);
  this.batch(boxes,false);this.batch(panels,true);
  this.traffic=airLanes(this.root,bounds,id);
  this.horizon=skyEffects(this.root,id,this.clock);
  if(id===2)this.shadows=shipShadows(this.root);
  this.pa=new Broadcast(id,host,sfx);
  // Modulate the real apartment emissive maps. Never cover windows with
  // extra quads or modify the relay, billboards or collision sections.
  const facades=new Set();
  for(const [name,batch] of Object.entries(batches)){
   if(/^city-(tower|shop)/.test(name))facades.add(batch.material);
  }
  for(const mat of facades)apartmentPower(mat,this.clock,this.alert);
 }
 batch(list,ad){
  if(!list.length)return;
  const geometry=ad?new T.PlaneGeometry():new T.BoxGeometry();
  geometry.setAttribute('mode',new T.InstancedBufferAttribute(Float32Array.from(list,p=>p.mode),1));
  const mat=new T.MeshBasicMaterial(ad?{map:signs(this.id),transparent:true,depthWrite:false}:{});
  mat.customProgramCacheKey=()=>ad?'district-display':'district-details';
  mat.onBeforeCompile=shader=>{
   shader.uniforms.seconds=this.clock;shader.uniforms.alertAge=this.alert;
   shader.vertexShader='attribute float mode; uniform float seconds,alertAge; varying vec3 signalData;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 center=instanceMatrix[3].xyz;
    float seed=fract(dot(center,vec3(.734,.71,.163)));
    float emergency=step(0.,alertAge-length(center.xz)*.047-seed*4.);
    float flash=pow(.5+.5*sin(seconds*6.+seed*6.),5.);
    float shade=.72+.38*dot(normalize(mat3(instanceMatrix)*normal),vec3(-.4,.8,.35));
    if(mode==2.)shade=.24+emergency*3.8*flash;
    if(mode==3.)shade=1.6;
    signalData=vec3(shade,mode,emergency);
   `);
   shader.fragmentShader='varying vec3 signalData; uniform float seconds;\n'+shader.fragmentShader.replace('#include <color_fragment>',ad?`
    float row=mix(signalData.y,3.,signalData.z*step(.5,signalData.y));
    vec2 panelUV=vec2(vMapUv.x,(3.-row+mix(.02,.98,vMapUv.y))*.25);
    vec3 ink=texture2D(map,panelUV).rgb;
    float scan=fract(vMapUv.y-seconds*.42);
    diffuseColor=vec4(ink*(1.6+scan*scan*1.4),.78+.13*sin(vMapUv.y*105.));
   `:`#include <color_fragment>
    diffuseColor.rgb*=signalData.x;`);
   if(ad)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','');
  };
  const batch=new T.InstancedMesh(geometry,mat,list.length);batch.name=ad?'Holographic notices':'District fixtures';
  list.forEach(({x,y,z,w,h,d,yaw,color,owner},i)=>{
   dummy.position.set(x,y,z);dummy.rotation.set(0,yaw,0);dummy.scale.set(w,h,d);dummy.updateMatrix();
   batch.setMatrixAt(i,dummy.matrix);batch.setColorAt(i,new T.Color(color));
   if(owner){
    if(!this.mounts.has(owner))this.mounts.set(owner,[]);
    this.mounts.get(owner).push({batch,i,original:dummy.matrix.clone()});
   }
  });
  batch.computeBoundingSphere();this.root.add(batch);
 }
 sync(chunk){
  const mounted=this.mounts.get(chunk);if(!mounted)return;
  for(const {batch,i,original} of mounted){
   batch.setMatrixAt(i,chunk.hasDetached?hidden:original);batch.instanceMatrix.needsUpdate=true;
  }
 }
 reset(){
  this.start=null;this.lastTime=null;this.alert.value=-1;this.pa.reset();
  for(const c of this.mounts.keys())this.sync(c);
 }
 deploy(time){this.start=time;this.pa.reset();}
 update(time,camera,ships,playing){
  this.clock.value=time;this.alert.value=this.start==null?-1:time-this.start;
  if(time!==this.lastTime){
   this.traffic(time);this.shadows?.(ships);this.lastTime=time;
  }
  this.horizon.position.copy(camera.position);
  this.pa.update(this.alert.value,playing);
 }
}

function park(roads,lots,box){
 const cars=[];
 for(const [i,r] of roads.entries()){
  const cross=r.width>r.depth,len=Math.max(r.width,r.depth),width=Math.min(r.width,r.depth);
  if(r.highway||width<8)continue;
  for(let j=0;j<Math.max(1,Math.floor(len/58));j++){
   const off=((i+j)%2?1:-1)*(width/2-1.38),t=((j+.5)/Math.max(1,Math.floor(len/58))-.5)*len;
   const x=r.x+(cross?t:off),z=r.z+(cross?off:t);
   if(Math.abs(x)<10||Math.hypot(x+48,z-48)<19||lots.some(b=>Math.abs(x-b.x)<7&&Math.abs(z-b.z)<7))continue;
   if(roads.some(a=>a!==r&&(a.width>a.depth)!==cross&&Math.abs(a.x-x)<a.width/2+2&&Math.abs(a.z-z)<a.depth/2+2))continue;
   if(cars.some(p=>Math.hypot(x-p.x,z-p.z)<10))continue;
   const rescue=cars.length%4===0,yaw=(cross?Math.PI/2:0)+(i%2?Math.PI:0)+(rescue?.22:-.05);
   const part=(u,y,v,w,h,d,col,m=0)=>box(x+Math.cos(yaw)*u+Math.sin(yaw)*v,y,z+Math.cos(yaw)*v-Math.sin(yaw)*u,w,h,d,col,m,null,yaw);
   const paint=rescue?ivory:[steel,'#cc8544','#418886','#872e50'][i%4];
   part(0,.09,0,2,.04,4.35,'#101322');
   part(0,.61,0,1.95,.62,4.2,paint);
   part(0,1.15,-.22,1.73,.65,2.56,dark);
   part(0,1.5,-.25,1.76,.11,2.35,paint);
   for(const s of [-1,1]){
    for(const v of [-1.32,1.32])part(s*.94,.45,v,.25,.75,.78,'#10131f');
    part(s*.58,.68,-2.12,.64,.12,.05,'#ff3823',3);
    part(s*.64,.75,2.12,.56,.13,.05,rescue&&s>0?dark:'#fff4c4',3);
    if(rescue){
     part(s*.98,.72,0,.04,.22,3.5,'#d22a21');
     part(s*.45,1.68,0,.63,.22,.32,s>0?'#218bff':'#ff2822',2);
    }
   }
   if(rescue){
    // Stripped hood, shattered windscreen, torn bumper and a loose door.
    part(.39,.94,1.61,1.13,.08,.89,'#282331');
    part(1.22,.23,1.77,.45,.28,.8,dark);
    part(.32,1.12,1.09,.72,.42,.12,'#060a12');
    part(-1.48,.72,.57,1.14,.88,.1,ivory);
    part(-1.48,.77,.5,1.15,.19,.07,'#d22a21');
    for(const sign of [-1,1]){
     part(sign*.89,1.21,-.65,.07,.48,.13,'#fc5353');
     part(sign*.9,1.21,-.65,.06,.14,.52,'#fc5353');
    }
   }
   cars.push({x,z,rescue});
   if(cars.length>=26)return cars;
  }
 }
 return cars;
}

// Refinery silhouettes beyond the canyon walls, outside the movement bounds.
function refinery(b,box){
 for(const side of [-1,1])for(let i=0;i<7;i++){
  const x=(side<0?b.minX:b.maxX)+side*29,z=-78-i*53,h=59+i%3*14;
  box(x,11,z,21,22,30,dark);
  for(let j=0;j<2;j++){
   box(x,h/2,z+j*7,3,h,3,steel);
   for(let k=0;k<3;k++)box(x,h-1-4*k,z+j*7,3.2,1.6,3.2,'#b8482d');
   box(x,h+.4,z+j*7,1,.9,1,'#ff4526',2);
  }
  box(x,25,z,18,1,54,steel);
  box(x,26,z,18,.25,54,'#ffaf50',3);
  if(i%2===0){
   box(x,31,z-12,4,62,4,dark);
   box(x,60,z-12,6,2,40,'#c67933');
   box(x,62,z-12,1,.4,40,'#ffbc58',3);
   box(x,53,z-30,.4,14,.4,steel);
   box(x,45,z-30,2,2,2,dark);
  }
 }
}

// Freight shuttles stay beyond the combat boundary. The entire corridor shares one draw.
function airLanes(root,b,id){
 const n=id===3?2:id===4?10:6;
 const parts=[[0,0,0,5,1.2,1.7,steel],[1.65,.72,0,1.38,.55,1.25,dark],
  [-.8,.15,0,1.7,.25,6.3,dark],[-2,.73,0,.74,1.1,.23,steel]];
 for(const s of [-1,1]){
  parts.push([-1,0,s*2.5,2.7,.78,.8,steel],[-2.5,0,s*2.5,.7,.46,.55,id===4?'#ffae64':'#70ecff']);
 }
 const fleet=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({fog:false}),n*parts.length);
 fleet.frustumCulled=false;fleet.name='Air corridor';root.add(fleet);
 for(let i=0;i<fleet.count;i++)fleet.setColorAt(i,new T.Color(parts[i%parts.length][6]));
 const span=b.maxX-b.minX+360;
 return t=>{
  for(let i=0;i<n;i++){
   const side=i%2?1:-1,speed=9+i%4*3;
   const x=b.minX-180+((t*speed+i*span*.618)%span);
   const y=84+(i%5)*10+Math.sin(t*.4+i)*1.4;
   const z=i%3===0?b.minZ-38-i*5:b.maxZ+36+i*6;
   for(let k=0;k<parts.length;k++){
    const [dx,dy,dz,w,h,d]=parts[k];
    dummy.position.set(side>0?x+dx:b.maxX+b.minX-x-dx,y+dy,z+dz);
    dummy.rotation.set(0,0,0);dummy.scale.set(w,h,d);dummy.updateMatrix();
    fleet.setMatrixAt(i*parts.length+k,dummy.matrix);
   }
  }
  fleet.instanceMatrix.needsUpdate=true;
 };
}

// Parallax-free distant flashes and rising streaks at the horizon. Falling ash
// wraps around the camera in world space, so the hero can fly through it.
function skyEffects(root,id,clock){
 const geo=new T.BufferGeometry(),points=[];
 for(let i=0;i<32+(id===3?530:0);i++)points.push(i,Math.sin(i*312.82)*.5+.5,Math.cos(i*12.456)*.5+.5);
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:clock},
  vertexShader:`uniform float t;varying vec4 tint;
   void main(){
    float i=position.x,u=position.y,v=position.z;vec3 p;
    if(i<32.){
     float a=i*2.39996,phase=fract(t/(4.+4.*u)+v);
     p=vec3(cos(a)*320.,22.+v*47.,sin(a)*320.);
     float flare=1.-smoothstep(0.,.08,phase);
     p.y+=min(.0,phase-.93)*320.;
     gl_PointSize=phase>.93?3.:8.+flare*38.;
     tint=vec4(1.,.5,.21,phase>.93?.92:flare*.92);
    }else{
     p=mod(vec3(i*17.37+t*1.5,v*40.-t*(1.+u*2.),i*7.13+sin(t+u*7.))-cameraPosition,40.)-20.;
     tint=vec4(mix(vec3(.45,.39,.4),vec3(1.,.24,.06),step(.88,u)),.72*(1.-smoothstep(12.,19.,length(p))));
     gl_PointSize=clamp(28./max(1.,length(p)),1.,4.);
    }
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,
  fragmentShader:`varying vec4 tint;
   void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(tint.rgb,tint.a*(1.-smoothstep(.05,.5,r)));
   #include <colorspace_fragment>
   }`});
 const fx=new T.Points(geo,mat);fx.name='Horizon and ash';fx.frustumCulled=false;root.add(fx);return fx;
}

function shipShadows(root){
 const plane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
  vertexShader:`varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 q;void main(){
   float hull=length(q*vec2(1.85,1.));
   float wings=length(vec2(q.x,(q.y+.15)*2.6));
   gl_FragColor=vec4(.028,.022,.062,.52*(1.-smoothstep(.57,1.,min(hull,wings))));
  }`});
 const shade=new T.InstancedMesh(plane,mat,4);shade.name='Fleet shadows';shade.frustumCulled=false;shade.count=0;root.add(shade);
 return ships=>{
  shade.count=0;
  for(const ship of ships||[]){
   if(!ship.root.visible||ship.dead||shade.count>=4)continue;
   const p=ship.root.position;
   dummy.position.set(p.x+p.y*.32,.07,p.z+p.y*.2);dummy.rotation.set(0,ship.root.rotation.y,0);
   dummy.scale.set(65,1,93);dummy.updateMatrix();shade.setMatrixAt(shade.count++,dummy.matrix);
  }
  shade.instanceMatrix.needsUpdate=true;
 };
}

class Broadcast{
 constructor(id,host,sfx){
  this.sfx=sfx;
  this.id=id;this.node=document.createElement('div');this.node.setAttribute('role','status');
  this.node.style.cssText='position:absolute;left:3%;bottom:24%;max-width:min(340px,40%);padding:8px 12px;color:#f5fbff;background:#071323dc;border-left:3px solid #ffc064;font:600 13px/1.4 system-ui;pointer-events:none;z-index:2';
  host.append(this.node);this.reset();
  fetch(new URL('./city-pa.json',import.meta.url)).then(r=>r.json()).then(lines=>this.lines=lines).catch(()=>{});
 }
 reset(){this.next=9;this.count=0;this.stop();}
 stop(){this.node.hidden=true;this.voice?.src.stop();this.voice=null;this.token=null;}
 update(age,playing){
  const sfx=this.sfx;
  if(this.token){
   if(!playing||age>=this.until||document.querySelector('.mission-dialogue'))this.stop();
   else if(sfx.worldMuted||sfx.muted||!sfx.enabled){this.voice?.src.stop();this.voice=null;}
  }
  if(!playing||age<this.next||this.count>=2||!this.lines||document.querySelector('.mission-dialogue'))return;
  const index=this.id+4*this.count++;
  this.next=age+72;this.until=age+6;
  this.node.textContent='CITY PA   /   '+this.lines[index-1];this.node.hidden=false;
  const token=this.token={};
  if(!sfx.enabled||!sfx.ready||sfx.muted||sfx.worldMuted||!sfx.room())return;
  sfx.tone({freq:660,to:880,dur:.16,gain:.055,tail:.16});
  const epoch=sfx.epoch;
  sfx.load('./audio/sfx/city-pa-'+index+'.wav').then(buf=>{
   if(!buf||token!==this.token||epoch!==sfx.epoch||!sfx.ready||!sfx.enabled||sfx.muted||sfx.worldMuted||!sfx.room())return;
   this.voice=sfx.start(buf,.39,1,0,false);
  });
 }
}
