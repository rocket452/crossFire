// Target awareness for enemies that would otherwise always know where the player is. An enemy keeps its lock on a hero
// while it can see them (or has seen them within `seconds`); once line of sight has been broken for that long it loses
// the lock: the hero drops out of its target list and the enemy carries on in the direction it last saw them in, until it
// sees a hero again. Only heroes are forgotten; helicopters, decoys and allied units are not affected.
export const LOSE_LOCK_SECONDS=15;
// A trace hit that means "a building or rock is in the way": same test the Dreadnought already used for its area attacks.
export const coverBlocked=(trace,id,radius=.15)=>(a,b)=>{const hit=trace?.(a,b,id,radius);return !!hit&&hit.kind==='building'&&hit.t<.97;};
export class TargetAwareness{
 // blocked(from,to): true when the view is covered. origin(): the enemy's eye point. Without a sight test nothing is ever lost.
 constructor({blocked=()=>false,origin,seconds=LOSE_LOCK_SECONDS,interval=.3}={}){
  Object.assign(this,{blocked,origin,seconds,interval});this.reset();
 }
 reset(){this.clock=0;this.next=0;this.seen=new Map();this.last=null;}
 update(dt){this.clock+=dt;}
 center(u){const c=u.shapes?.[0]?.center;return c?{x:c.x,y:c.y,z:c.z}:null;}
 scan(units){
  const o=this.origin?.();if(!o)return;
  for(const u of units){
   if(u.kind!=='hero')continue;const c=this.center(u);if(!c)continue;
   let rec=this.seen.get(u.id);if(!rec){rec={t:this.clock};this.seen.set(u.id,rec);}
   if(!this.blocked(o,c)){
    rec.t=this.clock;const dx=c.x-o.x,dz=c.z-o.z,len=Math.hypot(dx,dz);
    if(len>1e-3)this.last={id:u.id,t:this.clock,bearing:{x:dx/len,z:dz/len},at:c};
   }
  }
 }
 lost(u){const rec=this.seen.get(u.id);return !!rec&&this.clock-rec.t>=this.seconds;}
 // The list without the heroes this enemy has lost track of (re-checks sight a few times a second, not on every call).
 filter(units){
  if(this.clock>=this.next){this.next=this.clock+this.interval;this.scan(units);}
  return units.filter(u=>u.kind!=='hero'||!this.lost(u));
 }
 // While every hero is lost: the horizontal direction the last one was seen in (unit vector), else null.
 heading(units){
  if(!this.last||this.clock-this.last.t<this.seconds)return null;
  return units.some(u=>u.kind==='hero'&&!this.lost(u))?null:this.last.bearing;
 }
}
