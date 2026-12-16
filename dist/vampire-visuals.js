// Lightweight, pooled crimson/digital ambience for the Vampire. All geometry is shared and
// the orbiting motes are rendered in two instanced draws, avoiding per-frame object creation.
import * as T from './vendor/three.module.js';

// Only illuminate red costume details. Preserve the shared hero rim-light shader.
export function bindBloodGlow(meshes){
 const level={value:0},materials=new Map();
 for(const mesh of meshes||[]){
  const source=mesh.material;
  if(!source?.isMeshStandardMaterial)continue;
  if(!materials.has(source)){
   const mat=source.clone(),base=source.onBeforeCompile;
   mat.customProgramCacheKey=()=>'vampire-blood-trim';
   mat.onBeforeCompile=(shader,renderer)=>{
    base.call(mat,shader,renderer);
    shader.uniforms.bloodLevel=level;
    shader.fragmentShader='uniform float bloodLevel;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
     float crimson=smoothstep(.025,.32,diffuseColor.r-max(diffuseColor.g,diffuseColor.b));
     outgoingLight+=vec3(1.,.012,.037)*crimson*bloodLevel;
     #include <opaque_fragment>`);
   };
   materials.set(source,mat);
  }
  mesh.material=materials.get(source);
 }
 return level;
}

