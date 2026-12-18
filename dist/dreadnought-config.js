// DREADNOUGHT battleship boss: tuning only, no scene state. The hull is Quaternius' "Imperial" capital ship
// (Ultimate Spaceships pack, CC0), 18.5 m long in the source; `scale` makes it a 59 m battleship.
// Lengths are metres in the world unless noted; hull hardpoints (dreadnought-model.js) are in source units.
// Hero damage is a power multiplier like TITAN-06's (City Liberation scales it with heroPowerScale).
export const DREADNOUGHT=Object.freeze({
 health:9800,
 scale:3.2,
 // Hover: the keel stays `clearance` metres above the tallest roof under the hull and never below `cruise`
 // (hull centre height above the street). It drops to `deploy` to launch drones (the hangar comes within reach).
 skipChance:.3,cruise:46,clearance:5,deploy:31,bob:.7,
 // Station keeping: it holds `standoff` metres (horizontal) from its target, bow on, inside the arena bounds.
 // Heavy flight (revision 505): thrust and braking capped at `accel` m/s2, turn rate building up at `turnAccel`
 // rad/s2 to at most `turn` rad/s, climbs at up to `climb` m/s with `climbAccel` m/s2. It looks `lookAhead` seconds
 // along its path for roofs to clear (climbing early), but steers round towers more than `climbOver` m above its cruise
 // height, and away from any building within `avoidRange` m of the hull that it could not clear at its present height.
 move:{standoff:30,speed:6,accel:.6,climb:1.4,climbAccel:.18,turn:.063,turnAccel:.0196,bank:.26,pitch:.05,boundsMargin:22,lookAhead:12,avoidRange:14,climbOver:10},
 // Arrival: it descends from `height` metres above its cruise altitude over `seconds` (eased), lift thrusters
 // blazing, with a downwash shock when it settles.
 intro:{height:190,seconds:8.5,downwashPower:.5,downwashRadius:22},
 openingDelay:2.5,
 // Below `at` of max health the hull smokes and shows damage. Thunder Punch: a full charge (`full` damage) removes `fraction` of max health, so two kill.
 damageState:{at:.5},punch:{full:1500,fraction:.51},
 // Weak points: damage multiplier by hit part. The hangar only takes hits while open; hitting the keel cannon
 // while it charges builds an overload (a fraction of max health) that blows the shot and stuns the ship.
 parts:{vls:1.35,hull:.55,prow:.55,bridge:1.4,engine:1.25,turret:1.35,gatling:1.35,cannon:1,cannonCharging:2.6,hangar:2.2},
 // Four ventral turrets fire as one battery that keeps running through every other attack (cannon, missiles, drones):
 // one photon torpedo (a fast glowing orb with a large blast; `life` keeps its reach near `range`) every `spacing` s
 // (`overdriveSpacing` at battle stations), the turrets taking turns, so the shots are evenly spaced, never bunched.
 // `lead` aims ahead of a moving target. Each turret has its own health; a destroyed turret stays silent until reset.
 // Revision 522: spacing 2.6 s (was ~1.25 s with clumps), range 150 m to match the cannon so it fires while standing off.
 turrets:{health:250,range:150,burst:1,gap:.2,spacing:2.6,overdriveSpacing:1.9,jitter:.3,speed:52,radius:.9,
  power:.9,blastPower:.6,blast:7,worldRadius:5,knock:14,lift:7,lead:.75,spread:.008,turnRate:1.6,pitchMin:-.05,pitchMax:1.45,life:3.2,firstDelay:2},
 // Heroes can land and walk on the upper hull (source units: x, top y, z, width, length). The slabs overlap so the
 // whole spine is continuous from the nose to the stern, and neighbouring tops differ by less than a step (0.46 m)
 // except the raised bridge block, which is a wall to jump onto. Traced from the hull's real top surface.
 deck:{slabs:[
  [0,1.25,6.6,5.4,7.6],      // foredeck (nose to the bridge)
  [0,1.33,2,4.8,1.8],        // bridge apron
  [0,1.83,-.3,2.4,2.8],      // raised bridge block
  [-1.85,1.25,-.3,1.3,3.2],[1.85,1.25,-.3,1.3,3.2], // walkways either side of the bridge
  [0,1.2,-2.2,5,1.2],        // aft of the bridge
  [0,1.15,-4.7,7.4,4.2]      // rear deck (the gatling stands here)
 ],thickness:.8},
 // One rear dorsal gatling only engages heroes on the back half of the deck (hull-local z below `rearZ`) or up to
 // `above` m over it (within `range`): its barrels wind up slowly over `spin` s (whining faster and faster), then it
 // hoses the deck for `fire` s at `rate` rounds a second and cools down. Each round knocks the hero outward, off the
 // ship. The gun has its own health.
 gatlings:{health:250,range:48,above:30,rearZ:1.2,spin:1.1,spinRate:32,fire:2.2,cooldown:1.4,rate:12,speed:120,spread:.045,power:.4,knock:16,lift:5,radius:.22,life:.6,turnRate:6.4,pitchMin:-.4,pitchMax:1.35},
 // Main attacks, one at a time, chosen in turn after `rest` seconds.
 rest:[3.2,5],overdriveRest:[2,3.2],
 // Dorsal VLS: hatches open, a ripple of micro-missiles climbs, then dives on marked points around the target.
 missiles:{deckSpread:4.5,count:6,overdriveCount:10,openSeconds:.7,gap:.14,climb:14,climbSeconds:.7,flight:2.375,spread:9,lead:.6,
  radius:4.6,power:2.6,knock:12,lift:7,worldRadius:3.6,closeSeconds:.9,speed:32},
 // Keel ion cannon: the ship turns bow-on, the barrel tracks down onto the target and charges with a sight
 // line; the beam then sweeps after the target at `sweepSpeed` m/s for `fire` s, burning a path through buildings.
 // Revision 522: tracks faster (7.5 -> 13 m/s, battle stations 10 -> 17) and fires longer (2.8 -> 4.6 s, 4 -> 6.4).
 cannon:{maxYaw:.5,charge:2.3,fire:4.6,overdriveFire:6.4,sweepSpeed:13,overdriveSweep:17,radius:2.8,power:1.5,tick:.3,
  knock:9,lift:4,beamRadius:2.4,worldTick:.15,worldRadius:3.4,overloadFraction:.06,stun:3.2,pitchMax:1.2,range:150},
 // Hangar: the ship drops to `deploy`, opens the bay and launches up to `perLaunch` drones (never more than
 // `cap` alive), which fly down to the target. The bay then closes and the ship climbs back.
 drones:{cap:3,overdriveCap:4,perLaunch:2,descend:22,open:1,gap:1.1,close:1,ingressAltitude:16,launchSpeed:7,cooldown:14,firstDelay:9},
 // Each main weapon system has its own health and can be destroyed (a dead system never fires again until reset): the keel ion
 // cannon, each dorsal VLS block (the ripple needs at least one) and the hangar (hittable while open; no more drones).
 systems:{cannon:250,vls:250,hangar:1200},
 overdrive:{at:.4},
 // Death: chain explosions while it noses over and falls, a crash blast where it lands, then it settles and sinks.
 death:{debris:{count:18,size:[2,6],speed:[7,20],life:4.5,sink:3},seconds:3.6,splitAt:1.5,keel:-1.75,fallAccel:9,crashRadius:16,crashPower:3,sinkAfter:7,sinkSeconds:5}
});
