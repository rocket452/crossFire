import {Vector3} from './vendor/three.module.js';
import {hitReact,contactShape} from './hit-react.js?v=feedback-1';
import {sfx} from './sfx.js?v=legion-1';
import {juice} from './juice.js?v=legion-1';

// Snapshot before damage: disabled components can disappear from the collider list.
export function component(unit,part){
 const e=unit?.entity;
 if(!e||!part)return;
 return e.weapons?.forPart?.(part)||e.limbs?.[part]||e.engines?.find?.(a=>a.id===part)
  ||e.turrets?.find?.(a=>a.id===part)||e.gatlings?.find?.(a=>a.id===part)
  ||e.sys?.vls?.find(a=>a.id===part)||e.sys?.[part]
  ||(String(part).startsWith('launcher-')?e.state?.launchers?.[Number(part.slice(9))]:null);
}
export const broken=c=>!!c&&(c.dead||c.destroyed||c.health<=0);
const finalMove=/vampire-(execution|reversal|dive)|critical-mass|thunder-punch|sky-strike|solar-cannon/;
const movement=/dash|slash|vampire-claw|punch|strike/;
const continuous=/grind|beam|burn|bite|chain|tick/;
export function impactTier(kind,damage,kill,breaks){
 if(kill)return 4;
 if(breaks)return 3;
 if(continuous.test(kind))return 0;
 if(finalMove.test(kind)||damage>=95)return 2;
 return movement.test(kind)||damage>=24?1:0;
}
export class CombatImpact{
 constructor(emit){this.emit=emit;this.last=new WeakMap();this.lastHeavy=-1;}
 play(hit,kind,damage,source,camera,breaks){
  const {unit,point,part}=hit,killed=!unit?.alive;
  const shape=unit&&contactShape(unit,part,point);
  const dir=point?new Vector3().copy(point).sub(source).normalize():null;
  juice.hit({kind,damage,killed,weak:breaks,point,direction:dir,camera,sound:kind!=='lance'});
  if(unit?.kind!=='robot')return;
  const tier=impactTier(kind,damage,killed,breaks),boss=killed&&unit.entity.isBoss;
  if(!killed&&tier)hitReact.hit(unit,source,tier===1?.62:1.15,shape,tier===1);
  if(boss)juice.freeze(.145);
  else if(breaks)juice.freeze(.075);
  else if(tier===2&&finalMove.test(kind)&&!juice.reactive(kind))juice.freeze(.048);
  const now=juice.t;
  if(boss||(tier>=2&&now-this.lastHeavy>.12)){
   this.lastHeavy=now;
   if(!juice.reactive(kind)){
    juice.trauma(boss?.46:.21,{at:point,camera,range:130});
    if(dir)juice.kick(dir,boss?.11:.052);
   }
   if(boss||breaks){
    sfx.tone({type:'triangle',freq:boss?138:660,to:boss?43:185,dur:boss?.26:.11,gain:.22,tail:.16});
    sfx.duck(-6,.09,.23);
   }
  }
  if(!point||!dir||camera.position.distanceToSquared(point)>180*180)return;
  if(tier<3&&now-(this.last.get(unit)??-1)<(tier?.09:.19))return;
  this.last.set(unit,now);
  // Rebound sparks toward the shooter. Detached pieces carry on through the blow.
  const at=new Vector3().copy(point);
  if(tier>=3)this.emit('spark',at,9,1.5,dir);
  this.emit('spark',at,[2,4,8,12,10][tier],[.44,.72,1,1.12,1.25][tier],dir.negate());
 }
}
