import {Vector3} from './vendor/three.module.js';

const RED='#ff5364';
const v=new Vector3(),forward=new Vector3();

// Attacks are read from the world (decals, charge-ups, sound); there are no text attack labels.

// Use camera-space bearing behind the camera too: projecting a negative depth
// directly into NDC would reverse left and right.
export function bearing(camera,position,point){
 v.copy(point).sub(position);
 camera.getWorldDirection(forward);forward.y=0;forward.normalize();
 return Math.atan2(v.z*forward.x-v.x*forward.z,v.x*forward.x+v.z*forward.z);
}
export class CombatAlerts{
 constructor(host){
  this.host=host;this.canvas=document.createElement('canvas');
  this.canvas.className='combat-alerts';
  this.canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4';
  this.canvas.hidden=true;host.append(this.canvas);
  this.ctx=this.canvas.getContext('2d');this.clear();
 }
 clear(){this.canvas.hidden=true;this.hp=null;this.heal=0;this.hit=null;}
 damaged(point,hero){
  if(!point||!hero?.root)return;
  const delta=new Vector3().copy(point).sub(hero.root.position).setY(0);
  if(delta.lengthSq()>.01)this.hit={delta,life:.52};
 }
 update(dt,camera,hero,units,sniper,missiles,hp=null){
  if(!hero){if(!this.canvas.hidden||this.hit||this.hp!==null)this.clear();return;}
  this.heal=this.hp!==null&&hp>this.hp ? .45 : Math.max(0,this.heal-dt);
  this.hp=hp;
  if(this.hit&&(this.hit.life-=dt)<=0)this.hit=null;
  this.canvas.hidden=!this.hit&&!this.heal;
  if(this.canvas.hidden)return;
  const w=this.host.clientWidth,h=this.host.clientHeight,c=this.ctx;
  if(!w||!h)return;
  if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
  c.clearRect(0,0,w,h);
  const pos=hero.root.position;
  if(this.heal){
   c.save();c.translate(w/2,h*.63+this.heal*35);c.globalAlpha=Math.min(1,this.heal*4);
   c.fillStyle='#57ff9b';c.fillRect(-7,-2,14,4);c.fillRect(-2,-7,4,14);c.restore();
  }
  if(this.hit){
   const angle=bearing(camera,pos,v.copy(pos).add(this.hit.delta)),r=Math.min(w,h)*.18;
   c.save();c.translate(w/2,h/2);c.rotate(angle);
   c.globalAlpha=Math.min(1,this.hit.life*3.4);c.strokeStyle=RED;c.lineWidth=6;
   c.beginPath();c.arc(0,0,r,-1.91,-1.23);c.stroke();c.restore();
  }
 }
}
