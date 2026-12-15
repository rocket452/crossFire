// Skitter: fast four-legged robo-crawler melee hunter (procedural model in skitter-model.js). It chases on foot,
// climbs building walls to reach heroes on rooftops (or to go over a building in its way), leaps off roof
// edges after them and attacks with its claws. Simulation seconds, metres and damage; tuning only.
export const SKITTER=Object.freeze({
 span:5.2,                 // leg span of the model, metres
 health:500,headMultiplier:1.5, // survives Kage's 480-damage headshot dash with 20 health remaining
 heroRange:95,
 speed:9.5,roofSpeed:8.5,climbSpeed:7,lateralClimb:3,turnRate:7,
 bodyRadius:1.15,separation:3.4,
 climb:{reach:1.1,mantle:.38,edgeMargin:1.1,heroAbove:2.6,roofTolerance:2.2},
 // Leaps (off roof edges, over gaps, onto the hero's roof) and the pounce share the flight: time = distance / speed,
 // clamped to [minTime, maxTime]. Revision 503 doubled both leap speeds and reaches (17 -> 34 m/s, 30 -> 60 m;
 // pounce 18 -> 36 m/s, 13 -> 26 m) and halved minTime so short hops are twice as quick too.
 leap:{speed:34,minTime:.225,maxTime:1.35,arc:.14,arcMin:2.2,edgeReach:1.4,maxDistance:60},
 strike:{range:3.3,hit:3.9,cone:.3,windup:.4,active:.14,recover:.5,cooldown:.75,damage:16,knock:6,lift:2.5,lunge:1.1},
 pounce:{min:6.5,max:26,windup:.55,height:3,speed:36,radius:2.3,damage:22,knock:9,lift:3.5,recover:.6,cooldown:3.4,lead:.55},
 firstStrike:.6,
 // Trot (metres of stride, seconds; liftBase/liftPerSpeed/settle are fractions of span).
 gait:{strideBase:1,stridePerSpeed:.3,strideMax:3.4,periodMin:.32,periodMax:.9,dutyWalk:.6,dutyRun:.5,runSpeed:8,liftBase:.05,liftPerSpeed:.006,liftMax:.11,bob:.08,roll:.05,settle:.06},
 stunScale:1,flinch:.16,flinchCooldown:.9,
 // Death: it hops and rolls onto its back (flip s), rocks to rest, its legs spasm for `twitch` s (fading), smoke
 // starts rising from it at `smokeAt` s, and the corpse lies until `lie` s, then sinks away over `sink` s.
 // `back`: root height that rests its back on the street when flipped; `hop`: launch speed (m/s) off the ground.
 death:{hop:5.5,flip:.5,back:1.62,rock:.32,twitch:3,smokeAt:1.1,lie:6.5,sink:1.4,smokeSize:[2.8,1.2,2.8]},
 dying:.5,fade:7.4
});
