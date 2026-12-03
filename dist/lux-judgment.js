import * as T from './vendor/three.module.js';
// Celestial Judgment (Luxmancer): marks a large circle on the ground; after a delay a vast celestial being descends out of
// the sky and strikes it, damaging everything inside the vertical cylinder above that circle (flyers included).
export const JUDGMENT=Object.freeze({cost:75,radius:13,delay:2.3,fall:.38,damage:1100,cooldown:6,range:130,aftermath:1.1,height:150});
const light=(color,opacity)=>new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide});
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
export class CelestialJudgment {
 constructor(scene,config=JUDGMENT){
  this.config=config;this.scene=scene;this.state='idle';this.age=0;this.cooldown=0;this.center=new T.Vector3();
  // Ground mark: a filled disc, two rings, rotating spokes and a faint cylinder wall showing the strike's reach.
  const mark=this.mark=new T.Group();mark.visible=false;scene.add(mark);
  this.disc=new T.Mesh(new T.CircleGeometry(1,64),light(0xffd36a,.16));this.disc.rotation.x=-Math.PI/2;mark.add(this.disc);
  this.outer=new T.Mesh(new T.RingGeometry(.965,1,96),light(0xfff0b0,.9));this.outer.rotation.x=-Math.PI/2;mark.add(this.outer);
  this.inner=new T.Mesh(new T.RingGeometry(.58,.6,80),light(0xffc552,.65));this.inner.rotation.x=-Math.PI/2;mark.add(this.inner);
  this.spokes=new T.Group();for(let i=0;i<8;i++){const s=new T.Mesh(new T.PlaneGeometry(.025,.42),light(0xffe38a,.7));s.rotation.x=-Math.PI/2;s.position.set(0,0,0);const arm=new T.Group();arm.rotation.y=i*Math.PI/4;s.position.z=-.8;arm.add(s);this.spokes.add(arm);}mark.add(this.spokes);
  this.wall=new T.Mesh(new T.CylinderGeometry(1,1,1,64,1,true),light(0xffd36a,.07));mark.add(this.wall);
  // The celestial being: a towering figure of light with great wings, a halo and a spear of light, inside a pillar.
  const being=this.being=new T.Group();being.visible=false;scene.add(being);
  this.pillar=new T.Mesh(new T.CylinderGeometry(1,1,1,40,1,true),light(0xfff1b8,.5));being.add(this.pillar);
  const body=new T.Mesh(new T.ConeGeometry(1.7,7,24),light(0xffffff,.95));body.position.y=3.5;body.rotation.x=Math.PI;being.add(body);
  const head=new T.Mesh(new T.SphereGeometry(.9,20,14),light(0xffffff,1));head.position.y=8.2;being.add(head);
  const halo=new T.Mesh(new T.TorusGeometry(1.5,.09,8,40),light(0xffe27a,1));halo.position.y=9.8;halo.rotation.x=Math.PI/2.4;being.add(halo);this.halo=halo;
  const wingShape=new T.Shape();wingShape.moveTo(0,0);wingShape.bezierCurveTo(4,6,12,11,18,6);wingShape.bezierCurveTo(14,4,13,2,10,0);wingShape.bezierCurveTo(12,-3,9,-6,4,-5);wingShape.bezierCurveTo(3,-3,1,-1,0,0);
  this.wings=[1,-1].map(side=>{const w=new T.Mesh(new T.ShapeGeometry(wingShape),light(0xfff3c4,.8));w.scale.x=side;w.position.set(side*.8,6,0);being.add(w);return w;});
  const spear=new T.Mesh(new T.CylinderGeometry(.08,.08,16,8),light(0xffffff,1));spear.position.set(2.2,3,0);being.add(spear);
  // Impact shockwave rings (flat, expanding) and a dome flash.
  this.waves=[0,1,2].map(()=>{const r=new T.Mesh(new T.RingGeometry(.9,1,80),light(0xfff0b0,1));r.rotation.x=-Math.PI/2;r.visible=false;scene.add(r);return r;});
  this.flash=new T.Mesh(new T.SphereGeometry(1,28,18),light(0xffffff,0));this.flash.visible=false;scene.add(this.flash);
  this.light=new T.PointLight(0xffe08a,0,0,2);scene.add(this.light);
  this.struck=false;
 }
 get busy(){return this.state!=='idle';}
 get ready(){return this.state==='idle'&&this.cooldown<=0;}
 reset(){this.state='idle';this.cooldown=0;this.mark.visible=false;this.being.visible=false;for(const w of this.waves)w.visible=false;this.flash.visible=false;this.light.intensity=0;}
 // Marks the circle at `point` (ground point).
 start(point){
  if(!this.ready)return false;const c=this.config;
  this.state='marked';this.age=0;this.struck=false;this.center.copy(point);
  this.mark.position.copy(point).setY(point.y+.08);this.mark.scale.set(c.radius,1,c.radius);this.mark.visible=true;
  this.wall.scale.set(1,c.height,1);this.wall.position.y=c.height/2;
  return true;
 }
 // `strike(center,radius)` is called once, when the being lands.
 update(dt,time,strike){
  const c=this.config;this.cooldown=Math.max(0,this.cooldown-dt);
  if(this.state==='idle')return;
  this.age+=dt;
  if(this.state==='marked'){
   const k=this.age/c.delay,pulse=.5+.5*Math.sin(this.age*(6+10*k));
   this.disc.material.opacity=.12+.2*k+.08*pulse;this.outer.material.opacity=.55+.4*pulse;this.inner.material.opacity=.35+.35*k;
   this.inner.scale.setScalar(.6+.4*pulse*k+.4*(1-k)*.3);this.spokes.rotation.y=this.age*(.8+2.4*k);
   this.wall.material.opacity=.04+.1*k;
   const fall=smooth(c.delay-c.fall,c.delay,this.age);
   this.being.visible=this.age>c.delay-c.fall-.55;
   if(this.being.visible){
    const grow=smooth(c.delay-c.fall-.55,c.delay-c.fall,this.age),y=this.center.y+c.height*(1-fall)*(1-fall)+0;
    this.being.position.set(this.center.x,y,this.center.z);this.being.scale.setScalar(2.4*(c.radius/13)*(.5+.5*grow));
    this.pillar.scale.set(3.4,62,3.4);this.pillar.position.y=34;this.pillar.material.opacity=.15+.45*fall;
    this.halo.rotation.z=this.age*3;for(const w of this.wings)w.rotation.x=Math.sin(this.age*6)*.06;
    this.light.position.set(this.center.x,this.center.y+8,this.center.z);this.light.intensity=40*fall;this.light.distance=c.radius*5;
   }
   if(this.age>=c.delay){
    this.state='aftermath';this.age=0;this.struck=true;this.being.position.set(this.center.x,this.center.y,this.center.z);
    for(const [i,w] of this.waves.entries()){w.visible=true;w.position.copy(this.center).setY(this.center.y+.15+i*.05);}
    this.flash.visible=true;this.flash.position.copy(this.center);this.cooldown=c.cooldown;
    strike?.(this.center.clone(),c.radius);
   }
   return;
  }
  // Aftermath: shockwaves race out, the dome flashes and the being dissolves upward.
  const t=Math.min(1,this.age/c.aftermath);
  for(const [i,w] of this.waves.entries()){const e=smooth(0,1,Math.max(0,t-i*.12)/(1-i*.12));w.scale.setScalar(Math.max(.1,c.radius*(.3+1.15*e)));w.material.opacity=(1-e)*.9;}
  this.flash.scale.setScalar(c.radius*(.4+.9*smooth(0,.35,t)));this.flash.material.opacity=Math.max(0,1-t*2.2)*.6;
  this.light.intensity=60*Math.max(0,1-t*1.6);
  this.mark.visible=t<.5;if(this.mark.visible){this.outer.material.opacity=.9*(1-t*2);this.disc.material.opacity=.3*(1-t*2);this.inner.material.opacity=.5*(1-t*2);this.wall.material.opacity=.14*(1-t*2);}
  this.being.position.y=this.center.y+t*14;this.pillar.material.opacity=.6*(1-t);for(const m of [this.being]){m.traverse(o=>{if(o.material&&o!==this.pillar)o.material.opacity=Math.max(0,(o.userData.base??(o.userData.base=o.material.opacity))*(1-t*1.4));});}
  if(t>=1){this.state='idle';this.being.visible=false;this.mark.visible=false;for(const w of this.waves)w.visible=false;this.flash.visible=false;this.light.intensity=0;
   this.being.traverse(o=>{if(o.material&&o.userData.base!==undefined){o.material.opacity=o.userData.base;}});}
 }
}
