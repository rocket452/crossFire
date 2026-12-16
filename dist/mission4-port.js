import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import * as THREE from './vendor/three.module.js';

// Port 04. Reuse the city dome, fog and existing lights.
export function portSky(horizon){
 horizon.set('#996f91');
 return new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,depthTest:false,
  uniforms:{horizon:{value:horizon}},
  vertexShader:`varying vec3 ray;
   void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 ray; uniform vec3 horizon;
   void main(){
    vec3 d=normalize(ray);
    vec3 sky=mix(horizon,vec3(.063,.035,.158),smoothstep(.0,.43,d.y));
    sky=mix(sky,vec3(.006,.01,.048),smoothstep(.38,.9,d.y));
    float r=distance(d,normalize(vec3(.32,.245,-1.)));
    sky+=vec3(1.,.28,.072)*max(0.,1.-r*1.65)*max(0.,1.-r*1.65);
    float slices=smoothstep(.0,.025,fract(d.y*60.)-.48+2.*d.y);
    sky+=mix(vec3(1.5,.12,.09),vec3(2.,1.45,.45),smoothstep(.09,.38,d.y))*
      (1.-smoothstep(.131,.133,r))*slices;
    float arc=abs(dot(d,normalize(vec3(-.18,1.,.15)))-.23);
    sky+=vec3(.38,.21,.15)*(1.-smoothstep(.0005,.002,arc));
    gl_FragColor=vec4(sky,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
}

function canvasMap(size,draw,repeat=1){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=size;
 draw(canvas.getContext('2d'));
 const texture=new THREE.CanvasTexture(canvas);
 texture.colorSpace=THREE.SRGBColorSpace;
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.repeat.set(repeat,repeat);
 return texture;
}

// Four elevations around the tower. Each spans all six breakable sections.
// Bake lit offices, louvres and the terminal numbers into the same UV layout.
function facade(glow){
 return canvasMap(1024,ctx=>{
  const rect=(x,y,w,h,paint,light='#000')=>{
   ctx.fillStyle=glow?light:paint;
   ctx.fillRect(x,y,w,h);
  };
  rect(0,0,1024,1024,'#172039');
  for(let face=0;face<4;face++){
   const x=256*face,accent=['#56fbea','#ff975a','#62dfff','#ffb969'][face];
   for(let row=0;row<24;row++){
    const y=4+row*42;
    rect(x+12,y,232,35,row%4===0?'#486480':'#304761');
    for(let j=0;j<10;j++){
     const lit=Math.sin((row+41*face)*57+j*831)*.5+.5;
     rect(x+20+j*22,y+6,19,22,'#102039',lit>.85?'#ffe2ac':lit>.51?'#52808a':'#061022');
     rect(x+20+j*22,y+18,19,2,'#19233c');
    }
   }
   for(const edge of [x+3,x+232]){
    rect(edge,0,21,1024,'#99abc1');
    rect(edge+5,0,10,1024,'#18283e');
    rect(edge+8,35,4,920,'#a6dbea',accent);
   }
   const spine=x+(face%2?148:52);
   rect(spine,0,56,1024,'#172338');
   rect(spine+5,0,43,1024,'#425473');
   for(let y=120;y<870;y+=13)rect(spine+8,y,36,7,'#22334c');
   rect(spine+13,136,5,483,'#adc2cb',accent);
   rect(spine+23,136,4,297,'#adc2cb',accent);
   rect(x,0,256,68,'#20304b');
   rect(x,50,256,7,'#dbe6ff',accent);
   rect(x+25,12,206,24,'#0e162e');
   for(let j=0;j<7;j++)rect(x+30+29*j,15,21,17,'#608eac',accent);
   rect(x+26,846,204,164,'#15233c');
   rect(x+30,867,196,8,'#759cb8',accent);
   for(let j=0;j<6;j++)rect(x+32+j*33,890,27,102,'#375d72','#477578');
   ctx.fillStyle=glow?accent:'#cadde5';
   ctx.font='bold 51px monospace';
   if(face===0)ctx.fillText('04',x+140,148);
   if(face===1||face===3){
    // Horizontal galleries on the east and west elevations.
    for(let y=168;y<840;y+=face===1?168:84){
     rect(x+16,y-6,224,21,'#182137');
     rect(x+18,y,220,4,'#bfd5dd',accent);
    }
   }
   if(face===2){
    rect(x+28,68,196,252,'#183552');
    for(let i=0;i<3;i++){
     ctx.beginPath();
     ctx.moveTo(x+59,186+i*35);ctx.lineTo(x+128,113+i*35);
     ctx.lineTo(x+197,186+i*35);ctx.lineTo(x+128,148+i*35);
     ctx.fillStyle=glow?accent:'#d1d9ff';ctx.fill();
    }
   }
  }
 });
}

// Clip just the outer corner of each quarter. Interior faces stay closed
// when the destruction system separates the chunks.
export function portSection(p,height){
 const [w,h,d]=p.size,[cx,cy,cz]=p.center;
 if(p.type==='slab'){
  // The edge fins and marker strips travel with the original roof slab.
  const parts=[];
  function part(x,y,z,width,depth,rise,u,v){
   const piece=new THREE.BoxGeometry(width,rise,depth).translate(x,y,z);
   const uv=piece.attributes.uv;
   for(let i=0;i<uv.count;i++)uv.setXY(i,u/1024,1-v/1024);
   parts.push(piece);
  }
  part(0,0,0,w,d,h,114,75);
  for(const side of [-1,1]){
   part(side*4.1,.26,0,.64,8,.45,34,55);
   part(side*4.1,1.1,-2,.68,2.5,2,68,7);
   part(side*4.1,2.12,-2,.7,2.55,.14,294,23);
   part(0,.19,side*4.1,7,.35,.15,69,119);
  }
  return mergeGeometries(parts);
 }
 const sx=Math.sign(cx),sz=Math.sign(cz);
 const a=w*sx,b=d*sz,cut=.17;
 const rim=[[0,0],[a,0],[a,b*(1-cut)],[a*(1-cut),b],[0,b]];
 if(sx*sz<0)rim.reverse();
 const positions=[],uv=[];
 const point=([x,z],top,face)=>{
  positions.push(x-a/2,top?h/2:-h/2,z-b/2);
  const u=[x,-z,-x,z][face]/10+.5;
  if(face===-1)uv.push(.002,.998);
  else uv.push((face+u)/4,(cy+(top ? .5 : -.5)*h)/height);
 };
 for(let i=0;i<5;i++){
  const l=rim[i],r=rim[(i+1)%5];
  const face=l[0]===0&&r[0]===0||l[1]===0&&r[1]===0?-1:
   l[0]===r[0]?(sx>0?1:3):(sz>0?0:2);
  point(l,false,face);point(l,true,face);point(r,true,face);
  point(l,false,face);point(r,true,face);point(r,false,face);
 }
 for(let j=1;j<4;j++){
  point(rim[0],false,-1);point(rim[j],false,-1);point(rim[j+1],false,-1);
  point(rim[0],true,-1);point(rim[j+1],true,-1);point(rim[j],true,-1);
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geometry.computeVertexNormals();
 return geometry;
}

export function fitPortTowers(city,buildings){
 const tower=city.assets.tower;
 const material=new THREE.MeshStandardMaterial({map:facade(false),emissiveMap:facade(true),
  emissive:0xffffff,emissiveIntensity:1.18,roughness:.52,metalness:.18});
 material.userData.customFacade=true;
 for(const p of tower.pieces){
  city.templates.set(p.node,{geometry:portSection(p,tower.height),material});
 }
 buildings.forEach((b,i)=>{
  if(b.asset==='tower')b.tint=['#ccedff','#ffd3c4','#86bada','#c1b0dd'][i%4];
 });
}

// Static non-colliding detail. No individual scene nodes, lights or shadow passes.
export function addPortDistrict(scene,buildings,roads,site,bounds,ground,asphalt){
 ground.color.set(0xffffff);
 ground.map=canvasMap(512,c=>{
  c.fillStyle='#373956';c.fillRect(0,0,512,512);
  for(let y=0;y<512;y+=128)for(let x=0;x<512;x+=128){
   c.fillStyle=(x+y)%384?'#50526b':'#4a4d64';c.fillRect(x,y,126,126);
   c.fillStyle='#76778a';c.fillRect(x+3,y+3,120,1);
   for(let i=0;i<5;i++)c.fillRect(x+6+i*4,y+6,2,7);
  }
  c.fillStyle='#292c46';c.fillRect(0,0,512,9);
  c.fillStyle='#708099';c.fillRect(0,2,512,2);
 },32);
 asphalt.color.set('#272b43');
 const boxes=[],leaves=[],paint=[];
 const box=(x,y,z,w,h,d,color,yaw=0)=>{
  if(h<=.015)paint.push([x,y,z,w,1,d,color,yaw]);
  else boxes.push([x,y,z,w,h,d,color,yaw]);
 };
 const {x:cx,z:cz}=site;
 const mint='#4ee1dc',amber='#ffb353',ink='#1a203a',metal='#566382';

 // Launch apron with radial calibration ticks and inset runway lights.
 for(let i=0;i<96;i++){
  const a=i*Math.PI/48;
  const tick=(r,w,d,c)=>box(cx+r*Math.sin(a),.087,cz+r*Math.cos(a),w,.012,d,c,a);
  tick(16,.97,.25,i%12<9?amber:ink);
  if(i%2===0)tick(18,.27,i%6===0?2:.65,'#b4bdcf');
  if(i%12<10)tick(22,1.41,.14,mint);
 }
 for(const side of [-1,1])for(const dir of [-1,1]){
  for(let i=26;i<270;i+=9){
   box(cx+side*8.72,.071,cz+dir*i,.26,.04,3.6,mint);
   box(cx+side*5,.074,cz+dir*i,.22,.012,2,metal);
  }
  for(let i=0;i<5;i++){
   const z=cz+dir*(26+2*i);
   box(cx+side*1.4,.09,z,2.35,.015,.45,amber,-side*dir*.48);
  }
 }
 // Break up broad cross streets with lane dashes and edge inlays.
 for(const road of roads){
  if(road.highway)continue;
  const alongX=road.width>road.depth;
  const length=alongX?road.width:road.depth,width=alongX?road.depth:road.width;
  for(let t=5;t<length-4;t+=11){
   const x=road.x+(alongX?t-length/2:0),z=road.z+(alongX?0:t-length/2);
   if(Math.abs(x-cx)<16||Math.hypot(x-cx,z-cz)<28)continue;
   const dash=(offset,len,color)=>box(x+(alongX?0:offset),.049,z+(alongX?offset:0),
    alongX?len:.14,.012,alongX ? .14 : len,color);
   dash(0,3.4,'#b3ad9c');
   for(const s of [-1,1])dash(s*(width/2-.65),9.8,'#6d8598');
  }
 }

 // Pair pocket gardens with the existing sidewalks. Keep approach and pad open.
 for(const [i,b] of buildings.entries()){
  const sign=i%2?1:-1;
  const x=b.x+sign*9,z=b.z;
  if(Math.abs(x-cx)<14||Math.hypot(x-cx,z-cz)<33||
    x<bounds.minX+3||x>bounds.maxX-3||z<bounds.minZ+7||z>bounds.maxZ-7||
    buildings.some(other=>Math.abs(x-other.x)<8&&Math.abs(z-other.z)<12))continue;
  box(x,.07,z,4.8,.13,13,metal);
  box(x,.25,z,3.6,.36,10,ink);
  box(x,.44,z,3.2,.04,9.6,'#235569');
  box(x+sign*1.82,.3,z,.05,.095,8.7,mint);
  for(const s of [-1,1]){
   const h=3.9+((i*7+s+2)%5)*.4;
   box(x,h/2,z+s*2.6,.33,h,.33,ink);
   for(const k of [-1,0,1]){
    leaves.push([x+k*.97,h-Math.abs(k)*.63,z+s*2.6+.46*k,1.85,1.35,1.88,
     (i%3?['#de486a','#ff8e83','#ac3564']:['#127380','#46b9ac','#13526d'])[k+1],i+k]);
   }
  }
  const post=x-sign*1.85;
  box(post,2.5,z+5.8,.35,5,.46,ink);
  box(post,4.1,z+5.8,.4,1.56,.52,amber);
  box(post,5,z+5.8,.5,.25,.62,metal);
 }

 // Beyond the barrier, staggered port stacks close gaps on the horizon.
 for(let i=0;i<100;i++){
  const t=((i%25)+.5)/25,side=Math.floor(i/25),gap=30+i*23%43;
  const x=side<2?THREE.MathUtils.lerp(bounds.minX,bounds.maxX,t):side===2?bounds.minX-gap:bounds.maxX+gap;
  const z=side>=2?THREE.MathUtils.lerp(bounds.minZ,bounds.maxZ,t):side===0?bounds.minZ-gap:bounds.maxZ+gap;
  const h=31+i*37%84;
  box(x,h/2-1,z,16,h,17,'#272747');
  box(x,h,z,10,6,12,ink);
  box(x,h-5,z,16.2,.65,17.2,i%2?mint:amber);
 }
 function batch(name,geometry,list,material){
  const mesh=new THREE.InstancedMesh(geometry,material,list.length);
  mesh.name=name;
  const transform=new THREE.Object3D();
  list.forEach(([x,y,z,w,h,d,color,yaw],i)=>{
   transform.position.set(x,y,z);
   transform.scale.set(w,h,d);
   transform.rotation.y=yaw;
   transform.updateMatrix();
   mesh.setMatrixAt(i,transform.matrix);
   mesh.setColorAt(i,new THREE.Color(color));
  });
  scene.add(mesh);
 }
 batch('Port 04 markings',new THREE.PlaneGeometry().rotateX(-Math.PI/2),paint,new THREE.MeshBasicMaterial());
 batch('Port 04 streets',new THREE.BoxGeometry(),boxes,new THREE.MeshBasicMaterial());
 batch('Port 04 gardens',new THREE.IcosahedronGeometry(1),leaves,new THREE.MeshLambertMaterial({flatShading:true}));
}
