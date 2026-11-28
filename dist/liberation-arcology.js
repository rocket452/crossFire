import * as THREE from './vendor/three.module.js';

// Zenith Arcology: an indestructible cyberpunk megastructure over the City Liberation crossroads at (0, 0).
// Four legs stand in the empty city cells around the crossroads, so both streets (and the supply depot in the
// middle) stay open underneath. Ring-shaped decks climb around an open atrium; the depot's beacon rises
// straight up through it. Every level is reachable on foot with 0.43 m stairs (heroes step up 0.46 m), and
// skybridges join five neighbouring rooftops. Kage can shortcut with jumps and wall jumps up to the halo
// deck and the crown. Collision is ordinary physics sections flagged `indestructible`, so movement, shots,
// line of sight and enemy pathing all treat it as solid; the art is drawn separately in a few instanced draws.
export const ARCOLOGY=Object.freeze({
 id:'ZENITH-ARCOLOGY',
 outer:22,atrium:7,              // plaza deck half-size and atrium half-size (metres)
 plaza:18,gallery:30,crown:42,halo:56,cap:84,
 slab:1.5,riser:.43,
 // A pseudo-building so flying enemies (drones, the Ronin) climb over it instead of through it.
 footprint:{id:'ZENITH-ARCOLOGY',x:0,z:0,footprint:44,floors:16}
});

const box=(list,kind,x0,x1,y0,y1,z0,z1,extra={})=>{
 const [ax,bx]=x0<x1?[x0,x1]:[x1,x0],[az,bz]=z0<z1?[z0,z1]:[z1,z0];
 list.push({kind,x:(ax+bx)/2,y:(y0+y1)/2,z:(az+bz)/2,sx:bx-ax,sy:y1-y0,sz:bz-az,...extra});
};
// Ring deck made of tiles between the given boundaries, minus skipped tiles (atrium, stairwells).
function ringDeck(solids,bounds,top,thickness,skip,kind='deck'){
 for(let i=0;i<bounds.length-1;i++)for(let j=0;j<bounds.length-1;j++){
  const x0=bounds[i],x1=bounds[i+1],z0=bounds[j],z1=bounds[j+1];
  if(skip(x0,x1,z0,z1))continue;
  box(solids,kind,x0,x1,top-thickness,top,z0,z1,{level:top});
 }
}
// Straight stair: `count` steps from (start) along +axis or -axis, rising from y0 to y1.
function flight(solids,strips,{axis,from,to,band,y0,y1,count,thickness=.6}){
 const rise=(y1-y0)/count,run=(to-from)/count;
 for(let k=0;k<count;k++){
  const a=from+run*k,b=from+run*(k+1),top=y0+rise*(k+1),bottom=Math.max(0,top-thickness);
  if(axis==='x')box(solids,'step',a,b,bottom,top,band[0],band[1]);else box(solids,'step',band[0],band[1],bottom,top,a,b);
  // Neon nosing on the leading edge of each step.
  const edge=a+Math.sign(run)*.06;
  if(axis==='x')box(strips,'magenta',edge-.05,edge+.05,top-.02,top+.03,band[0]+.15,band[1]-.15);
  else box(strips,'magenta',band[0]+.15,band[1]-.15,top-.02,top+.03,edge-.05,edge+.05);
 }
}

