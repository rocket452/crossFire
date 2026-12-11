// Lightweight, pooled crimson/digital ambience for the Vampire. All geometry is shared and
// the orbiting motes are rendered in two instanced draws, avoiding per-frame object creation.
import * as T from './vendor/three.module.js';

export function createVampireVisuals(root){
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
 const dummy=new T.Object3D(),color=new T.Color();
 const particles=[];
 for(let i=0;i<36;i++)particles.push({phase:i*2.399963229728653,radius:.52+(i%6)*.105,height:-.72+(i%9)*.19,speed:.55+(i%5)*.16,scale:.55+(i%4)*.2});
 let clock=0;
 function update(dt,state={}){
  clock+=Math.min(Math.max(dt,0),.05);
  const active=!!state.active;group.visible=active;if(!active)return;
  const intensity=state.boost?1.65:state.diving?1.35:state.mist?1.8:state.air?.95:.62;
  const pulse=.82+.18*Math.sin(clock*(state.air?8:3.8));
  rings[0].rotation.y=clock*(state.air?1.8:.65);rings[1].rotation.y=-clock*(state.boost?2.8:1.05);rings[2].rotation.z=clock*(state.diving?2.4:.8);
  rings[0].scale.setScalar(state.air?1.2:1);rings[1].scale.setScalar(state.boost?1.35:1);rings[2].visible=!!state.air||!!state.mist;
  red.opacity=Math.min(.95,.42*intensity*pulse);dark.opacity=.35+.25*pulse;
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
  set(motes,0,24,0);set(sparks,9,12,1.7);
 }
 function dispose(){root.remove(group);geometry.dispose();red.dispose();dark.dispose();for(const ring of rings)ring.geometry.dispose();}
 return {group,update,dispose};
}
