// City Liberation Loadout: the data that defines every hero's build options. The loadout screen, the persistent
// store, the mastery tracker and the combat layer all read this catalog; nothing here is UI state.
// A build is 2 basic abilities + 1 ultimate + 1 variant per selected ability + 2 passives.
// Variant unlocks: index 0 is free, index 1 and 2 unlock at the ability's mastery thresholds.
// Passive unlocks: `unlock` names a persistent per-hero mission stat and the count needed (null = available at start).
export const LOADOUT_SLOTS=Object.freeze({basics:2,ultimates:1,passives:2});
export const MASTERY_TIERS=Object.freeze({basic:[0,350,1000],ultimate:[0,250,700]});
// Mission stats tracked per hero (see loadout-store.js), with the wording the UI uses for unlock requirements.
export const STATS=Object.freeze({
 kills:{label:'enemies defeated'},miniBosses:{label:'mini-bosses defeated'},districts:{label:'districts liberated'},
 deployments:{label:'missions deployed'},wins:{label:'cities liberated'}
});

export const HEROES=Object.freeze({
 volt:{id:'volt',name:'Volt Rush',role:'Speedster · electric burst',
  description:'A high-tempo speedster who stores the city in his legs and spends it as lightning.',
  identity:'Move to build charge, pick your moment, unleash electricity, reposition, repeat. Volt rewards momentum, timing and target selection; standing still starves him.',
  resource:'Charge (0–100) builds while he runs on a surface. Every attack spends or drains it. No passive regeneration.',
  movement:'Fastest hero on the ground: boost, wall running and long jumps. Fragile when caught still.',
  mastery:'Each ability earns mastery from the damage it really deals, its takedowns and multi-target hits. Unequipped abilities earn a share at mission end.',
  color:'#77e4ff'},
 ninja:{id:'ninja',name:'Kage',role:'Precision ninja · aerial assassin',
  description:'A shadow ninja who strikes from above and vanishes before the return fire lands.',
  identity:'Get high, pick the target, land a precise attack, use movement or a takedown to reposition, chain into the next. Powerful when played well, never an auto-kill teleporter.',
  resource:'No energy: every ability runs on its own cooldown. Kills and clean hits feed his tempo.',
  movement:'Double jump, wall jumps and long air time. The most vertical hero; weak on open ground.',
  mastery:'Each ability earns mastery from the damage it really deals, its takedowns and multi-target hits. Unequipped abilities earn a share at mission end.',
  color:'#ad88ff'},
 lux:{id:'lux',name:'Luxmancer',role:'Solar artillery',
  description:'A long-range solar caster with the heaviest firepower and the slowest feet.',
  identity:'Take a strong position, spend solar energy on devastating attacks, notice the tank running low, commit to a vulnerable recharge, return to the fight.',
  resource:'Solar energy (0–100). Every cast spends it. Solar Communion (hold R on solid ground) recharges it while she stands still and cannot attack.',
  movement:'Slow on foot with a short sprint. Solar Blink jumps to rooftops and back.',
  mastery:'Each ability earns mastery from the damage it really deals, its takedowns and multi-target hits. Unequipped abilities earn a share at mission end.',
  color:'#ffcf55'}
});