export function arcologyLayout(){
 const A=ARCOLOGY,solids=[],strips=[],holos=[],decor=[];
 // ---- legs: 5 x 5 m in the four empty cells, ground to the plaza deck underside.
 const legs=[[12,12],[-12,12],[12,-12],[-12,-12]];
 for(const [x,z] of legs)box(solids,'armor',x-2.5,x+2.5,0,A.plaza-A.slab,z-2.5,z+2.5,{part:'leg'});
 // ---- plaza deck (18 m): 44 m ring around the atrium; the NE and SW cells stay open as stairwells.
 const stairwell=(x0,z0)=>x0===7&&z0===7||x0===-17&&z0===-17;
 ringDeck(solids,[-22,-17,-7,7,17,22],A.plaza,A.slab,(x0,x1,z0)=>x0===-7&&z0===-7||stairwell(x0,z0));
 // ---- spiral stairs round the NE and SW legs, ground to the plaza: 7 flights x 6 steps of 0.43 m.
 for(const [cx,cz,turn] of [[12,12,1],[-12,-12,-1]]){
  const W=(lx,lz)=>[cx+turn*lx,cz+turn*lz];
  const sides=[ // [axis, from, to, band] in leg-local coordinates, counter-clockwise from the south side
   ['x',-2.5,2.5,[-5,-2.5]],['z',-2.5,2.5,[2.5,5]],['x',2.5,-2.5,[2.5,5]],['z',2.5,-2.5,[-5,-2.5]]];
  const corners=[[[2.5,5],[-5,-2.5]],[[2.5,5],[2.5,5]],[[-5,-2.5],[2.5,5]],[[-5,-2.5],[-5,-2.5]]];
  const rise=A.plaza/42;
  for(let f=0;f<7;f++){
   const [axis,from,to,band]=sides[f%4],y0=f*6*rise,y1=(f+1)*6*rise;
   const local=[],localStrips=[];flight(local,localStrips,{axis,from,to,band,y0,y1,count:6});
   // Glass balustrade on the outer edge of every step so fast heroes slide round the corners, not off them.
   const outer=Math.abs(band[1])>Math.abs(band[0])?[band[1]-.16,band[1]]:[band[0],band[0]+.16];
   for(const step of local.filter(b=>b.kind==='step')){const top=step.y+step.sy/2,a0=(axis==='x'?step.x:step.z)-(axis==='x'?step.sx:step.sz)/2,a1=a0+(axis==='x'?step.sx:step.sz);
    if(axis==='x')box(local,'rail',a0,a1,top-.6,top+1.1,outer[0],outer[1]);else box(local,'rail',outer[0],outer[1],top-.6,top+1.1,a0,a1);}
   const [cxr,czr]=corners[f%4];box(local,'step',cxr[0],cxr[1],Math.max(0,y1-.6),y1,czr[0],czr[1]);
   if(f<6){ // intermediate corner landings: rails on both outer edges; the top landing stays open onto the deck
    const ox=Math.abs(cxr[1])>Math.abs(cxr[0])?[cxr[1]-.16,cxr[1]]:[cxr[0],cxr[0]+.16],oz=Math.abs(czr[1])>Math.abs(czr[0])?[czr[1]-.16,czr[1]]:[czr[0],czr[0]+.16];
    box(local,'rail',ox[0],ox[1],Math.max(0,y1-.6),y1+1.1,czr[0],czr[1]);box(local,'rail',cxr[0],cxr[1],Math.max(0,y1-.6),y1+1.1,oz[0],oz[1]);
   }
   for(const s of [...local,...localStrips]){const [wx,wz]=W(s.x,s.z);(s.kind==='magenta'?strips:solids).push({...s,x:wx,z:wz});}
  }
 }
 // ---- core: four columns round the atrium (plaza to cap); the depot beacon rises between them.
 for(const [x,z] of [[8.5,0],[-8.5,0],[0,8.5],[0,-8.5]])box(solids,'armor',x-1.5,x+1.5,A.plaza,A.cap,z-1.5,z+1.5,{part:'column'});
 // ---- gallery deck (30 m) and crown deck (42 m): rings around the atrium.
 ringDeck(solids,[-17,-7,7,17],A.gallery,A.slab,(x0,x1,z0)=>x0===-7&&z0===-7);
 ringDeck(solids,[-12,-7,7,12],A.crown,A.slab,(x0,x1,z0)=>x0===-7&&z0===-7);
 // ---- halo deck (56 m, Kage's jump-up vantage) and the armoured crown (84-92 m) tying the columns together.
 ringDeck(solids,[-14,-9,9,14],A.halo,1,(x0,x1,z0)=>x0===-9&&z0===-9);
 ringDeck(solids,[-11,-6,6,11],A.cap+8,8,(x0,x1,z0)=>x0===-6&&z0===-6,'armor');
 // Decor only (no collision; clear of every walkable surface): blade fins on the spire and an antenna mast.
 for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const near=10,far=13;if(dx)box(decor,'armor',dx*near,dx*far,58,82,-.3,.3);else box(decor,'armor',-.3,.3,58,82,dz*near,dz*far);
  if(dx)box(strips,'cyan',dx*far-.08,dx*far+.08,58,82,-.36,.36);else box(strips,'cyan',-.36,.36,58,82,dz*far-.08,dz*far+.08);
 }
 box(decor,'armor',8.2,8.8,A.cap+8,A.cap+34,8.2,8.8);
 // ---- stairs between decks (north side, switchback): plaza -> gallery, gallery -> crown.
 flight(solids,strips,{axis:'x',from:-12,to:12,band:[18.5,21.5],y0:A.plaza,y1:A.gallery,count:28});
 box(solids,'deck',12,15,A.gallery-.6,A.gallery,17,21.5,{level:A.gallery});
 flight(solids,strips,{axis:'x',from:12,to:-9,band:[12.5,15.5],y0:A.gallery,y1:A.crown,count:28});
 box(solids,'deck',-12,-9,A.crown-.6,A.crown,12,15.5,{level:A.crown});
 // ---- skybridges to neighbouring rooftops (roof heights 18, 21, 24, 24, 39 and 42 m).
 box(solids,'deck',-14,-10,A.plaza-.6,A.plaza,-31.5,-22,{bridge:'B02'});
 flight(solids,strips,{axis:'z',from:-22,to:-31.5,band:[10,14],y0:A.plaza,y1:21,count:7});
 flight(solids,strips,{axis:'x',from:-22,to:-31.5,band:[-14,-10],y0:A.plaza,y1:24,count:14});
 flight(solids,strips,{axis:'x',from:22,to:31.5,band:[-14,-10],y0:A.plaza,y1:24,count:14});
 flight(solids,strips,{axis:'x',from:-17,to:-31.5,band:[10,14],y0:A.gallery,y1:39,count:21});
 box(solids,'deck',12,36,A.crown-.6,A.crown,8,12,{bridge:'skywalk'});
 box(solids,'deck',32,36,A.crown-.6,A.crown,12,31.5,{bridge:'skywalk'});
 // ---- low cover on the decks.
 box(solids,'armor',19,20.2,A.plaza,A.plaza+1.2,-3,3,{part:'cover'});
 box(solids,'armor',-20.2,-19,A.plaza,A.plaza+1.2,-3,3,{part:'cover'});
 box(solids,'armor',-3,3,A.plaza,A.plaza+1.2,-20.2,-19,{part:'cover'});
 box(solids,'armor',-14,-10,A.gallery,A.gallery+1.2,-13.6,-12.4,{part:'cover'});
 box(solids,'armor',10,14,A.gallery,A.gallery+1.2,-13.6,-12.4,{part:'cover'});
 // ---- neon: deck perimeters (top and underside), atrium rims, leg and column corners, bridge edges.
 const rim=(o,top,thick,color,inner=false)=>{
  for(const y of inner?[top]:[top,top-thick]){
   box(strips,color,-o,o,y-.07,y+.07,o-.07,o+.07);box(strips,color,-o,o,y-.07,y+.07,-o-.07,-o+.07);
   box(strips,color,o-.07,o+.07,y-.07,y+.07,-o,o);box(strips,color,-o-.07,-o+.07,y-.07,y+.07,-o,o);
  }
 };
 rim(22,A.plaza,A.slab,'cyan');rim(7,A.plaza,A.slab,'magenta',true);
 rim(17,A.gallery,A.slab,'magenta');rim(7,A.gallery,A.slab,'cyan',true);
 rim(12,A.crown,A.slab,'cyan');rim(14,A.halo,1,'magenta');rim(11,A.cap+8,8,'cyan');rim(11,A.cap+4,0,'magenta',true);
 for(const s of solids.filter(s=>s.part==='leg'||s.part==='column')){
  const color=s.part==='leg'?'magenta':'cyan';
  for(const [dx,dz] of [[1,1],[1,-1],[-1,1],[-1,-1]]){const x=s.x+dx*(s.sx/2+.02),z=s.z+dz*(s.sz/2+.02);box(strips,color,x-.08,x+.08,s.y-s.sy/2,s.y+s.sy/2,z-.08,z+.08);}
 }
 for(const s of solids.filter(s=>s.bridge)){
  if(s.sx>s.sz){box(strips,'cyan',s.x-s.sx/2,s.x+s.sx/2,s.y+s.sy/2-.07,s.y+s.sy/2+.07,s.z-s.sz/2-.05,s.z-s.sz/2+.09);box(strips,'cyan',s.x-s.sx/2,s.x+s.sx/2,s.y+s.sy/2-.07,s.y+s.sy/2+.07,s.z+s.sz/2-.09,s.z+s.sz/2+.05);}
  else{box(strips,'cyan',s.x-s.sx/2-.05,s.x-s.sx/2+.09,s.y+s.sy/2-.07,s.y+s.sy/2+.07,s.z-s.sz/2,s.z+s.sz/2);box(strips,'cyan',s.x+s.sx/2-.09,s.x+s.sx/2+.05,s.y+s.sy/2-.07,s.y+s.sy/2+.07,s.z-s.sz/2,s.z+s.sz/2);}
 }
 // ---- holograms: two outward faces of each leg, and tall banners on the north and south spire columns.
 for(const [x,z] of legs){
  holos.push({x:x+Math.sign(x)*2.56,y:8.5,z,w:3.8,h:9,nx:Math.sign(x),nz:0,hue:0});
  holos.push({x,y:8.5,z:z+Math.sign(z)*2.56,w:3.8,h:9,nx:0,nz:Math.sign(z),hue:1});
 }
 holos.push({x:0,y:70,z:10.06,w:2.7,h:24,nx:0,nz:1,hue:2,banner:true});
 holos.push({x:0,y:70,z:-10.06,w:2.7,h:24,nx:0,nz:-1,hue:2,banner:true});
 return{solids,strips,holos,decor};
}

