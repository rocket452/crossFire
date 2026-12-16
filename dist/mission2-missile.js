import * as THREE from './vendor/three.module.js';
// Mission 2's heavy bunker missile: a proper warhead (banded body, gold nose, four fins, nozzle, flickering exhaust) and a long
// smoke trail left behind it. The model is built at unit scale (about 7.5 m long) and flown at twice that size.
export const MISSILE_SCALE=2;
export function buildHeavyMissile(){
 const g=new THREE.Group();g.name='Heavy missile';
 const metal=new THREE.MeshStandardMaterial({color:'#2d3358',metalness:.85,roughness:.3}),dark=new THREE.MeshStandardMaterial({color:'#15182d',metalness:.8,roughness:.4}),
  gold=new THREE.MeshStandardMaterial({color:'#d7a72d',metalness:.7,roughness:.3}),red=new THREE.MeshStandardMaterial({color:'#c4262c',metalness:.5,roughness:.4}),
  glow=new THREE.MeshBasicMaterial({color:'#ff9b28'});
 const body=new THREE.Mesh(new THREE.CylinderGeometry(.52,.66,5.4,16),metal);body.position.y=2.9;g.add(body);
 for(const y of [1.6,3.2,4.6]){const band=new THREE.Mesh(new THREE.CylinderGeometry(.56+(.66-.52)*(1-y/5.6)*.0+.0,.56,.22,16),y===3.2?red:gold);band.scale.set(1.03+(5.6-y)*.012,1,1.03+(5.6-y)*.012);band.position.y=y;g.add(band);}
 const nose=new THREE.Mesh(new THREE.ConeGeometry(.52,1.9,16),gold);nose.position.y=6.55;g.add(nose);
 const tip=new THREE.Mesh(new THREE.SphereGeometry(.17,10,8),glow);tip.position.y=7.55;g.add(tip);
 for(let i=0;i<4;i++){const fin=new THREE.Group();fin.rotation.y=i*Math.PI/2;
  const blade=new THREE.Mesh(new THREE.BoxGeometry(1.25,1.5,.1),gold);blade.position.set(.95,.95,0);blade.rotation.z=-.28;fin.add(blade);g.add(fin);}
 const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(.5,.38,.7,14),dark);nozzle.position.y=.1;g.add(nozzle);
 const mkFlame=(r,l,color,op)=>{const m=new THREE.Mesh(new THREE.ConeGeometry(r,l,14,1,true),new THREE.MeshBasicMaterial({color,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));m.rotation.x=Math.PI;m.position.y=-l/2-.1;g.add(m);return m;};
 g.userData.flames=[mkFlame(.62,3.8,'#ff7a1c',.8),mkFlame(.34,2.4,'#fff0b0',.95)];
 const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:softTexture(),color:'#ffa646',transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));halo.scale.set(5,5,1);halo.position.y=-.4;g.add(halo);g.userData.halo=halo;
 g.add(blowThisUpLabel());
 return g;
}
// A screen-sized label that ignores depth, so the player can find the missile through buildings and terrain.
function blowThisUpLabel(){
 const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:labelTexture(),transparent:true,depthTest:false,depthWrite:false,sizeAttenuation:false,fog:false,toneMapped:false}));
 sprite.name='Blow this up label';sprite.renderOrder=999;sprite.position.y=10.5;sprite.scale.set(.075,.019,1);sprite.userData.noOutline=true;return sprite;
}
let label=null;
function labelTexture(){
 if(label)return label;if(typeof document==='undefined'||typeof document.createElement!=='function')return null;
 const c=document.createElement('canvas');c.width=512;c.height=128;const x=c.getContext('2d');
 x.fillStyle='rgba(20,6,6,.82)';x.fillRect(0,0,512,128);x.strokeStyle='#ff4a3a';x.lineWidth=8;x.strokeRect(4,4,504,120);
 x.font='bold 64px monospace';x.textAlign='center';x.textBaseline='middle';x.fillStyle='#ff6a4a';x.fillText('BLOW THIS UP',256,68);
 label=new THREE.CanvasTexture(c);label.colorSpace=THREE.SRGBColorSpace;return label;
}
export function flickerMissile(g,time){const f=g.userData.flames;if(!f)return;const k=1+.18*Math.sin(time*37)+.1*Math.sin(time*61);f[0].scale.set(1,k,1);f[1].scale.set(1,1+.25*Math.sin(time*53+1),1);if(g.userData.halo)g.userData.halo.material.opacity=.7+.2*Math.sin(time*29);}
let soft=null;
function softTexture(){if(soft)return soft;if(typeof document==='undefined'||typeof document.createElement!=='function')return null;const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),gr=x.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.45,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=gr;x.fillRect(0,0,64,64);soft=new THREE.CanvasTexture(c);return soft;}
// A shared pool of smoke puffs. Each missile drops one every `spacing` metres of flight, and they linger for `life` seconds, so at
// 13 m/s the trail stays visible for roughly the last 90 m.
export class MissileSmoke{
 constructor(scene,{count=420,life=14,spacing:sp=1.3}={}){
  this.scene=scene;this.life=life;this.spacing=sp;this.group=new THREE.Group();this.group.name='Missile smoke';scene.add(this.group);
  this.pool=Array.from({length:count},()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:softTexture(),color:'#9a9aa2',transparent:true,opacity:0,depthWrite:false,fog:true}));s.visible=false;s.renderOrder=3;this.group.add(s);return{sprite:s,age:0,life:1,size:1,grow:1,vy:0,live:false,hot:false};});
  this.cursor=0;this.time=0;
 }
 puff(pos,{size=3,grow=5,life=this.life,vy=.5,hot=false,spread=.35}={}){
  const p=this.pool[this.cursor++%this.pool.length];p.live=true;p.hot=hot;p.age=0;p.life=life;p.size=size;p.grow=grow;p.vy=vy;
  p.sprite.position.set(pos.x+(Math.random()-.5)*spread,pos.y+(Math.random()-.5)*spread,pos.z+(Math.random()-.5)*spread);
  const m=p.sprite.material;m.color.set(hot?'#ffb050':Math.random()<.5?'#a4a4ac':'#8c8c95');m.blending=hot?THREE.AdditiveBlending:THREE.NormalBlending;m.needsUpdate=true;p.sprite.visible=true;p.sprite.scale.set(size,size,1);
 }
 // Called each frame per live missile: `tail` is where the exhaust leaves, `travel` how far it flew this frame.
 emit(missile,tail,travel,scale=MISSILE_SCALE){
  missile.smokeCarry=(missile.smokeCarry||0)+travel;
  while(missile.smokeCarry>=this.spacing){missile.smokeCarry-=this.spacing;
   this.puff(tail,{size:2.2*scale/2,grow:.9*scale/2,vy:.25});
   if(Math.random()<.5)this.puff(tail,{size:1.5*scale/2,grow:-1.2,life:.55,hot:true,spread:.5,vy:0});}
 }
 update(dt){
  this.time+=dt;
  for(const p of this.pool){if(!p.live)continue;p.age+=dt;const u=p.age/p.life;
   if(u>=1){p.live=false;p.sprite.visible=false;continue;}
   const s=Math.max(.3,p.size+p.grow*p.age*(p.hot?1:Math.min(1,.4+u)));p.sprite.scale.set(s,s,1);p.sprite.position.y+=p.vy*dt;
   p.sprite.material.opacity=p.hot?.85*(1-u):.3*Math.pow(1-u,1.2)*Math.min(1,p.age*6);}
 }
 clear(){for(const p of this.pool){p.live=false;p.sprite.visible=false;}}
}