const v=(id,name,summary,change,params={})=>({id,name,summary,change,params});
// kinds: the damage kinds an ability reports, used for mastery and for passives that react to "an attack".
export const ABILITIES=Object.freeze([
 // ------------------------------------------------------------------ Volt
 {id:'lightning-beam',hero:'volt',slot:'basic',name:'Lightning Beam',keys:'Hold left click or F',touch:'Hold Fire',
  cost:'Drains 17.5 charge per second',cooldown:'None',kinds:['electric'],
  description:'A sustained electrical beam to 55 m. Damage follows the charge it drains.',
  mechanics:['Hold to keep the beam on target','Drains charge while firing; stops at 0','Charges Ball Lightning orbs it touches'],
  variants:[
   v('focused-conduction','Focused Conduction','The classic concentrated beam.','Reliable damage on whatever you can keep the beam on. Rewards tracking.'),
   v('chain-conduction','Chain Conduction','The beam forks to nearby enemies.','Each beam tick also arcs to up to 2 other enemies within 10 m of the target, for 40% and then 20% of the tick. Never loops back. Best into packed enemies.',{jumps:2,radius:10,falloff:[.4,.2]}),
   v('voltage-break','Voltage Break','Build overload on one target, then let go.','Holding the beam on one enemy builds up to 15 Overload in 1.5 s (beam damage 85% meanwhile). Releasing or switching with 10+ Overload bursts it: 25 damage per stack on the target and half that to enemies within 6 m. Drop contact for 0.4 s before 10 and it fizzles.',{tick:.1,max:15,threshold:10,perStack:25,radius:6,damage:.85,grace:.4})
  ]},
 {id:'welding-beam',hero:'volt',slot:'basic',name:'Welding Beam',keys:'Hold R',touch:'Hold Weld',
  cost:'Drains 25 charge per second',cooldown:'None',kinds:['welding'],
  description:'A 6 m arc welder: 600 damage per second and a short stun on contact.',
  mechanics:['Close range only (6 m)','Brief stun on each contact','High risk, high reward'],
  variants:[
   v('arc-welder','Arc Welder','The current close-range torch.','Huge damage and stun as long as you dare stay within 6 m.'),
   v('thermal-breach','Thermal Breach','Heat the target until it breaks.','Sustained contact builds Heat (weld damage 85%). At 900 Heat the target is Breached for 3 s: it takes 30% more damage from all of Volt\'s attacks, and ordinary enemies stagger for 0.5 s.',{heat:900,breach:3,bonus:.3,stagger:.5,damage:.85}),
   v('conductive-weld','Conductive Weld','Charge one target, discharge it from another.','Weld hits Charge the target for 5 s (weld damage 90%). Welding a different enemy while one is Charged discharges the first: 240 damage within 7 m of it. Rewards moving between targets.',{seconds:5,discharge:240,radius:7,damage:.9})
  ]},
 {id:'ball-lightning',hero:'volt',slot:'basic',name:'Ball Lightning',keys:'V',touch:'Ball Lightning',
  cost:'66.7 charge',cooldown:'16 s',kinds:['ball-lightning'],
  description:'Casts a lightning orb (1 s) that zaps up to 3 enemies within 32 m. Beam it to recharge it.',
  mechanics:['1 s cast, then the orb lives up to 20 s','Each zap: 65 damage, 6 orb energy','Lightning Beam refills it'],
  variants:[
   v('storm-orb','Storm Orb','The orb drifts out and parks.','The existing orb: travels along your aim, parks, and zaps whatever comes within 32 m.'),
   v('mobile-storm','Mobile Storm','The orb rides along with you.','The orb flies to Volt and follows 6 m behind his shoulder, zapping within 22 m. Following costs it 4 energy per second, so keep it topped up or keep it short.',{follow:6,range:22,drain:4}),
   v('static-trap','Static Trap','Plant it where they will walk.','The orb is placed at the aim point (up to 40 m) and stays there 10 s. It only reaches 14 m, but zaps every 0.25 s for 90, and enemies that stay inside over 2 s take 50% more. Each zap costs it 5 energy.',{range:14,interval:.25,damage:90,linger:2,bonus:.5,life:10,cost:5,place:40})
  ]},
 {id:'circuit-breaker',hero:'volt',slot:'basic',name:'Circuit Breaker',keys:'E',touch:'Tap Circuit',
  cost:'12 charge',cooldown:'None',kinds:['circuit-breaker'],
  description:'Three quick bolts (55 each) that mark a robot for 4 s on the side you hit it from.',
  mechanics:['Flank to the blue side and hit it again to detonate for triple damage','Cheap and spammable','Marks one robot at a time per shot'],
  variants:[
   v('circuit-breaker','Circuit Breaker','Mark, flank, detonate.','Bolts mark a robot on the side you hit from; get round to the blue side and hit it again with anything to detonate it for triple damage.'),
   v('relay-marks','Relay Marks','Detonations pass the mark on.','A detonation passes a fresh mark to the nearest unmarked robot within 14 m, so a flank can chain through a group.',{radius:14}),
   v('grounding-spike','Grounding Spike','Pin instead of mark.','Bolts no longer mark or detonate. Each hits for 85 and pins ordinary enemies for 0.6 s; a pinned enemy can\'t be pinned again for 3 s.',{damage:85,stun:.6,immune:3})
  ]},
 {id:'sky-strike',hero:'volt',slot:'ultimate',name:'Sky Strike',keys:'Z',touch:'Sky Strike',
  cost:'75 charge',cooldown:'8 s',kinds:['sky-strike'],
  description:'Marks the ground under you; 3 s later a lightning column hits it for 960 within 10 m. It stuns Volt too if he is still inside.',
  mechanics:['Centred on you, delayed: get out of the column (or pull enemies into it)','Huge single hit','Hits buildings too'],
  variants:[
   v('sky-strike','Sky Strike','Call it, then make them stand in it.','The delayed strike, centred on you. Lure enemies in, then leave.'),
   v('stormfront','Stormfront','A spread of strikes.','The main strike deals 80%. Then three secondary bolts hit the toughest enemies within 18 m of the point for 40% each (5 m radius).',{main:.8,bolts:3,radius:18,boltRadius:5,share:.4}),
   v('judgment-bolt','Judgment Bolt','One bolt for the big one.','Radius 5 m. Deals 60% more to elites, mini-bosses and bosses, and 40% more to electrically exposed targets (Charged, Breached, marked or overloaded); 90% to anything else.',{radius:5,elite:.6,exposed:.4,normal:.9})
  ]},
 {id:'thunder-punch',hero:'volt',slot:'ultimate',name:'Thunder Punch',keys:'C',touch:'Hold Punch',
  cost:'25 to start, then drains while held',cooldown:'None',kinds:['thunder-punch'],
  description:'Hold to pull your fist back and drain charge into it (up to 100); release to punch. 12 damage per charge, more reach and stun the more you spend.',
  mechanics:['Hold to charge, release to punch','Needs at least 25 charge','1,500 damage at a full 100','Close range'],
  variants:[
   v('thunder-punch','Thunder Punch','Bank it all, spend it all.','Hold to charge from 25 up to your whole tank: the longer you hold, the harder, wider and longer-stunning the punch.'),
   v('thunderclap','Thunderclap','The punch rings out around you.','The punch also releases a shockwave around Volt (4–9 m with charge) hitting every enemy inside for 40% of the punch and staggering ordinary enemies for 0.5 s.',{min:4,max:9,share:.4,stagger:.5}),
   v('capacitor-fist','Capacitor Fist','Speed, not savings.','Spends at most 50 charge. Thrown while moving at 70%+ of top speed it hits as a full 100-charge punch; otherwise as a 50-charge one.',{spend:50,speed:.7})
  ]},
 // ------------------------------------------------------------------ Kage
 {id:'kunai',hero:'ninja',slot:'basic',name:'Kunai',keys:'Tap left click or F · hold to store',touch:'Tap Kunai · hold to store',
  cost:'None',cooldown:'1 s',kinds:['kunai'],
  description:'Fast thrown blades (55 each). Hold to store up to three and release them as a volley.',
  mechanics:['Store up to 3','Very fast, long range','Places kunai marks'],
  variants:[
   v('kunai-volley','Kunai Volley','Store, then release.','Tap to throw one, hold to store up to three and release them as a fast volley. Each hit adds a kunai mark.'),
   v('piercing-kunai','Piercing Kunai','Line them up.','Each kunai passes through up to 2 enemies, losing 30% damage per enemy.',{pierce:2,falloff:.7}),
   v('marked-kunai','Marked Kunai','A precise hit opens them up.','A kunai that hits from 25 m+ or on a weak point Marks the enemy for 4 s (one at a time). The next hit on it by any other Kage attack deals 60% more and spends the Mark.',{range:25,seconds:4,bonus:.6})
  ]},
 {id:'laser-star',hero:'ninja',slot:'basic',name:'Laser Star',keys:'Hold right click or G, release, then press twice',touch:'Hold Laser Star, release, tap twice',
  cost:'None',cooldown:'1.5 s',kinds:['laser-shuriken','laser-grind'],
  description:'Kage\'s shuriken: charge (0.8 s), throw, stop it to grind (50–110 per second for 2 s), recall it for 100.',
  mechanics:['Charge sets its size','Stop it in a lane to grind','Recall cuts on the way back'],
  variants:[
   v('laser-star','Laser Star','Throw, stop, grind, recall.','The existing shuriken and its grind-and-recall play.'),
   v('ricochet-star','Ricochet Star','Bounce it through a pack.','On contact the thrown star ricochets to the next enemy within 15 m, up to 3 times, losing 25% each bounce. It can\'t be stopped to grind.',{bounces:3,radius:15,falloff:.75}),
   v('phantom-anchor','Phantom Anchor','A place to return to.','A stopped star becomes an anchor for 6 s: recalling it teleports Kage to the star instead (8 s cooldown on the jump). Grinding stops when you jump.',{seconds:6,cooldown:8})
  ]},
 {id:'shadow-strike',hero:'ninja',slot:'basic',name:'Shadow Strike',keys:'Shift',touch:'Dash',
  cost:'None',cooldown:'6 s (resets on a kill)',kinds:['ninja-dash'],
  description:'A 48 m dash toward the reticle that cuts everything on the path for 320.',
  mechanics:['Resets when it destroys an enemy or missile','Phases through attacks while dashing','Kage\'s main escape'],
  variants:[
   v('shadow-strike','Shadow Strike','Dash, cut, reset.','Dash 48 m toward the reticle, cutting everything on the path for 320; destroying an enemy or missile resets the cooldown.'),
   v('execution','Execution','Finish the wounded.','Deals double damage to enemies below 40% health or staggered (30% more to elites and bosses), 75% to anything else. The cooldown only resets on those executions.',{threshold:.4,bonus:1,elite:.3,normal:.75}),
   v('phantom-step','Phantom Step','Leave a shadow behind.','Leaves a shadow at the starting point for 2.5 s. Street robots within 30 m that were targeting Kage turn on the shadow. Cooldown +1 s.',{seconds:2.5,radius:30,cooldown:1})
  ]},
 {id:'slash',hero:'ninja',slot:'basic',name:'Slash',keys:'R',touch:'Slash',
  cost:'None',cooldown:'1 s',kinds:['ninja-slash'],
  description:'A 90° sword cut out to 9 m for 440. Aim down from the air for a Falling Cut.',
  mechanics:['Aimed cone','Falling Cut from above','Short cooldown'],
  variants:[
   v('focused-slash','Focused Slash','The aimed 90° cut.','A 90° cone out to 9 m for 440. Aim down from the air for a Falling Cut.'),
   v('sweeping-cut','Sweeping Cut','Cut the whole circle in front.','A 200° arc out to 10 m at 60% damage per target. Made for standing in a crowd.',{cone:200,range:10,damage:.6}),
   v('precision-cut','Precision Cut','A narrow, lethal line.','A 40° cone at 150% damage. Hits on weak points (weapons, engines, components) deal double and stagger ordinary enemies for 0.4 s.',{cone:40,damage:1.5,weak:2,stagger:.4})
  ]},
 {id:'shadow-arrival',hero:'ninja',slot:'ultimate',name:'Shadow Arrival',keys:'Q (with a 3-mark target)',touch:'Teleport',
  cost:'Three marks on one enemy',cooldown:'Marks',kinds:['arrival-strike'],
  description:'Teleport behind an enemy carrying three marks and strike (180, ×2.5 from behind). In this mode every Kage hit places a mark, not only kunai.',
  mechanics:['Land 3 hits on one enemy','Q: teleport behind it, no aiming','Backstab bonus from behind'],
  variants:[
   v('shadow-arrival','Shadow Arrival','Mark, vanish, backstab.','The existing marked-target teleport strike.'),
   v('shadow-ambush','Shadow Ambush','Arrive in the middle of them.','The arrival strike reaches 8 m and hits every enemy for 70%, staggering ordinary enemies for 0.8 s. The 2 nearest enemies receive a mark.',{radius:8,damage:.7,stagger:.8,spread:2}),
   v('death-mark','Death Mark','Execute the one that matters.','The arrival hits only the marked enemy: 60% more against elites, mini-bosses, bosses and enemies under 50% health, 80% otherwise. For 1 s after landing, Kage\'s next hit on it deals 50% more.',{bonus:.6,normal:.8,threshold:.5,window:1,follow:.5})
  ]},
 // ------------------------------------------------------------------ Luxmancer
 {id:'sunlance',hero:'lux',slot:'basic',name:'Sunlance',keys:'Hold left click or F',touch:'Hold Sunlance',
  cost:'5 energy',cooldown:'0.85 s between lances',kinds:['lance'],
  description:'Charge 1.5 s, then a heavy solar lance (350) with a slight drop over long range. Stand still while holding.',
  mechanics:['1.5 s charge, repeats while held','Long range artillery','Stand still to cast'],
  variants:[
   v('sunlance','Sunlance','Charge, aim, lance.','Hold 1.5 s to charge a 350-damage lance; keep holding to fire again every 0.85 s. Long range, slight drop.'),
   v('piercing-light','Piercing Light','Line them up down the street.','Lances pass through up to 3 enemies, losing 30% damage per enemy. Charge 1.8 s.',{pierce:3,falloff:.7,charge:1.8}),
   v('solar-sweep','Solar Sweep','Paint the street with light.','No charge-up: while held, a lance fires every 0.3 s for 35% damage and 2 energy each, wherever you sweep your aim.',{gap:.3,damage:.35,cost:2})
  ]},
 {id:'sunburst',hero:'lux',slot:'basic',name:'Sunburst',keys:'Hold right click or G',touch:'Hold Sunburst',
  cost:'0.5 energy per shot',cooldown:'None',kinds:['spray'],
  description:'A solar machine gun: 19 damage per pellet at a very high rate with a light spread.',
  mechanics:['Hold to fire','Cheap per shot, adds up','Short-range suppression'],
  variants:[
   v('sunburst','Sunburst','Hose them down.','Hold for a steady stream of 19-damage pellets with a light spread. Cheap per shot, fast to empty a tank.'),
   v('solar-mine','Solar Mine','Seed the ground.','Every 10th pellet that strikes the ground or a wall leaves a solar mine (4 at most, 12 s) that bursts for 140 within 4 m when an enemy comes within 3 m. Pellet damage 85%.',{every:10,max:4,life:12,damage:140,radius:4,trigger:3,pellet:.85}),
   v('nova-impact','Nova Impact','Tighten it into a hammer.','Spread 35%, pellet damage 130%, fire rate 75%. Twelve pellets in a row on the same enemy trigger a 5 m nova for 160.',{spread:.35,damage:1.3,rate:.75,streak:12,nova:160,radius:5})
  ]},
 {id:'comet',hero:'lux',slot:'basic',name:'Light Volley',keys:'Hold E to lock, release',touch:'Hold Lock volley',
  cost:'3 energy per comet',cooldown:'4 s',kinds:['comet'],
  description:'Lock up to 4 enemies (0.35 s each), release to launch homing comets (115 each).',
  mechanics:['Hold to lock, release to fire','Homing','One comet per lock'],
  variants:[
   v('homing-comet','Homing Comet','Lock four, fire four.','Hold to lock up to 4 different enemies, release to launch one 115-damage homing comet at each.'),
   v('cluster-comet','Cluster Comet','Each impact scatters.','Each comet deals 75% and splits on impact into 3 sparks that hit enemies within 8 m for 45 each.',{damage:.75,sparks:3,radius:8,spark:45}),
   v('focused-comet','Focused Comet','Every lock on one target.','Locks stack on a single enemy (up to 4 on it) and each comet deals 120%, but you can\'t lock a second enemy.',{damage:1.2})
  ]},
 {id:'sunfall',hero:'lux',slot:'ultimate',name:'Sunfall',keys:'Q',touch:'Sunfall',
  cost:'35 energy',cooldown:'22 s',kinds:['sunfall'],
  description:'Luxmancer\'s loadout ultimate: after 1 s a pillar of sunlight strikes the aimed ground for 850 within 9 m (50% at the edge).',
  mechanics:['Aim at ground or an enemy','1 s delay','Big burst, big cost'],
  variants:[
   v('sunfall','Sunfall','One pillar of light.','Aim at the ground: after 1 s a pillar of sunlight hits for 850 within 9 m (50% at the edge).'),
   v('solar-cataclysm','Solar Cataclysm','Set the street on fire.','Costs 45. Leaves a 14 m solar field burning for 5 s, pulsing every 0.5 s for 70 (about 700 to anything that stays in it).',{cost:45,radius:14,seconds:5,interval:.5,damage:70}),
   v('solar-singularity','Solar Singularity','Burn one target out.','Needs an enemy under the reticle (otherwise nothing fires and nothing is spent). A narrow sunbeam locks onto it for 1.5 s for 1,500 in total; enemies within 2.5 m of it take 25%.',{seconds:1.5,damage:1500,splash:.25,radius:2.5})
  ]}
]);