// World-space panel seams (no UVs needed on the instanced boxes) and faint horizontal light bands.
function paneled(material,{cell=[2,1.5],band=0}={}){
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vArcoWorld;varying vec3 vArcoNormal;')
   .replace('#include <project_vertex>','#include <project_vertex>\nvec4 arcoWorld=vec4(transformed,1.);\n#ifdef USE_INSTANCING\narcoWorld=instanceMatrix*arcoWorld;\n#endif\nvArcoWorld=(modelMatrix*arcoWorld).xyz;vArcoNormal=normal;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vArcoWorld;varying vec3 vArcoNormal;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec3 an=abs(vArcoNormal);vec2 auv=an.y>.5?vArcoWorld.xz:(an.x>.5?vArcoWorld.zy:vArcoWorld.xy);
    vec2 acell=vec2(${cell[0].toFixed(2)},${cell[1].toFixed(2)});vec2 ag=abs(fract(auv/acell+.5)-.5)*acell;
    float aseam=1.-smoothstep(.025,.07,min(ag.x,ag.y));diffuseColor.rgb*=1.-aseam*.5;`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    float ad=(.5-abs(fract(vArcoWorld.y/6.)-.5))*6.;float aband=(1.-step(.5,an.y))*(1.-smoothstep(.03,.09,ad));
    totalEmissiveRadiance+=vec3(.08,.75,1.)*aband*${band.toFixed(2)};`);
 };
 material.customProgramCacheKey=()=>'arcology-panel-'+cell.join('x')+'-'+band;
 return material;
}

