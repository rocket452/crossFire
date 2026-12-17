import {RunnerMotion,terrainHeight} from './runner-motion.js?v=feedback1';
import {sfx} from './sfx.js?v=legion-1';
// Air steering response is 40% lower, retaining more takeoff momentum during turns.
// Jump height scales with launch speed squared: sqrt(0.7) lowers only the first jump by 30%.
export const NINJA=Object.freeze({runSpeed:32.2,airSpeed:32.2,airAcceleration:3,airDrag:.15,wallPushSpeed:12.6,wallJumpSpeed:40,jumpSpeed:34*Math.sqrt(.7),doubleJumpSpeed:30,gravity:32,fallGravity:44,terminalSpeed:52,coyoteSeconds:.1,jumpBufferSeconds:.15,dashRange:48,dashSpeed:128.8,dashCooldown:6,dashDamage:320,slowFallSeconds:3,slowFallSpeedScale:.5,shurikenDamage:55,throwInterval:.22,shurikenSpeed:59.5,shurikenScale:2,shurikenRadius:.24,shurikenRange:127.5,maxProjectiles:36});
const normalize=v=>{const n=Math.hypot(v.x,v.y,v.z);return n>1e-6?{x:v.x/n,y:v.y/n,z:v.z/n}:null;};
// Uses the same swept walls, roofs, terrain and overlap recovery as Volt, without wall running.
export class NinjaMotion {
 constructor({sweep=()=>null,onHit=()=>({killed:false}),onDashEnd=()=>{},hasExtraAirJump=()=>false}={}){Object.assign(this,{sweep,onHit,onDashEnd,hasExtraAirJump});this.body=new RunnerMotion({runSpeed:NINJA.runSpeed,boostSpeed:NINJA.runSpeed,wallRun:false});this.reset();}
 get position(){return this.body.position;}get velocity(){return this.body.velocity;}get mode(){return this.body.mode;}get active(){return this.dash!==null;}
 get maxAirJumps(){return this.hasExtraAirJump()?2:1;}
 get airJumpsRemaining(){return Math.max(0,this.maxAirJumps-Math.max(0,this.jumps-1));}
 reset(){this.body.reset({x:0,y:.08,z:27});this.jumps=0;this.jumpCount=0;this.doubleJumps=0;this.dash=null;this.fallingCut=null;this.backstabDashReady=false;this.cooldown=0;this.dashCharges=undefined;this.dashTimer=0;this.dashGap=0;this.slowFall=0;this.dashes=0;this.resets=0;this.jumpRequested=false;this.jumpBuffer=0;this.coyote=0;this.airAge=0;this.lastResult=null;this.wallJumps=0;this.wallKick=0;this.wallJumpLock=0;this.wallNormal=null;}
 // Stocked Strike (Shadow Strike variant): up to `charges` stored dashes, one regained every `recharge` seconds.
 stockedDash(){const L=this.liberation?.loadout;if(!L||!L.is('shadow-strike','dash-charges'))return null;const P=(k,d)=>L.param('shadow-strike',k,d);const s={max:P('charges',3),recharge:P('recharge',6),gap:P('gap',.4)};if(this.dashCharges===undefined)this.dashCharges=s.max;return s;}
 stepDashStock(dt){const s=this.stockedDash();if(!s){this.dashCharges=undefined;return;}this.dashGap=Math.max(0,(this.dashGap||0)-dt);
  if(this.dashCharges<s.max){this.dashTimer=(this.dashTimer||0)+dt;if(this.dashTimer>=s.recharge){this.dashCharges=Math.min(s.max,this.dashCharges+1);this.dashTimer=0;}}else this.dashTimer=0;
  this.cooldown=this.dashCharges>=1?this.dashGap:Math.max(this.dashGap,s.recharge-this.dashTimer);}
 jump(){this.jumpRequested=true;}
 startDash(target){
  if(this.dash||this.cooldown>1e-8)return false;
  const stock=this.stockedDash();if(stock&&this.dashCharges<1-1e-8)return false;
  const p=this.position;
  let direction=normalize({x:target.x-p.x,y:target.y-(p.y+1.2),z:target.z-p.z});
  const grounded=this.mode==='ground'&&(direction?.y??0)<=.025;
  if(grounded){
   direction=normalize({x:target.x-p.x,y:0,z:target.z-p.z})
    ||{x:Math.sin(this.body.yaw),y:0,z:Math.cos(this.body.yaw)};
  }
  if(!direction)return false;
  sfx.play('kageDash',{at:p,volume:1,priority:true});
  this.liberation?.dashStart(p);this.fallingCut=null;this.dash={direction,grounded,remaining:NINJA.dashRange,origin:{...p},hitUnits:new Set()};this.cooldown=this.backstabDashReady?0:NINJA.dashCooldown+(this.liberation?.loadout?.param('shadow-strike','cooldown',0)||0);
  if(stock){this.dashCharges=Math.max(0,this.dashCharges-1);this.dashGap=stock.gap;this.cooldown=stock.gap;}
  this.backstabDashReady=false;
  this.slowFall=0;this.jumpBuffer=this.coyote=0;this.dashes++;if(!grounded){this.body.support=null;this.body.departedSupportY=null;this.body.mode='air';}return true;
 }
 wallJump(sections){
  if(this.mode!=='air'||this.wallJumpLock>0)return false;
  const p=this.position,from={x:p.x,y:p.y+1.2,z:p.z};let best=null;
  const nearby=sections.querySegment?sections.querySegment(from,from,1.67):sections;
  this.body.near=nearby.filter(c=>!c.hidden&&!c.collisionDisabled&&c.state==='intact'&&c.building&&(c.type==='wall'||c.type==='column'));
  for(let i=0;i<8;i++){const a=i*Math.PI/4,hit=this.body.trace(from,{x:p.x+Math.sin(a)*1.55,y:from.y,z:p.z+Math.cos(a)*1.55},.12);if(hit&&Math.abs(hit.normal.y)<.25&&(!best||hit.t<best.t))best=hit;}
  if(!best)return false;
  this.wallNormal={...best.normal};this.body.mode='air';this.body.support=null;this.body.normal={x:0,y:1,z:0};this.body.velocity={x:best.normal.x*NINJA.wallPushSpeed,y:NINJA.wallJumpSpeed,z:best.normal.z*NINJA.wallPushSpeed};this.jumps=Math.max(1,this.jumps);this.jumpCount++;this.wallJumps++;this.wallKick=.22;this.wallJumpLock=.35;this.airAge=0;return true;
 }
 finishDash(){if(!this.dash)return;const groundDash=this.dash.grounded;this.dash=null;this.slowFall=this.mode==='air'?NINJA.slowFallSeconds:0;this.body.velocity={x:0,y:groundDash&&this.mode==='air'?Math.min(0,this.velocity.y)*NINJA.slowFallSpeedScale:0,z:0};this.liberation?.dashEnd(this.position);this.onDashEnd({...this.position});}
 applyDashHit(hit){const key=hit.unit||hit.missile;if(key&&this.dash?.hitUnits.has(key))return;if(key)this.dash?.hitUnits.add(key);this.lastResult=this.onHit(hit)||{};if(this.lastResult.killed&&(this.liberation?.dashReset?.(hit)??true)){this.cooldown=0;this.resets++;}}
 applyDashContacts(sweep,fraction){for(const hit of sweep?.contacts||[])if(hit.t<=fraction+1e-8)this.applyDashHit(hit);}
 stepGroundDash(dt,sections){
  // Keep real floor/roof support, step handling and gravity. Short sweeps also catch
  // enemies at dash speed without treating the walkable floor as an attack hit.
  const dashSpeed=NINJA.dashSpeed,steps=Math.ceil(dt/Math.min(.008,.5/dashSpeed)),h=dt/steps;
  for(let i=0;i<steps&&this.active;i++){
   const d=this.dash.direction,from={...this.position},length=Math.min(this.dash.remaining,dashSpeed*h),to={x:from.x+d.x*length,y:from.y,z:from.z+d.z*length},sweep=this.sweep(from,to,true),hit=sweep?.blocking===false?null:sweep,fraction=hit?Math.max(0,hit.t-.025/Math.max(length,.001)):1,travel=length*fraction;
   this.body.yaw=Math.atan2(d.x,d.z);this.body.runSpeed=this.body.boostSpeed=NINJA.dashSpeed;this.velocity.x=d.x*dashSpeed;this.velocity.z=d.z*dashSpeed;
   if(travel>0)this.body.step({forward:1,player:true,gravityScale:NINJA.gravity/25,fallGravityScale:NINJA.fallGravity/25,fallSpeed:NINJA.terminalSpeed},travel/dashSpeed,sections);
   this.dash.remaining-=length;const moved=(this.position.x-from.x)*d.x+(this.position.z-from.z)*d.z;
   this.applyDashContacts(sweep,Math.min(1,Math.max(0,moved/Math.max(length,1e-8))));
   if(this.mode==='ground')this.jumps=0;else if(this.jumps===0)this.jumps=1;
   if(hit){this.applyDashHit(hit);this.finishDash();}
   else if(this.dash.remaining<=1e-6||moved<travel-1e-4)this.finishDash();
  }
 }
 startFallingCut(direction,config,strike){
  this.fallingCut={direction:{...direction},remaining:config.range,config,strike};
  this.slowFall=this.wallKick=this.jumpBuffer=this.body.jumpBuffer=0;
 }
 stepFallingCut(dt,sections){
  const cut=this.fallingCut,{direction,config}=cut;
  const travel=Math.min(cut.remaining,dt*config.speed),from={...this.position};
  this.body.velocity={x:direction.x*config.speed,y:direction.y*config.speed,z:direction.z*config.speed};
  this.body.step({player:true,airDrag:0,gravityScale:0},travel/config.speed,sections);
  if(this.mode==='ground')this.jumps=0;
  cut.remaining-=travel;
  const connected=cut.strike(from,this.position);
  if(connected){
   this.body.mode='air';this.body.support=null;
   this.body.velocity={x:0,y:Math.sqrt(2*NINJA.gravity*config.reboundHeight),z:0};
   this.airAge=0;this.fallingCut=null;this.liberation?.rebound();
  }else if(cut.remaining<1e-6||this.mode==='ground'||this.body.speed<config.speed*.95){
   this.velocity.x=this.velocity.z=0;this.fallingCut=null;
  }
 }
 step(input,dt,sections=[]){
  if(!(dt>0))return;dt=Math.min(dt,.15);this.cooldown=Math.max(0,this.cooldown-dt);this.stepDashStock(dt);this.wallJumpLock=Math.max(0,this.wallJumpLock-dt);
  if(this.fallingCut){this.jumpRequested=false;this.stepFallingCut(dt,sections);return;}
  if(this.active){
   if(this.dash.grounded){this.stepGroundDash(dt,sections);this.jumpRequested=false;return;}
   const dashSpeed=NINJA.dashSpeed,d=this.dash.direction,p=this.position,start={...p},length=Math.min(this.dash.remaining,dashSpeed*dt),to={x:p.x+d.x*length,y:p.y+d.y*length,z:p.z+d.z*length},sweep=this.sweep(p,to),hit=sweep?.blocking===false?null:sweep,t=hit?Math.max(0,hit.t-.025/Math.max(length,.001)):1;
   p.x+=(to.x-p.x)*t;p.y+=(to.y-p.y)*t;p.z+=(to.z-p.z)*t;const bounds=this.body.bounds;p.x=Math.max(bounds.minX,Math.min(bounds.maxX,p.x));p.z=Math.max(bounds.minZ,Math.min(bounds.maxZ,p.z));
   this.body.velocity={x:d.x*dashSpeed,y:d.y*dashSpeed,z:d.z*dashSpeed};this.body.speed=length*t/dt;this.dash.remaining-=length;this.applyDashContacts(sweep,Math.min(1,Math.max(0,((p.x-start.x)*d.x+(p.y-start.y)*d.y+(p.z-start.z)*d.z)/Math.max(length,1e-8))));
   if(hit){this.applyDashHit(hit);this.finishDash();}
   else if(this.dash.remaining<=1e-6||p.y<=terrainHeight(p.x,p.z))this.finishDash();
   if(p.y<=terrainHeight(p.x,p.z)){p.y=terrainHeight(p.x,p.z);this.body.mode='ground';this.jumps=0;this.slowFall=0;}
   this.jumpRequested=false;return;
  }
  // Keep a short ledge grace window and retain an early jump press through touchdown.
  const wasGround=this.mode==='ground';this.airAge=wasGround?0:this.airAge+dt;this.coyote=wasGround?NINJA.coyoteSeconds:Math.max(0,this.coyote-dt);if(wasGround)this.jumps=0;else if(this.jumps===0&&this.coyote<=0)this.jumps=1;
  if(this.jumpRequested)this.jumpBuffer=NINJA.jumpBufferSeconds;
  if(this.jumpBuffer>0&&this.wallJump(sections)){this.jumpBuffer=this.coyote=0;}
  if(this.jumpBuffer>0&&this.jumps<1+this.maxAirJumps){const second=this.jumps>0;this.body.velocity.y=second?NINJA.doubleJumpSpeed:NINJA.jumpSpeed;this.body.mode='air';this.body.normal={x:0,y:1,z:0};this.body.support=null;this.body.departedSupportY=null;this.body.jumpBuffer=this.body.coyote=this.jumpBuffer=this.coyote=0;this.jumps++;this.jumpCount++;if(second)this.doubleJumps++;this.airAge=0;}
  this.jumpRequested=false;
  this.body.runSpeed=this.body.boostSpeed=(this.mode==='air'?NINJA.airSpeed:NINJA.runSpeed)*(this.speedScale??1);
  if(this.wallKick>0){this.wallKick=Math.max(0,this.wallKick-dt);this.body.yaw=Math.atan2(this.wallNormal.x,this.wallNormal.z);input={forward:NINJA.wallPushSpeed/NINJA.airSpeed,strafe:0};}
  const motion={...input,player:true,jump:false,airAcceleration:NINJA.airAcceleration,airDrag:NINJA.airDrag,
   gravityScale:NINJA.gravity/25,fallGravityScale:NINJA.fallGravity/25,fallSpeed:NINJA.terminalSpeed};
  const slowedTime=Math.min(this.slowFall,dt);
  if(slowedTime>0)this.body.step({...motion,descentScale:NINJA.slowFallSpeedScale},slowedTime,sections);
  if(dt>slowedTime)this.body.step(motion,dt-slowedTime,sections);
  this.slowFall=Math.max(0,this.slowFall-dt);
  this.jumpBuffer=Math.max(0,this.jumpBuffer-dt);
  if(this.mode==='ground'){this.jumps=0;this.slowFall=0;}
 }
 diagnostics(){return{...this.body.diagnostics(),jumpBuffer:this.jumpBuffer,coyote:this.coyote,airAge:this.airAge,wallJumps:this.wallJumps,wallKick:this.wallKick,jumpsUsed:this.jumps,jumpsRemaining:Math.max(0,1+this.maxAirJumps-this.jumps),airJumpsRemaining:this.airJumpsRemaining,jumpCount:this.jumpCount,doubleJumps:this.doubleJumps,dashing:this.active,dashCooldown:this.cooldown,slowFall:this.slowFall,dashes:this.dashes,killResets:this.resets,dash:this.dash?{direction:{...this.dash.direction},grounded:this.dash.grounded,remaining:this.dash.remaining}:null,config:{...NINJA}};}
}