// Passive perks: hero-specific, never name an ability. `unlock`: {stat,count} or null for a starting passive.
const p=(id,hero,name,summary,detail,impact,unlock=null)=>({id,hero,name,summary,detail,impact,unlock});
export const PASSIVES=Object.freeze([
 // Volt — movement, momentum and charge management.
 p('momentum-engine','volt','Momentum Engine','Speed becomes efficiency.','Moving at 60%+ of top speed builds Momentum (full in 4 s). At full Momentum Volt Overdrives for 4 s: every charge cost and drain is 35% cheaper. Slowing down for 1 s bleeds Momentum, and taking damage removes 40%.','Rewards never stopping; punishes camping.'),
 p('afterimage','volt','Afterimage','Leave them shooting at a ghost.','Cutting a sharp turn or jumping at high speed leaves an afterimage for 2 s (5 s cooldown). Street robots within 30 m that were targeting Volt fire at it instead until it fades.','A short window to reposition, not invisibility.',{stat:'kills',count:120}),
 p('fail-safe','volt','Fail-Safe','A breaker that trips before you run dry.','The first time an attack would leave Volt under 10 charge, the breaker trips: +30 charge and half drain for 3 s. 25 s cooldown.','A strategic safety valve, not free energy.',{stat:'miniBosses',count:3}),
 p('overclock','volt','Overclock','Run the core past the red line.','Starting an attack above 85 charge overclocks Volt for 5 s: +30% damage, but every cost and drain is 60% higher. Then 4 s of recovery where running earns half charge. 14 s cooldown.','Burst windows with a real price.',{stat:'districts',count:1}),
 p('kinetic-recovery','volt','Kinetic Recovery','Evasion pays.','Jumps, hard landings and sharp turns at speed each restore 4 charge (once per 0.6 s). Standing still earns nothing.','Active, evasive movement keeps the tank topped.'),
 p('em-disruption','volt','Electromagnetic Disruption','Fry their electronics.','Volt\'s hits jam street robots, drones and Skitters: a 0.45 s stun, once per 3 s per enemy. Mini-bosses and district bosses are immune.','Interrupts dangerous attacks from ordinary enemies.',{stat:'kills',count:300}),
 p('rapid-response','volt','Rapid Response','Switch targets, stay fast.','Hitting a different enemy than the last builds Response (max 5, +6% damage each). Hitting the same enemy for 2.5 s straight, or 3 s without a hit, sheds a stack per second. Kills at 3+ stacks restore 5 charge.','Rewards prioritizing and switching, not tunnelling.'),
 p('living-battery','volt','Living Battery','The fight is a power source.','Damage dealt banks Reserve (1 per 60, max 30). Reserve pays up to half of every cost and drain. Out of combat for 4 s it leaks 4 per second.','Long fights get cheaper; costs never vanish.',{stat:'miniBosses',count:1}),
 // Kage — air time, rhythm, target choice and cooldown flow.
 p('aerial-master','ninja','Aerial Master','Stay up, keep cutting.','A hit landed while airborne and at least 4 m above the target restores an air jump (once per airtime) and slows Kage\'s fall for 0.6 s.','Skilled aerial play keeps him aloft.'),
 p('shadow-rhythm','ninja','Shadow Rhythm','Vary the beat.','Hits from a different kind of attack than the previous one, within 2.5 s, build Rhythm (max 4). At 4 Kage flows for 5 s: cooldowns recover 60% faster. An attack that hits nothing, or 2.5 s without a hit, breaks it.','Changes how often his tools come back.'),
 p('hunters-focus','ninja','Hunter\'s Focus','Pick them off one by one.','An enemy with no other enemy within 10 m takes 25% more from Kage (12% for elites and bosses). Packed enemies take normal damage.','Rewards isolating targets, never auto-marks.'),
 p('ninja-momentum','ninja','Ninja Momentum','Movement is an attack.','Jumps, double jumps, wall jumps and dashes chained within 1.2 s of each other build Momentum (max 5): +6% damage and faster cooldowns (+6%) per stack. Standing on the ground for 1 s resets it.','Movement chains are the requirement.',{stat:'kills',count:120}),
 p('clean-execution','ninja','Clean Execution','Precise hits buy time.','Weak-point hits (weapons, engines, components) and one-hit kills restore 1 s to every cooldown (once per 1.5 s).','Rewards aim and timing.',{stat:'miniBosses',count:1}),
 p('smoke-mirrors','ninja','Smoke and Mirrors','Make the hit miss.','A hit taken within 0.35 s after a dash, double jump or wall jump is evaded, and a smoke puff makes street robots within 12 m lose their target for 1.5 s. 10 s cooldown.','A timed dodge, never invulnerability.',{stat:'kills',count:300}),
 p('vertical-advantage','ninja','Vertical Advantage','Change levels to change the fight.','After Kage changes elevation by 6 m within 3 s, his next 3 hits in 4 s deal 15% more and stagger ordinary enemies for 0.4 s.','Rewards using the map, not camping a roof.',{stat:'districts',count:1}),
 p('chain-assassin','ninja','Chain Assassin','One after another.','Killing a different enemy within 3 s of the last kill extends a chain (max 4). Each link restores 0.8, 0.6, 0.4, then 0.2 s to every cooldown. The chain ends after 3 s without a kill.','Rewards switching targets; diminishing, never infinite.',{stat:'miniBosses',count:3}),
 // Luxmancer — solar economy, recharge commitment and positioning.
 p('solar-reserve','lux','Solar Reserve','A second, smaller tank.','A 25-energy reserve that refills only during Solar Communion. When energy runs out, attacks draw from it.','A buffer, not a way out of energy management.'),
 p('solar-efficiency','lux','Solar Efficiency','Waste nothing.','Attacks that hit refund 30% of their energy cost; misses refund nothing.','Accurate play is cheaper play.'),
 p('radiant-armor','lux','Radiant Armor','Light as a shield, paid in light.','Above 60 energy, 25% of incoming damage is absorbed and each absorbed hit burns 4 energy. Below 60 there is no armour.','Defence that spends the attack budget.',{stat:'miniBosses',count:1}),
 p('solar-overload','lux','Solar Overload','Push past full.','Keep channelling Communion at full energy for 2 s to Overload for 4 s: +35% damage but double energy costs. Afterwards Communion is blocked for 3 s.','A deliberate burst with a recovery cost.',{stat:'districts',count:1}),
 p('light-absorption','lux','Light Absorption','Commit to the sun.','Communion recharges 35% faster, and every full second of uninterrupted Communion heals 3 health (up to 30 per channel).','Rewards committed, well-timed recharges.',{stat:'kills',count:120}),
 p('radiant-positioning','lux','Radiant Positioning','A good spot, then a new one.','Staying within 4 m of one spot builds Station over 2 s: up to 20% more damage. After 10 s on one spot it fades to nothing until she moves 12 m to a new one.','Rewards choosing positions, discourages camping.'),
 p('thermal-feedback','lux','Thermal Feedback','Hits build heat.','Each hit builds Heat (rapid hits less). At 20 Heat she runs hot for 5 s: charge and lock times halve and costs drop 25%. Heat drains after 3 s without a hit.','Efficient, accurate firing snowballs briefly.',{stat:'kills',count:300}),
 p('last-light','lux','Last Light','A second chance at the bottom of the tank.','Falling under 15 energy triggers Last Light: +25 energy and a 6 m flash that staggers ordinary enemies for 1 s. Then Communion is 20% slower for 10 s. 90 s cooldown.','Recovers a mistake without erasing it.',{stat:'miniBosses',count:3})
]);

