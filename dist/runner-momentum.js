// Volt's momentum: running in a straight line builds speed (and a faster charge rate); turning, stopping, jumping,
// attacking or being hit bleeds it away. level is 0..1, shown on screen as a light blur and streaking speed lines.
export const VOLT_MOMENTUM=Object.freeze({
 buildSeconds:2.2,   // straight running time to reach full momentum
 decaySeconds:1.3,    // time to lose it all once the run is broken
 maxSpeedScale:1.75, // run speed at full momentum (x base 14 -> ~24.5, still below the 46 boost)
 maxEarnScale:2,     // charge per metre at full momentum
 turnLimit:2.4,      // rad/s of heading change that still counts as straight
 minStrafe:.5,
 surgeLevel:.75,    // momentum at which Volt is surging: the charge bar glows and charge builds faster still
 surgeEarnBonus:1.5, // extra charge multiplier while surging (on top of earnScale, so ~3x at full momentum)
 fxStart:.04         // level where the screen effect begins to show
});
export class VoltMomentum {
 level=0;straightFor=0;
 reset(){this.level=0;this.straightFor=0;}
 get speedScale(){return 1+(VOLT_MOMENTUM.maxSpeedScale-1)*this.level;}
 get surging(){return this.level>=VOLT_MOMENTUM.surgeLevel;}
 get earnScale(){return (1+(VOLT_MOMENTUM.maxEarnScale-1)*this.level)*(this.surging?VOLT_MOMENTUM.surgeEarnBonus:1);}
 get fx(){return Math.max(0,Math.min(1,(this.level-VOLT_MOMENTUM.fxStart)/(1-VOLT_MOMENTUM.fxStart)));}
 // straight: forward input, no sideways input, on the ground, not attacking/dashing/stunned, heading steady, actually moving.
 update(dt,{forward=0,strafe=0,grounded=true,allowed=true,yaw=0,speed=0,base=14,hit=false}={}){
  if(!(dt>0))return this.level;
  const turn=this.lastYaw==null?0:Math.abs(Math.atan2(Math.sin(yaw-this.lastYaw),Math.cos(yaw-this.lastYaw)))/dt;this.lastYaw=yaw;
  if(hit||!allowed){this.level=0;this.straightFor=0;return 0;}
  const straight=forward>.5&&Math.abs(strafe)<VOLT_MOMENTUM.minStrafe&&grounded&&turn<VOLT_MOMENTUM.turnLimit&&speed>base*.7*Math.min(1.4,this.speedScale);
  if(straight){this.straightFor+=dt;this.level=Math.min(1,this.level+dt/VOLT_MOMENTUM.buildSeconds);}
  else{this.straightFor=0;this.level=Math.max(0,this.level-dt/VOLT_MOMENTUM.decaySeconds);}
  return this.level;
 }
 diagnostics(){return{level:this.level,surging:this.surging,speedScale:this.speedScale,earnScale:this.earnScale,fx:this.fx,straightFor:this.straightFor};}
}
