// TITAN-06 super-robot boss: tuning only, no scene state. Clip times are seconds of the baked clips in
// titan-06-starfox.glb (from RamonLinares/atlas-09: RocketPunch 3.5 s, ChestBeam 4 s, KneelFire 8 s,
// Backflip 3.6 s, Run 1.17 s, Sentinel 6 s). Event windows follow the source viewer's own effect timings.
export const TITAN=Object.freeze({
 health:16000,
 radius:5.2,
 spawn:{x:0,z:0},
 openingDelay:2.2,
 fade:.25,
 // Ground movement. The Run clip's stride (2 x 8.8 m per 1.17 s cycle) matches 15 m/s at timeScale 1.
 run:{speed:12,strideSpeed:15,turn:1.5,accel:9,footfalls:[.05,.63],stompRadius:5.5,stompPower:.8},
 turnIdle:1.7,
 // Authored gaits (titan-moves.js): walk when within runBeyond metres of the attack range, step-turn on the spot
 // beyond turnInPlace radians (idle) or turnFirst (before moving); Walk footfalls at its heel strikes.
 walk:{runBeyond:22,turn:1.1,turnInPlace:.4,turnStop:.08,turnFirst:1.2,footfalls:[.02,.82],stompPower:.55},
 retreat:{crowd:1.4,seconds:1.6,speed:.8},
 intro:{height:62,fall:1.35,holdAt:2.74,resume:2.78,ringPower:.6},
 // Rocket boots (Mission 4): a long braking burn down from the sky to a vertical landing; on death the boots run away and it flies, spinning, until it crashes.
 rocketBoots:{height:135,fall:3.6,landBurn:.9,jet:{length:7,size:4.6},haywire:{seconds:5.2,thrust:26,thrustGrow:34,gravity:15,maxSpeed:46,spin:6.5,up:16}},
 flinch:{stiffness:60,damping:11,per:140,max:2.2,cooldown:1.2},
 deathKneel:.8,
 recover:[1.3,2.1],
 approachSeconds:4.5,
 // Weak points (damage multipliers by hit part). Kneeling (buckle, overload, barrage) adds kneelBonus.
 parts:{armor:1,lens:2.5,lensCharging:3.5,head:1.6,legs:1,fist:1},kneelBonus:1.25,
 // Leg damage within the window drops the Titan to one knee: the head and lens come within reach.
 // Thresholds below are fractions of max health, so they scale with City Liberation's lower health.
 buckle:{fraction:.1,window:8,seconds:3.6,cooldown:12},
 rocketPunch:{
  range:[16,58],aimLock:.35,launchAt:1.125,holdAt:1.55,dockAt:2.4,
  speed:56,returnSpeed:46,homing:.55,maxRange:62,hover:.22,radius:2.6,power:2,knock:22,lift:8,
  fistFraction:.041,downSeconds:5,recallSpeed:24,
  ricochetRange:34,
  // Seeker fist: after launch it hunts its target for chaseSeconds, easing from launch speed to chaseSpeed and
  // steering at turnRate rad/s (a sharp sidestep near it still makes it overshoot). It smashes straight through
  // buildings, carving a tunnel (an impact of smashPower within smashRadius every smashInterval s; it glances off
  // indestructible landmarks and flies home), keeps minAltitude above the street (roofs do not lift it), re-hits a hero
  // at most every hitCooldown s (after an overshoot it flies straight on for `overshoot` s) and up to maxHits
  // times, then flies home. The Titan fights on meanwhile (not with the Knuckle Blaster, which is in the fist).
  chaseSeconds:9,chaseSpeed:30,turnRate:2.3,hitCooldown:1.8,overshoot:.45,maxHits:3,smashInterval:.09,smashRadius:4,smashPower:160,minAltitude:1.6
 },
 chestBeam:{
  range:[18,48],chargeEnd:1.28,beamStart:1.28,beamEnd:2.88,
  beamSeconds:2.1,overdriveSeconds:3.2,sweep:1.25,length:95,radius:1.8,
  power:1.5,tick:.3,knock:8,lift:3,pitchLag:.8,overloadFraction:.069,
  worldTick:.14,worldRadius:2.4
 },
 kneelFire:{
  range:[18,70],fireStart:2.4,fireEnd:5.8,interval:.48,overdriveInterval:.3,
  speed:85,radius:.5,blast:3.4,power:1,knock:9,lift:5,lead:.75,spread:.022,turn:.6,life:2.5,minRange:9,cone:.6
 },
 backflip:{
  crowdRange:12,crowdSeconds:2.2,cooldown:10,takeoffAt:.9,landAt:2.85,distance:20,
  takeoffRadius:10,takeoffPower:1.5,crushRadius:6.5,crushPower:3,
  ring:{speed:24,start:4,max:26,band:1.4,height:1.3,power:1.5,knock:14,lift:9}
 },
 overdrive:{at:.5,recoverScale:.6,speedScale:1.15,clipScale:1.12},
 staggerScale:.35,
 deathSeconds:3.2
});
