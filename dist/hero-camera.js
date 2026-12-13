import {MathUtils,Vector3} from './vendor/three.module.js';

// Orbit the camera about the hero and keep the boom behind them at either pole.
export function pitchHeroBoom(eye,focus,forward,pitch,{lift=1.2,overheadClearance=.16,downStart=0}={}){
 const back=(focus.x-eye.x)*forward.x+(focus.z-eye.z)*forward.z;
 const height=eye.y-focus.y;
 const restElevation=Math.atan2(height,back),limit=Math.PI/2-overheadClearance;
 const swing=MathUtils.clamp(Math.max(0,pitch)*lift+Math.min(0,pitch-downStart),restElevation-limit,restElevation+limit);
 return eye.addScaledVector(forward,back-back*Math.cos(swing)-height*Math.sin(swing))
  .setY(focus.y+height*Math.cos(swing)-back*Math.sin(swing));
}

export function heroViewDirection(camera,focus,yaw,pitch){
 const x=Math.sin(yaw),z=Math.cos(yaw);
 const depth=(focus.x-camera.position.x)*x+(focus.z-camera.position.z)*z;
 const elevation=Math.atan2(focus.y-camera.position.y,Math.max(.1,depth));
 // Reframe from the actual camera position after the boom meets walls or terrain.
 const fov=MathUtils.degToRad(camera.getEffectiveFOV());
 const upperMargin=MathUtils.lerp(.273,.442,MathUtils.smoothstep(pitch,0,.55));
 pitch=MathUtils.clamp(pitch,elevation-fov*.16,elevation+fov*upperMargin);
 const horizontal=Math.cos(pitch);
 return new Vector3(x*horizontal,Math.sin(pitch),z*horizontal);
}

// Mouse-look spike filter (revision 524). Browsers (Chrome on Windows in particular) occasionally report one bogus
// pointer-lock movement of hundreds of pixels, and also right after the pointer lock (re)engages; at 0.005 rad/px a
// 600 px spike spun the view ~170° in a single frame. A delta is dropped when it is large (> `minSpike` px) and far
// above the recent movement (> `ratio` × the average of the last few accepted deltas + `slack`), or when it arrives
// within `settleMs` of the lock engaging. A real fast flick builds up over several events, so it still passes.
export const LOOK_FILTER=Object.freeze({minSpike:250,ratio:6,slack:120,history:4,settleMs:80});
export class LookFilter{
 constructor(config=LOOK_FILTER){this.config=config;this.recent=[];this.lockedAt=-Infinity;this.dropped=0;this.accepted=0;
  if(typeof document!=='undefined')document.addEventListener('pointerlockchange',()=>{this.lockedAt=performance.now();this.recent.length=0;});}
 accept(dx,dy,now=typeof performance!=='undefined'?performance.now():0){
  const c=this.config,m=Math.hypot(dx,dy);if(!Number.isFinite(m)){this.dropped++;return false;}
  if(now-this.lockedAt<c.settleMs){this.dropped++;return false;}
  const avg=this.recent.length?this.recent.reduce((a,b)=>a+b,0)/this.recent.length:0;
  if(m>c.minSpike&&m>avg*c.ratio+c.slack){this.dropped++;return false;}
  this.recent.push(m);if(this.recent.length>c.history)this.recent.shift();this.accepted++;return true;
 }
}
