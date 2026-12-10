// Metres, kilograms, Newtons and simulation seconds.
export const COMBAT_DRONE = {
 mass: 720,
 centerOfMass: [0,-.22,0],
 hullHealth: 440,
 hullSize: [2.7,1.45,3.5],
 engineHealth: 105,
 engineSize: [1.46,.95,1.55],
 engines: [
  {id:'front-left', position:[-2.38,.08,1.62], spin:1},
  {id:'front-right',position:[2.38,.08,1.62], spin:-1},
  {id:'rear-left', position:[-2.38,.08,-1.62],spin:-1},
  {id:'rear-right',position:[2.38,.08,-1.62],spin:1}
 ],
 flight: {
  altitude: 16, maxThrust: 3200, failedThrust: .92, reactionArm: .58,
  linearDamping: .18, angularDamping: .32, altitudeGain: 2.4, climbDamping: 2.6,
  approachGain: .9, speedDamping: 1.65, maxSpeed: 5, maxAcceleration: 3.8,
  steeringResponseSeconds: .20, motorResponseSeconds: .10, motorVariation: .018,
  attitudeGain: 13, angularGain: 6.2, yawGain: 3.5, yawDamping: 2.2,
  patrolRadius: 8, patrolPeriod: 19, engagementSpacing: 18, aerialClimbFraction: .4,
  obstacleScanHeight: 72, yawReserve: .22
 },
 crash: {
  smokeAt: .64, debrisLifetime: 17, wreckLifetime: 23,
  scrapeSpeed: 1.5, crashSpeed: 3.4, explosionSpeed: 10.5,
  contactCooldown: .17, fragmentCount: 3
 },
 gun: {
  // Targeting: a yellow cone sweeps toward the target (sweepDegrees/s) until it covers it (coneDegrees half-angle), flashes red for
  // lockSeconds (still correcting at lockDegrees/s), then a short burst of high-velocity rounds that keeps correcting at firingDegrees/s.
  coneDegrees:4, targetPadding:.9, sweepDegrees:40, lockDegrees:30, lockSeconds:.55, sweepTimeout:6,
  fire: 4, cooldown: 1.5, firingDegrees:35, roundsPerSecond:12,
  speed:195, spreadDegrees:1.5, range:60, yawLimit:105, minDown:8, maxDown:78,
  damage:8, bulletRadius:.117, bulletVisualScale:2.6, bulletLifetime:.7, tracerEvery:3, projectileLimit:32
 }
};
