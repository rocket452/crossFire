import * as THREE from './vendor/three.module.js';
// Cheap, scripted break-up for the Dreadnought crash (no physics world): a couple of dozen hot hull plates plus the detached gun mounts
// fly out on ballistic arcs, tumble, bounce once or twice on the ground, smoulder and sink. Each piece is one mesh sharing the hull
// material and one box geometry; the per-frame cost is a few vector updates per piece.
const FLAT=new THREE.Quaternion(),EUL=new THREE.Euler(),GRAVITY=26,GEO=new THREE.BoxGeometry(1,1,1);
export class DreadnoughtDebris{
 constructor(scene,{groundAt=()=>0,random=Math.random,smoke=null}={}){this.scene=scene;this.groundAt=groundAt;this.random=random;this.smoke=smoke;this.pieces=[];this.torn=[];}
 // `from` is the crash centre; `points` are world positions on the hull to break plates from; `detach` are gun-mount objects to tear off.
 spawn(material,from,points,detach=[],{count=18,size=[2,6],speed=[7,20],life=4.5,sink=3}={}){
  const r=this.random;
  const add=(mesh,half,at,own)=>{
   const out=new THREE.Vector3(at.x-from.x,0,at.z-from.z);if(out.lengthSq()<.01)out.set(r()-.5,0,r()-.5);out.normalize();
   const v=(speed[0]+r()*(speed[1]-speed[0]))*.55;
   this.pieces.push({mesh,half,own,vel:new THREE.Vector3(out.x*v+(r()-.5)*3,3+r()*8,out.z*v+(r()-.5)*3),spin:new THREE.Vector3((r()-.5)*2.4,(r()-.5)*1.4,(r()-.5)*2.4).multiplyScalar(1.6/Math.max(1,mesh.scale.x)),age:0,life:life*(.7+r()*.6),sink,bounces:0,smokeClock:r()*.2,rest:false,smokes:this.pieces.length%3===0});
  };
  for(let i=0;i<count;i++){
   const at=points[i%points.length].clone();at.x+=(r()-.5)*3;at.z+=(r()-.5)*3;
   const sx=size[0]+r()*(size[1]-size[0]),m=new THREE.Mesh(GEO,material);m.scale.set(sx,sx*(.18+r()*.3),sx*(.6+r()*.9));m.position.copy(at);
   m.rotation.set(r()*3,r()*3,r()*3);m.castShadow=m.receiveShadow=false;m.frustumCulled=false;this.scene.add(m);
   add(m,Math.max(.4,m.scale.y*.5),at,true);
  }
  for(const obj of detach){const at=obj.getWorldPosition(new THREE.Vector3());this.torn.push({obj,parent:obj.parent,position:obj.position.clone(),quaternion:obj.quaternion.clone(),scale:obj.scale.clone()});this.scene.attach(obj);add(obj,.8,at,false);}
 }
 update(dt){
  for(let i=this.pieces.length-1;i>=0;i--){
   const q=this.pieces[i],m=q.mesh;q.age+=dt;
   if(!q.rest){
    // Heavy plates: they come down, thud, skid and settle flat; they do not bounce or keep spinning.
    const grounded=q.sliding;
    if(!grounded)q.vel.y-=GRAVITY*dt;m.position.addScaledVector(q.vel,dt);
    m.rotation.x+=q.spin.x*dt;m.rotation.y+=q.spin.y*dt;m.rotation.z+=q.spin.z*dt;
    const g=this.groundAt(m.position.x,m.position.z)+q.half;
    if(m.position.y<=g){
     m.position.y=g;
     if(!q.sliding){const hit=-q.vel.y;if(hit>6&&q.bounces<1){q.bounces++;q.vel.y=hit*.08;q.vel.x*=.55;q.vel.z*=.55;q.spin.multiplyScalar(.4);}else{q.sliding=true;q.vel.y=0;q.vel.x*=.6;q.vel.z*=.6;q.spin.multiplyScalar(.3);}}
    }
    if(q.sliding){m.position.y=g;const k=Math.exp(-dt*2.6);q.vel.x*=k;q.vel.z*=k;q.spin.multiplyScalar(Math.exp(-dt*4));
     if(q.own){FLAT.setFromEuler(EUL.set(0,m.rotation.y,0));m.quaternion.slerp(FLAT,Math.min(1,dt*3));}
     if(Math.hypot(q.vel.x,q.vel.z)<.35){q.vel.set(0,0,0);q.rest=true;}}
    q.smokeClock-=dt;if(this.smoke&&q.smokes&&q.smokeClock<=0){q.smokeClock=.45;this.smoke(m.position.clone(),2+this.random()*2,1.6,2.5);}
   }else if(this.smoke&&q.smokes&&(q.smokeClock-=dt)<=0&&q.age<q.life){q.smokeClock=1+this.random()*.6;this.smoke(m.position.clone(),2.5,2.2,3);}
   if(q.age>q.life){const k=Math.min(1,(q.age-q.life)/q.sink);m.position.y-=dt*(1.2+q.half*2)*k;if(k>=1)this.remove(i);}
  }
 }
 remove(i){const q=this.pieces[i];if(q.own){q.mesh.parent?.remove(q.mesh);}else q.mesh.visible=false;this.pieces.splice(i,1);}
 // Puts every torn-off gun mount back on the hull (a respawned ship uses them again).
 clear(){for(let i=this.pieces.length-1;i>=0;i--)this.remove(i);for(const t of this.torn){t.parent.add(t.obj);t.obj.position.copy(t.position);t.obj.quaternion.copy(t.quaternion);t.obj.scale.copy(t.scale);t.obj.visible=true;}this.torn.length=0;}
}
