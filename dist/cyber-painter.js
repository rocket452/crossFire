import * as T from './vendor/three.module.js';
const V=(...xyz)=>new T.Vector3(...xyz);
const {clamp,damp}=T.MathUtils;
const ink=[0x01eaff,0x009bff,0x6831ff,0xff0db2,0xff5321,0xffc730];
const anchor=(parent,x,y,z)=>{
 const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o;
};

// The supplied T-pose has no props. The brush and coat attach to live rig joints.
function accessory(parts){
 const positions=[],colors=[],col=new T.Color();
 for(const [c,g] of parts){
  const pos=g.attributes.position;
  col.setHex(c);
  for(let i=0;i<(g.index?.count??pos.count);i++){
   const j=g.index?g.index.getX(i):i;
   positions.push(pos.getX(j),pos.getY(j),pos.getZ(j));
   colors.push(col.r,col.g,col.b);
  }
  g.dispose();
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.computeVertexNormals();
 const material=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,metalness:.13,roughness:.51});
 material.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   outgoingLight+=diffuseColor.rgb*.34;
   #include <opaque_fragment>`);
 };
 return new T.Mesh(geo,material);
}
function paintbrush(){
 const shaft=(y,h,top,base)=>new T.CylinderGeometry(top,base,h,10).translate(0,y,0);
 const parts=[[0x172466,shaft(-.09,1.02,.055,.022)],[ink[0],shaft(-.64,.16,.044,0)],
  [0xc0cbff,shaft(.33,.12,.117,.062)],[0x21275d,shaft(.44,.14,.129,.12)]];
 for(const [y,c,r] of [[-.55,1,.04],[-.39,3,.047],[.21,4,.067],[.368,1,.121],[.495,0,.136]])
  parts.push([ink[c],shaft(y,.046,r,r)]);
 for(let j=0;j<6;j++){
  const angle=j*Math.PI/3;
  const tuft=new T.ConeGeometry(.073,.53+.13*Math.cos(angle),6).translate(0,.27,.084).rotateY(angle);
  const p=tuft.attributes.position;
  for(let i=0;i<p.count;i++){
   const f=p.getY(i);
   p.setZ(i,p.getZ(i)+f*f*.42);
  }
  parts.push([ink[j],tuft.translate(0,.489,0)]);
 }
 return accessory(parts);
}
function pennant(s){
 const parts=[];
 for(let i=0;i<5;i++){
  const x=s*(i-2)*.057,tx=s*(.09+i*.091),h=.64+.112*Math.sin(i*2)+i*.036;
  const panel=(c,...points)=>{
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
   g.setIndex([0,1,2,2,3,0]);parts.push([c,g]);
  };
  const a=[x-.042,0,0],b=[x+.042,0,0];
  const l=[tx*.56-.064,-.23-i*.025,-.13],r=[tx*.56+.064,-.29-i*.013,-.13];
  panel(0xc3d3ff,a,b,r,l);
  panel(ink[s===1?5-i:i],l,r,[tx,-h,-.225],[tx*.72-.05,-.46,-.18]);
 }
 return accessory(parts);
}
export function createPainter(asset){
 const rig=asset.scene,mesh=rig.getObjectByName('CyberPainter');
 const bone=name=>mesh.skeleton.getBoneByName(name);
 // The bind matrices retain the scanned stance. Local -Y now points down
 // each limb, so zero rotation relaxes the T-pose without replacing the mesh.
 for(const b of mesh.skeleton.bones)b.quaternion.identity();
 mesh.frustumCulled=false;mesh.castShadow=true;
 const mat=mesh.material;
 mat.roughness=.8;mat.metalness=.38;mat.normalScale.setScalar(.55);
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 paint=diffuseColor.rgb;
   float neon=smoothstep(.23,.82,max(max(paint.r,paint.g),paint.b)-min(min(paint.r,paint.g),paint.b));
   float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
   outgoingLight=outgoingLight*.84+paint*(.26+.72*neon)+vec3(.025,.11,.24)*rim;
   #include <opaque_fragment>`);
 };
 const hips=bone('Hips'),chest=bone('Spine'),head=bone('Helmet');
 const limbs=[-1,1].map(s=>{
  const side=s<0?'R':'L';
  const thigh=bone('Thigh'+side),shin=bone('Shin'+side),foot=bone('Skate'+side);
  const arm=bone('Arm'+side),fore=bone('Forearm'+side),hand=bone('Hand'+side);
  const tail=pennant(s);tail.position.set(s*.133,.042,-.16);hips.add(tail);
  return {s,thigh,shin,foot,arm,fore,hand,tail};
 });
 const brush=paintbrush();brush.position.set(.018,-.132,.088);limbs[0].hand.add(brush);
 const nib=anchor(brush,0,1.069,.145);nib.name='Paint tip';
 return {rig,mesh,hips,chest,head,brush,nib,limbs,phase:0,landing:0,tuck:0,shot:0,glide:0};
}
export function posePainter(model,sim,input,dt){
 const {hips,chest,head,limbs,brush}=model;
 const {speed,mode,clock,roll}=sim;
 const air=mode==='air',slide=mode==='rail',down=mode==='wipeout';
 const drive=mode==='ground'?clamp(Math.abs(speed)/7,0,1):0;
 if(model.phase===undefined||clock===0){
  model.landing=model.tuck=model.shot=model.phase=model.glide=0;
 }else{
  if(model.wasAir&&!air)model.landing=1;
  model.landing*=Math.exp(-dt*10);
  model.phase+=dt*speed*1.06;
  model.tuck=T.MathUtils.damp(model.tuck,input.crouch?1:0,15,dt);
  model.glide=T.MathUtils.damp(model.glide,slide?1:0,11,dt);
  model.shot=T.MathUtils.damp(model.shot,input.fire?1:0,24,dt);
 }
 model.wasAir=air;
 const {phase,tuck,landing,glide,shot}=model;
 const beat=Math.sin(phase),breath=Math.sin(clock*3.8),push=drive*beat;
 const flight=air?clamp(1+sim.vy*.036,.38,1):0;
 const flex=.105*glide+.20*tuck+.133*landing+.076*drive+.04*flight;
 const height=1.255-flex+.01*breath-.037*drive*beat**2;
 hips.position.set(.055*push,height,-.012);
 chest.rotation.set(.055+.29*glide+.26*tuck+.18*drive+.23*landing+.17*flight,
  -.34*glide+.24*push+.32*shot+.28*roll,.09*push-.21*roll,'YXZ');
 head.rotation.set(-.79*chest.rotation.x,-chest.rotation.y+.05*breath,.09*roll);
 for(const {s,thigh,shin,foot,arm,fore,hand,tail} of limbs){
  const recovery=Math.max(0,-s*beat)*drive;
  const lift=(.19+(s<0?.07:-.05))*flight+.19*recovery;
  const dz=s*(.059+.158*glide+.14*flight)+.247*push*s;
  const dy=height+thigh.position.y-.264-lift;
  const bend=Math.acos(clamp(Math.hypot(dy,dz)/(-shin.position.y-foot.position.y),0,1));
  const pitch=-Math.atan2(dz,dy)-bend;
  thigh.rotation.set(pitch,0,s*(.115+.24*recovery+.12*flight),'ZXY');
  shin.rotation.x=bend*2;
  foot.rotation.set(-pitch-2*bend+.32*recovery+.31*flight,s*(.16+.33*recovery)-.28*glide,-thigh.rotation.z);
  const spread=.27+.69*glide+.66*flight-.19*tuck;
  arm.rotation.set(.09+.59*push*s+.16*glide,s*.14,s*spread-roll*.3,'ZXY');
  fore.rotation.x=-.36-.24*drive-.37*tuck;
  if(s<0){
   const paint=.5+.5*Math.sin(clock*6.5);
   arm.rotation.x=-.38-.27*glide-.29*paint*glide-.78*shot;
   arm.rotation.z=-.34-.41*glide-.28*flight+.26*shot;
   fore.rotation.x=-.53+.18*glide-.16*shot;
   hand.rotation.y=.23*glide;
   brush.rotation.set(2.11-arm.rotation.x-fore.rotation.x-.60*shot-.19*flight-.49*glide-.32*Math.max(0,roll),
    -.19+.44*glide*(paint-.5),-arm.rotation.z*.48,'YXZ');
  }
  tail.rotation.set(.13+.64*glide+.4*flight+.39*drive+.104*Math.sin(clock*10+s),-.36*roll,s*(.08+.12*glide));
 }
 // Absorb the fall quickly, then push up before control returns.
 const remaining=down?sim.recover-clock:0;
 const fall=down?T.MathUtils.smoothstep(.72-remaining,0,.14)*T.MathUtils.smoothstep(remaining,0,.28):0;
 model.rig.rotation.z=1.41*fall;
 model.rig.position.y=.34*fall;
}
