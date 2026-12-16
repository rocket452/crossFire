// Pyroclast: flying flame supervillain for Combat Testing. Tuning only; no scene state.
export const PYROCLAST=Object.freeze({
 health:6860,   // 30% less than the original 9800
 
 height:5.4,
 spawn:{x:0,y:14,z:-18},
 flight:{maxSpeed:13,acceleration:9,minAltitude:8,maxAltitude:15,meteorAltitude:20,orbitMin:20,orbitMax:30,retargetSeconds:3.2,bob:.35},
 cycle:['fireballs','tornadoes','fireballs','meteors'],
 pauseSeconds:2.2,
 openingDelay:2.5,
 fireballs:{windup:1.1,gather:{rate:55,radius:2.2,life:.5},count:3,interval:.42,speed:60,radius:2,blastRadius:6.5,power:1,buildingPower:6,life:5,lead:.6,homing:0,fuse:1.5,dropGravity:32,recover:.8},
 tornadoes:{windup:2.1,count:4,formSpeed:15,wallDistance:12,wallDistanceEnd:7,wallSpacing:8,wallBehind:15,speed:6.5,turn:1.6,radius:4.6,height:24,spawnRadius:14,life:15,redirectSeconds:2,chaseChance:.8,hitInterval:.5,buildingPower:1.6,buildingInterval:.75,lift:9,recover:.6},
 meteors:{windup:1.3,count:16,spawnSeconds:3.4,telegraph:1.7,fall:.85,aimSpread:3,radius:4,startHeight:70,recover:1,riftHeight:58,riftRadius:16,buildingPower:8,
  pumpPeriod:.42,pumpApexLag:.055,gatherSeconds:3.5,slamSeconds:.3,
  // Fist-pump volley, then both hands rise and gather before the arms come down on the oversized finale (double the old size).
  finale:{shockwave:{speed:14.3,startRadius:10,maxRadius:80,thickness:2,height:1.5,power:1.4,knock:16,lift:11,streetTolerance:3},radius:22.5,fall:1.69,scale:7.2,power:2,trackSpeed:7.7,lockSeconds:.3,buildingPower:400,
   fire:{radius:9,power:.35,interval:.5,knock:3,lift:3,sparks:5,puffChance:.35}}},   // fire left at the impact: lasts until the mission ends
 stunScale:.5,
 overheat:{seconds:4,descendSpeed:14,smokeRate:16},   // after the final meteor: sinks near the ground, stunned and smoking
 // A hit makes him flinch and flash red at most once per flinchCooldown seconds; a Thunder Punch at or above minCharge (0..1)
 // knocks him into a ragdoll tumble for about `seconds` (gravity in m/s^2).
 flinchCooldown:1.4,ragdoll:{minCharge:.75,seconds:1.8,gravity:26},

 deathSeconds:2.4
});