export const DEFAULT_LOADOUTS=Object.freeze({
 volt:{basics:['lightning-beam','welding-beam'],ultimate:'sky-strike',passives:['momentum-engine','kinetic-recovery']},
 ninja:{basics:['kunai','shadow-strike'],ultimate:'shadow-arrival',passives:['aerial-master','shadow-rhythm']},
 lux:{basics:['sunlance','sunburst'],ultimate:'sunfall',passives:['solar-reserve','solar-efficiency']}
});
// Recognisable build archetypes (shown on the loadout screen as suggestions).
export const ARCHETYPES=Object.freeze({
 volt:[['Conductor','Chain Conduction, Conductive Weld, Rapid Response: jump between packed targets.'],
  ['Breaker','Voltage Break, Thermal Breach, Judgment Bolt, Overclock: pick one target and break it.'],
  ['Storm Runner','Mobile Storm, Capacitor Fist, Momentum Engine, Kinetic Recovery: never stop moving.'],
  ['Trapper','Static Trap, Relay Marks, Stormfront, Living Battery: plan the street and spring it.']],
 ninja:[['Sky Assassin','Marked Kunai, Precision Cut, Death Mark, Aerial Master: precise strikes from above.'],
  ['Crowd Cutter','Piercing Kunai, Sweeping Cut, Shadow Ambush, Chain Assassin: chain through groups.'],
  ['Phantom','Phantom Anchor, Phantom Step, Smoke and Mirrors, Ninja Momentum: never where they aim.'],
  ['Executioner','Execution, Ricochet Star, Hunter\'s Focus, Clean Execution: isolate and finish.']],
 lux:[['Artillery','Piercing Light, Focused Comet, Solar Singularity, Solar Efficiency: careful, heavy shots.'],
  ['Zone Keeper','Solar Mine, Cluster Comet, Solar Cataclysm, Radiant Positioning: hold a street.'],
  ['Sun Sweeper','Solar Sweep, Nova Impact, Thermal Feedback, Solar Overload: sustained, hot output.'],
  ['Survivor','Sunburst, Sunlance, Sunfall, Radiant Armor, Last Light: forgiving energy play.']]
});

export const abilityById=id=>ABILITIES.find(a=>a.id===id)||null;
export const passiveById=id=>PASSIVES.find(x=>x.id===id)||null;
export const heroAbilities=(hero,slot=null)=>ABILITIES.filter(a=>a.hero===hero&&(!slot||a.slot===slot));
export const heroPassives=hero=>PASSIVES.filter(x=>x.hero===hero);
export const masteryTiers=ability=>MASTERY_TIERS[ability.slot==='ultimate'?'ultimate':'basic'];
// The ability that reports a damage kind for a hero (ball-lightning-* zaps fold into ball-lightning).
export function abilityForKind(hero,kind){
 const k=String(kind||'').startsWith('ball-lightning')?'ball-lightning':kind;
 return ABILITIES.find(a=>a.hero===hero&&a.kinds.includes(k))||null;
}