export function createVampireVisuals(root,batGeometry){
 const group=new T.Group();group.name='VampireVisualEffects';group.position.y=1.05;root.add(group);
 const red=new T.MeshBasicMaterial({color:0xff173d,transparent:true,opacity:.72,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide});
 const dark=new T.MeshBasicMaterial({color:0x21030c,transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide});
 const rings=[];
 for(const [radius,tube,material,tilt] of [[.78,.018,red,0],[1.02,.012,dark,.12],[.56,.009,red,Math.PI/2]]){
  const mesh=new T.Mesh(new T.TorusGeometry(radius,tube,4,48),material);mesh.rotation.x=tilt;mesh.renderOrder=12;group.add(mesh);rings.push(mesh);
 }
 const geometry=new T.OctahedronGeometry(.055,0);
 const motes=new T.InstancedMesh(geometry,red,24);motes.name='VampireCrimsonMotes';motes.frustumCulled=false;group.add(motes);
 const sparks=new T.InstancedMesh(geometry,dark,12);sparks.name='VampireDigitalSparks';sparks.frustumCulled=false;group.add(sparks);
 // Bat form leaves a trail of crimson particles in world space instead of wearing rings or orbiting motes.
 const TRAIL=30;
 const trail=new T.InstancedMesh(geometry,red,TRAIL);trail.name='VampireBatTrail';trail.frustumCulled=false;trail.count=0;trail.visible=false;group.add(trail);
 const trailPts=[],worldPos=new T.Vector3();let spawnClock=0,spawned=0;
 const unit=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
 const dummy=new T.Object3D(),color=new T.Color();
 const particles=[];
 for(let i=0;i<36;i++)particles.push({phase:i*2.399963229728653,radius:.52+(i%6)*.105,height:-.72+(i%9)*.19,speed:.55+(i%5)*.16,scale:.55+(i%4)*.2});
 // A single draw for the spiral of bats that closes back onto the flight line.
 const swarm=batGeometry?new T.InstancedMesh(batGeometry,new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false}),24):null;
 const forward=new T.Vector3(0,0,1),axis=new T.Quaternion();
 if(swarm){
  swarm.visible=false;swarm.frustumCulled=false;group.add(swarm);
  for(let i=0;i<swarm.count;i++)swarm.setColorAt(i,color.set(i%3?0x120311:0xff1439));
 }
 let clock=0;
 function updateTrail(dt,bat,state,intensity){
  const step=Math.min(Math.max(dt,0),.05);
  if(bat&&step>0){
   spawnClock+=step;const gap=state.boost?.02:.035;
   group.getWorldPosition(worldPos);
   while(spawnClock>=gap){
    spawnClock-=gap;const n=++spawned;
    if(trailPts.length>=TRAIL)trailPts.shift();
    trailPts.push({pos:worldPos.clone().add(new T.Vector3(unit(n)-.5,unit(n+.3)-.5,unit(n+.6)-.5).multiplyScalar(.7)),
     drift:new T.Vector3(unit(n+.9)-.5,.1+unit(n+1.2)*.5,unit(n+1.5)-.5).multiplyScalar(.7),age:0,life:.7+unit(n+1.8)*.45,size:.7+unit(n+2.1)*.9});
   }
  }else if(!bat)spawnClock=0;
  group.updateWorldMatrix(true,false);
  let live=0;
  for(let i=trailPts.length-1;i>=0;i--){if((trailPts[i].age+=step)>=trailPts[i].life)trailPts.splice(i,1);}
  for(const q of trailPts){
   const k=1-q.age/q.life;
   worldPos.copy(q.pos).addScaledVector(q.drift,q.age);group.worldToLocal(worldPos);
   dummy.position.copy(worldPos);dummy.quaternion.identity();dummy.rotation.set(q.age*3,q.age*2,0);
   dummy.scale.setScalar(q.size*k*k*.9*Math.min(1.4,intensity));dummy.updateMatrix();trail.setMatrixAt(live++,dummy.matrix);
  }
  trail.count=live;trail.visible=live>0;trail.instanceMatrix.needsUpdate=true;
 }
 function update(dt,state={}){
  clock+=Math.min(Math.max(dt,0),.05);
  const active=!!state.active;group.visible=active;if(!active){trailPts.length=0;trail.visible=false;return;}
  const intensity=state.boost?1.65:state.diving?1.35:state.mist?1.8:state.air?.95:.62;
  const pulse=.82+.18*Math.sin(clock*(state.air?8:3.8));
  const bat=!!state.air||!!state.mist;
  rings[0].visible=rings[1].visible=!bat;rings[2].visible=false;   // the rings are a ground-form accent only
  if(!bat){rings[0].rotation.y=clock*.65;rings[1].rotation.y=-clock*1.05;rings[2].rotation.z=clock*.8;rings[0].scale.setScalar(1);rings[1].scale.setScalar(1);}
  updateTrail(dt,bat,state,intensity);
  red.opacity=Math.min(.95,.42*intensity*pulse);dark.opacity=.35+.25*pulse;
  if(swarm){
   swarm.visible=!!state.burst;
   if(state.burst){
    const {dir,t}=state.burst,fan=Math.sin(t*Math.PI);
    axis.setFromUnitVectors(forward,dir);
    for(let i=0;i<swarm.count;i++){
     const a=i*2.4+t*4,r=fan*(.6+i%5*.33);
     dummy.position.set(Math.cos(a)*r,Math.sin(a)*r,-fan*(i%8)*.58).applyQuaternion(axis);
     dummy.quaternion.copy(axis);dummy.rotateZ(a+.55*Math.sin(t*15+i));
     dummy.rotateX(.28);dummy.scale.set(.75+.24*Math.sin(i+t*24),1,1).multiplyScalar((.28+.06*(i%4))*fan);
     dummy.updateMatrix();swarm.setMatrixAt(i,dummy.matrix);
    }
    swarm.instanceMatrix.needsUpdate=true;
   }
  }
  if(state.charge||state.feeding){
   // Two corkscrews pull fragments from the armor into the mouth. In
   // flight, draw instead from both wingtips to the growing lance.
   const draw=state.charge||0;
   if(draw)axis.setFromUnitVectors(forward,state.heading);
   else axis.setFromAxisAngle(T.Object3D.DEFAULT_UP,state.yaw);
   for(let i=0;i<motes.count;i++){
    const t=(clock*(draw?1.7:2.4)+Math.floor(i/2)/12)%1,side=i%2?1:-1;
    const a=side*Math.PI/2+t*5.4,r=.32*(1-t);
    if(draw)dummy.position.set(side*1.9*(1-t),.15+.38*Math.sin(t*Math.PI),-.32+t*(1.62+.85*draw));
    else dummy.position.set(Math.sin(a)*r,.28+.44*t+r*Math.cos(a),1.1-.82*t);
    dummy.position.applyQuaternion(axis);dummy.quaternion.copy(axis);
    if(draw)dummy.rotateY(-side*.72);
    dummy.scale.set(.58,.58,2.6).multiplyScalar(Math.sin(Math.PI*t));
    dummy.updateMatrix();motes.setMatrixAt(i,dummy.matrix);
   }
   motes.instanceMatrix.needsUpdate=true;
   red.opacity=.86;
  }
  const set=(mesh,offset,count,phaseOffset)=>{
   for(let i=0;i<count;i++){
    const p=particles[(i+offset)%particles.length],angle=p.phase+clock*p.speed*(state.boost?2.1:1);
    const lift=state.diving?-p.height*.5:p.height;
    const radius=p.radius*(state.boost?1.22:1);
    dummy.position.set(Math.cos(angle)*radius,lift+Math.sin(angle*1.7+phaseOffset)*.09,Math.sin(angle)*radius);
    const size=p.scale*(.72+.28*Math.sin(clock*5+p.phase))*intensity*.72;
    dummy.scale.setScalar(size);dummy.rotation.set(angle,angle*.7,clock*p.speed);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
   }
   mesh.instanceMatrix.needsUpdate=true;
  };
  motes.visible=sparks.visible=!bat;
  if(!bat){if(!state.charge&&!state.feeding)set(motes,0,24,0);set(sparks,9,12,1.7);}
 }
 function dispose(){root.remove(group);swarm?.material.dispose();swarm?.dispose();geometry.dispose();red.dispose();dark.dispose();for(const ring of rings)ring.geometry.dispose();}
 return {group,update,dispose};
}