const holoVertex=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const holoFragment=`varying vec2 vUv;uniform float uTime;uniform vec3 uColor;uniform vec3 uAccent;uniform float uSeed;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+uSeed*17.)*43758.5453);}
void main(){vec2 uv=vUv;
 float frame=step(uv.x,.025)+step(.975,uv.x)+step(uv.y,.012)+step(.988,uv.y);
 vec2 g=vec2(uv.x*6.,uv.y*22.-uTime*1.6);vec2 id=floor(g);float glyph=step(.55,hash(id))*step(.18,fract(g.x))*step(.2,fract(g.y));
 float scan=.55+.45*sin(uv.y*260.+uTime*9.);float sweep=smoothstep(.0,.08,fract(uv.y-uTime*.18))*.6;
 float flicker=.86+.14*step(.92,hash(vec2(floor(uTime*12.),uSeed)));
 vec3 c=mix(uColor,uAccent,step(.82,hash(id+3.)))*(glyph*.9+.18)+uAccent*frame*1.4;
 float a=clamp((glyph*.55+.14+frame*.8)*scan*flicker+sweep*.12,0.,1.);
 gl_FragColor=vec4(c*2.2,a*.82);}`;

export class LiberationArcology {
 constructor(scene,physics){
  this.scene=scene;this.physics=physics;this.layout=arcologyLayout();this.time=0;
  this.group=new THREE.Group();this.group.name='Zenith Arcology';scene.add(this.group);
  const unit=new THREE.BoxGeometry(1,1,1),m=new THREE.Matrix4(),q=new THREE.Quaternion(),p=new THREE.Vector3(),s=new THREE.Vector3();
  const materials={
   armor:paneled(new THREE.MeshStandardMaterial({color:'#1b1f2c',metalness:.72,roughness:.4}),{cell:[1.6,2],band:.55}),
   deck:paneled(new THREE.MeshStandardMaterial({color:'#2a3042',metalness:.5,roughness:.58}),{cell:[2,2]}),
   step:paneled(new THREE.MeshStandardMaterial({color:'#323a4f',metalness:.55,roughness:.5}),{cell:[.86,.86]}),
   cyan:new THREE.MeshBasicMaterial({color:new THREE.Color('#19e6ff').multiplyScalar(2.4),toneMapped:false}),
   magenta:new THREE.MeshBasicMaterial({color:new THREE.Color('#ff2bd6').multiplyScalar(2.4),toneMapped:false}),
   glass:new THREE.MeshStandardMaterial({color:'#7fe9ff',emissive:'#1fb8ff',emissiveIntensity:.45,metalness:.1,roughness:.08,transparent:true,opacity:.28,depthWrite:false})
  };
  this.materials=materials;this.meshes={};
  const instanced=(name,items,material,shadow)=>{
   if(!items.length)return;
   const mesh=new THREE.InstancedMesh(unit,material,items.length);mesh.name='Zenith Arcology '+name;
   items.forEach((b,i)=>{p.set(b.x,b.y,b.z);s.set(b.sx,b.sy,b.sz);mesh.setMatrixAt(i,m.compose(p,q,s));});
   mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=mesh.receiveShadow=shadow;
   mesh.matrixAutoUpdate=false;this.group.add(mesh);this.meshes[name]=mesh;
  };
  const {solids,strips,holos,decor}=this.layout;
  instanced('armor',[...solids.filter(b=>b.kind==='armor'),...decor],materials.armor,true);
  instanced('decks',solids.filter(b=>b.kind==='deck'),materials.deck,true);
  instanced('stairs',solids.filter(b=>b.kind==='step'),materials.step,true);
  instanced('cyan neon',strips.filter(b=>b.kind==='cyan'),materials.cyan,false);
  instanced('magenta neon',strips.filter(b=>b.kind==='magenta'),materials.magenta,false);
  instanced('glass rails',solids.filter(b=>b.kind==='rail'),materials.glass,false);
  // Holograms (visual only).
  const palette=[['#20e8ff','#ff3fd2'],['#ff3fd2','#ffe04a'],['#7dfcff','#ff4fb8']];
  this.holos=holos.map((h,i)=>{
   const material=new THREE.ShaderMaterial({vertexShader:holoVertex,fragmentShader:holoFragment,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    uniforms:{uTime:{value:0},uColor:{value:new THREE.Color(palette[h.hue][0])},uAccent:{value:new THREE.Color(palette[h.hue][1])},uSeed:{value:i*1.37}}});
   const mesh=new THREE.Mesh(new THREE.PlaneGeometry(h.w,h.h),material);mesh.name='Zenith Arcology hologram';
   mesh.position.set(h.x,h.y,h.z);mesh.rotation.y=Math.atan2(h.nx,h.nz);this.group.add(mesh);return mesh;
  });
  // Halo rings circling the spire, and blinking crown beacons.
  this.rings=[[66,17,'cyan',.22],[75,15,'magenta',-.16]].map(([y,r,c,tilt])=>{
   const mesh=new THREE.Mesh(new THREE.TorusGeometry(r,.28,8,96),materials[c]);mesh.name='Zenith Arcology halo';
   mesh.position.set(0,y,0);mesh.rotation.set(Math.PI/2+tilt,0,0);this.group.add(mesh);return mesh;
  });
  this.beaconMaterial=new THREE.MeshBasicMaterial({color:new THREE.Color('#ff2a3a').multiplyScalar(3),toneMapped:false});
  this.beacons=[[11,ARCOLOGY.cap+8.8,11],[-11,ARCOLOGY.cap+8.8,11],[11,ARCOLOGY.cap+8.8,-11],[-11,ARCOLOGY.cap+8.8,-11],[8.5,ARCOLOGY.cap+34.6,8.5]].map(([x,y,z])=>{const b=new THREE.Mesh(new THREE.OctahedronGeometry(.55),this.beaconMaterial);b.position.set(x,y,z);this.group.add(b);return b;});
  // Collision: indestructible physics sections (never rendered by the city batches).
  this.sections=solids.map(b=>{
   const c=physics.addChunk({type:b.kind==='deck'||b.kind==='step'?'slab':'wall',building:ARCOLOGY.id,floor:0,x:b.x,y:b.y,z:b.z,yaw:0,size:[b.sx,b.sy,b.sz],scale:[1,1,1],tint:'#ffffff',indestructible:true,visualKey:'arcology'});
   c.bounds=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(b.x,b.y,b.z),new THREE.Vector3(b.sx,b.sy,b.sz));return c;
  });
 }
 update(time){
  this.time=time;
  for(const h of this.holos)h.material.uniforms.uTime.value=time;
  this.rings[0].rotation.z=time*.12;this.rings[1].rotation.z=-time*.09;
  const blink=Math.sin(time*3.1)>.55?3:.35;this.beaconMaterial.color.setRGB(1*blink,.16*blink,.23*blink);
 }
 diagnostics(){
  const {solids,strips,holos}=this.layout,draws=Object.keys(this.meshes).length+holos.length+this.rings.length+this.beacons.length;
  return{sections:this.sections.length,steps:solids.filter(b=>b.kind==='step').length,strips:strips.length,holograms:holos.length,draws,
   intact:this.sections.every(c=>c.state==='intact'&&c.hp===c.maxHp&&!c.hasDetached)};
 }
}
