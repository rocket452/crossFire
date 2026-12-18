// City Liberation Loadout: the data that defines every hero's build options. The loadout screen, the persistent
// store, the mastery tracker and the combat layer all read this catalog; nothing here is UI state.
// A build is 2 basic abilities + 1 ultimate + 1 variant per selected ability + 2 passives.
// Variant unlocks: index 0 is free, index 1 and 2 unlock at the ability's mastery thresholds.
// Passive unlocks: `unlock` names a persistent per-hero mission stat and the count needed (null = available at start).
// One passive slot: equip one passive the hero has unlocked.
export const LOADOUT_SLOTS=Object.freeze({basics:2,ultimates:1,passives:1});
// Basic (primary) ability slots per hero: Kage carries three.
export const BASIC_SLOTS=Object.freeze({ninja:3});
export const basicSlots=hero=>BASIC_SLOTS[hero]??LOADOUT_SLOTS.basics;
export const MASTERY_TIERS=Object.freeze({basic:[0,350,1000],ultimate:[0,250,700]});
// Mission stats tracked per hero (see loadout-store.js), with the wording the UI uses for unlock requirements.
export const STATS=Object.freeze({
 kills:{label:'enemies defeated'},miniBosses:{label:'mini-bosses defeated'},districts:{label:'districts liberated'},
 deployments:{label:'missions deployed'},wins:{label:'cities liberated'}
});

export const HEROES=Object.freeze({
 volt:{id:'volt',name:'Volt Rush',role:'Speedster · electric burst',
  identity:'Move to build charge, pick your moment, unleash electricity, reposition, repeat. Volt rewards momentum, timing and target selection; standing still starves him.',
  resource:'Charge (0–100) builds while he runs on a surface. Every attack spends or drains it. No passive regeneration.',
  movement:'Fastest hero on the ground: boost, wall running and long jumps. Fragile when caught still.',
  mastery:'Each ability earns mastery from the damage it really deals, its takedowns and multi-target hits. Unequipped abilities earn a share at mission end.',
  color:'#77e4ff'},
 ninja:{id:'ninja',name:'Kage',role:'Precision ninja · aerial assassin',
  description:'A shadow ninja who strikes from above and vanishes before the return fire lands.',
  identity:'Get high, pick the target, land a precise attack, use movement or a takedown to reposition, chain into the next.',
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
 {id:'lightning-beam',hero:'volt',slot:'basic',name:'Lightning Bolts',keys:'Hold attack button (LMB / RMB)',touch:'Hold Fire',
  cost:'20-bolt magazine (reloads cost up to 30 charge)',cooldown:'None (1 s reload)',kinds:['electric'],
  description:'Fires single lightning bolts at your crosshair, about 9 a second, out to 50 m. Each bolt is instant. By default, bolts fire from a 20-bolt magazine at full damage and reload automatically when empty (or with R) using main charge. Fire while running, jumping, dashing or wall-running: it halves your run speed while you hold fire, but never roots you or cuts a dash.',
  mechanics:['Click for one bolt, hold for a steady stream','Slows Volt\'s run speed by 55% while firing (half that while falling), but never roots him or cuts a dash','Charges Ball Lightning orbs it hits'],
  variants:[
   v('magazine','Magazine','A 20-bolt magazine; reloading costs charge.','Bolts fire from their own 60-point ammo bar and cost no charge, at full damage (about 20 bolts: a full magazine empties in about 2.1 s of continuous fire). The ammo never refills on its own: it reloads in 1 s when it is completely empty, or when you press R, and every reload is paid for from your main charge (0.5 per ammo point, up to 30). You cannot fire while reloading.',{max:60,reloadSeconds:1,reloadCost:.5,ammoPerCharge:28/17.5}),
   v('chain-conduction','Chain Conduction','Each bolt forks to 2 more enemies within 10 m.','Fires from the same 20-bolt magazine as the default bolts (reload with R or when empty, paid from main charge). Bolts deal 30% less damage. Each bolt arcs to up to 2 other enemies within 10 m of the target, for 40% and then 20% of its damage. Never loops back. Best into packed enemies.',{jumps:2,radius:10,falloff:[.4,.2],damage:.7,max:60,reloadSeconds:1,reloadCost:.5,ammoPerCharge:28/17.5}),
   v('crescendo','Crescendo','Half range; damage builds to 300% over 3 s of fire.','Fires from the same 20-bolt magazine as the default bolts (reload with R or when empty, paid from main charge) and halves range to 25 m. Bolt damage starts at 100% and builds to 300% over 3 s of unbroken fire. Letting go for 0.4 s resets it.',{range:.5,rampSeconds:3,maxBonus:2,grace:.4,max:60,reloadSeconds:1,reloadCost:.5,ammoPerCharge:28/17.5}),
   v('storm-surge','Storm Surge','Bank up to 60 charge, then fire 30%-harder bolts.','Hold to store charge from your tank (up to 60, about 1.5 s), release to fire it all as a stream of bolts for as long as the store lasts: about 3.4 s from a full store. Each bolt hits 30% harder. You can move the whole time. Long shots burn the store faster.',{max:60,rate:40,min:10,damage:1.3}),
  ]},
 {id:'welding-beam',hero:'volt',slot:'basic',name:'Shock',keys:'Hold attack button (LMB / RMB)',touch:'Hold Shock',
  cost:'Drains 17.5 charge per second',cooldown:'None',kinds:['welding'],
  description:'A 6 m cone of crackling electricity: 600 damage per second to every enemy inside it, and a short stun on contact.',
  mechanics:['Short-range cone (6 m)','Brief stun on each contact','High risk, high reward'],
  variants:[
   v('arc-welder','Arc Shock','600 dmg/s in a 6 m cone, with a brief stun.','The plain cone: hold to pour 600 damage per second into everything inside 6 m, with a 0.2 s stun on each contact. Costs 17.5 charge per second. No extra rules.'),
   v('siphon','Siphon Shock','Drains targets to refund about 6 charge/s; 70% damage.','Shock no longer spends charge. Instead it drains energy from what it touches and refunds about 6 charge per second of contact. Shock damage is 70%.',{damage:.7,gain:6,refund:25}),
   v('mobile-weld','Mobile Shock','No stun, but move at 50% speed while firing.','Shock no longer stuns enemies on hit, but Volt is not rooted while firing and can move on the ground, walls and in the air at 50% speed.',{stun:false,moveScale:.5})
  ]},
 {id:'charged-orb',hidden:true,hero:'volt',slot:'basic',name:'Charged Orb',keys:'Hold attack button (LMB / RMB)',touch:'Hold Fire',
  cost:'10 to start, then drains 30 charge per second (up to 60)',cooldown:'0.5 s',kinds:['charged-orb'],
  description:'Hold to move charge from your tank into an orb in your hand; release to fire it as a very fast lightning orb. It takes the left-click slot, so it only works while Lightning Bolts is not equipped.',
  mechanics:['8 damage per charge spent, up to 25% more at a full 60','Blast grows from 3 m to 7 m with the charge','Fires at 140 m/s and detonates on the first thing it hits'],
  variants:[
   v('storm-orb','Charged Orb','10–60 charge: up to 600 dmg in a 7 m blast.','Spend 10 to 60 charge, then release: a 140 m/s orb that explodes on impact for damage, stagger and a blast radius that grow with the charge (8 damage per charge, up to 25% more at a full 60).'),
   v('snap-orb','Snap Orb','No charge-up: 25 charge for a 215 dmg, 420 m/s orb.','Fires the instant you click for a flat 25 charge: a 215-damage orb with a 4.2 m blast at 420 m/s, three times the speed of the charged orb. Hold to keep firing every 0.4 s. No charging, so extra charge adds nothing.',{cost:25,speed:420,cooldown:.4})
  ]},
 {id:'ball-lightning',hero:'volt',slot:'ultimate',name:'Ball Lightning',keys:'V',touch:'Ball Lightning',
  cost:'66.7 charge',cooldown:'30 s',kinds:['ball-lightning'],
  description:'Casts a lightning orb (1 s) that zaps up to 3 enemies within 32 m. Attack with a basic ability to recharge.',
  mechanics:['1 s cast, then the orb lives up to 20 s','Each zap: 65 damage, 6 orb energy','Lightning Bolts refill it'],
  variants:[
   v('classic-orb','Ball Lightning','1 s cast; 65-dmg zaps to 3 targets every 0.45 s.','After a 1 s cast the orb lives up to 20 s and zaps up to 3 enemies within 32 m every 0.45 s for 65 damage each (6 orb energy per zap). Basic attacks refill it. No extra rules.'),
   v('catch-orb','Catch','After 2 s, touch it to catch it: full refund, no cooldown.','After 2 s in flight the orb can be caught by touching it: the full 66.7 charge is refunded and the cooldown resets. It still zaps normally until then.',{after:2}),
   v('wrecking-orb','Wrecking Orb','No zaps: 500 damage on direct contact.','The orb is 30% larger and no longer zaps targets. It deals 500 damage on direct contact (once every 0.4 s per enemy, 3 orb energy each), and buildings take 8× contact damage.',{scale:1.3,damage:500,interval:.4,cost:3,building:8})
  ]},
 {id:'volt-bomb',hero:'volt',slot:'ultimate',name:'Electric Bomb',keys:'C',touch:'Electric Bomb',
  cost:'40 charge',cooldown:'30 s',kinds:['volt-bomb'],
  description:'Lobs an electrified bomb that arcs up and detonates where it lands: 620 damage and a 2.4 s stagger within 12 m. The backlash stuns Volt for 2 s.',
  mechanics:['Thrown up and slightly forward; the blast circle is marked before it goes off','620 damage at the centre, less toward the 12 m edge','Detonation stuns Volt for 2 s, so throw it away from you'],
  variants:[
   v('classic-bomb','Electric Bomb','12 m blast, 620 dmg, 2.4 s stagger; 2 s self-stun.','Lobs the bomb up and slightly forward; the blast circle is marked before it goes off. 620 damage at the centre within 12 m, a 2.4 s stagger, and a 2 s stun on Volt if he is inside. No extra rules.'),
   v('insulated-bomb','Insulated Bomb','Deals 50% less damage, but never stuns you.','The same bomb with a grounded casing: the blast deals 50% less damage (310 at the centre) with the same 12 m radius and 2.4 s stagger, and Volt is never stunned by it, even standing in the middle.',{damage:.5,selfStun:0}),
   v('capacitor-bomb','Capacitor Bomb','30% smaller blast; the self-stun recharges you by 50%.','A tighter blast: the radius is 30% smaller (8.4 m) with the same damage and 2.4 s stagger. Volt is still stunned for 2 s if he is inside it, but the backlash feeds his capacitors and restores 50 charge.',{radius:.7,stunCharge:50})
  ]},
 {id:'sky-strike',hero:'volt',slot:'ultimate',name:'Sky Strike',keys:'Z',touch:'Sky Strike',
  cost:'75 charge',cooldown:'30 s',kinds:['sky-strike'],
  description:'Marks the ground under you; 3 s later a lightning column hits it for 960 dmg within 10 m. It stuns Volt too if he is still inside.',
  mechanics:['Centred on you, delayed: get out of the column (or pull enemies into it)','Huge single hit','Hits buildings too'],
  variants:[
   v('classic-strike','Sky Strike','3 s later: a 10 m column for 960 dmg.','Marks the ground under you; 3 s later a 10 m column hits for 960 damage at the centre, falling to 35% at the edge. Volt is stunned if he is still inside. No extra rules.'),
   v('focused-strike','Focused Strike','6 m column, 135% damage (1,296 at the centre).','The column is 6 m wide (instead of 10 m) but deals 135% damage, so you have to place it more carefully.',{radius:6,damage:1.35}),
   v('wide-strike','Wide Strike','16 m column, 65% damage (624 at the centre).','The column is 16 m wide (instead of 10 m) but deals 65% damage.',{radius:16,damage:.65})
  ]},
 {id:'thunder-punch',hero:'volt',slot:'ultimate',name:'Thunder Punch',keys:'C',touch:'Hold Punch',
  cost:'25 to start, then drains while held',cooldown:'30 s',kinds:['thunder-punch'],
  description:'Hold to pull your fist back and drain charge into it (up to 100); release to punch. 12 damage per charge, more reach and stun the more you spend.',
  mechanics:['Hold to charge, release to punch','Needs at least 25 charge','1,500 damage at a full 100','Close range'],
  variants:[
   v('thunder-punch','Thunder Punch','25–100 charge: 300–1,500 dmg; reach 7.6 to 12 m.','Hold to charge from 25 up to your whole tank: 300 damage at the 25 minimum, 1,500 at a full 100. The longer you hold, the longer the reach (7.6 to 12 m), the wider the hit and blast, and the longer the stagger (0.42 to 1.3 s). Release to punch.'),
   v('reckless-punch','Reckless Punch','30% more damage, but you take 30% of it and are knocked down.','The punch hits 30% harder (390–1,950 damage). The recoil costs Volt health equal to 30% of the damage dealt, scaled to his hero health (a full-power punch costs a big chunk), and throws him to the ground in a ragdoll every time.',{damage:1.3,selfShare:.3}),
   v('anchored-punch','Anchored Punch','Charges twice as fast, but you cannot move while charging.','The punch charges at twice the speed (it drains your tank twice as fast too), but Volt is rooted in place for as long as he holds the charge. Moving again only happens once the punch is thrown or cancelled.',{rate:2,rooted:true})
  ]},
 // ------------------------------------------------------------------ Kage
 {id:'kunai',hero:'ninja',slot:'basic',name:'Kunai',keys:'Tap attack button (LMB / RMB) · hold to store',touch:'Tap Kunai · hold to store',
  cost:'None',cooldown:'1 s',kinds:['kunai'],
  description:'Fast thrown blades (55 dmg each). Hold to store up to three (five with Deep Quiver) and release them as a volley.',
  mechanics:['Store up to 3','Very fast, long range','Places kunai marks'],
  variants:[
   v('classic-kunai','Kunai Volley','55-dmg blades; store 3, throw 0.075 s apart.','Tap to throw one 55-damage kunai. Hold to store up to 3 (0.25 s per blade), then release them one after another 0.075 s apart. Each hit adds a kunai mark.'),
   v('deep-quiver','Deep Quiver','Store 5 instead of 3, thrown 0.075 s apart.','Hold to store up to 5 kunai (instead of 3) and release them as a fast volley 0.075 s apart. Each hit adds a kunai mark.',{max:5}),
   v('fan-volley','Fan Volley','All at once in an 8° fan; store twice as fast.','Stored kunai are released in the same instant, spread in a fan 8° apart, instead of one after another. Kunai are stored twice as fast (0.125 s each). Each hit adds a kunai mark.',{angle:8,chargeRate:2}),
   v('shadow-arrival','Shadow Arrival','Three marks, then Q: 450 backstab + 180 splash.','Every Kage hit (not only kunai) marks the robot; only one enemy stays marked at a time, and the marks fade 15 s after the last hit. At three marks press Q to teleport behind it without aiming: the marked robot takes 450 dmg (180 ×2.5 backstab) and every other robot within 3.2 m takes 180.')
  ]},
 {id:'laser-star',hero:'ninja',slot:'basic',name:'Digital Shuriken',keys:'Hold right click or G, release, then press twice',touch:'Hold Shuriken, release, tap twice',
  cost:'None',cooldown:'10 s',kinds:['laser-shuriken','laser-grind'],
  description:'Kage\'s shuriken: charge (0.8 s), throw for 71.5 dmg, stop it to grind (65–143 dmg per second for 2 s), recall it for 130 dmg.',
  mechanics:['Charge sets its size','Stop it in a lane to grind','Recall cuts on the way back'],
  variants:[
   v('classic-shuriken','Digital Shuriken','Charge 0.8 s; throw 71.5, grind 65–143/s, recall 130.','Hold to charge 0.8 s, release to throw for 71.5 damage. Stop it in a lane to grind for 65–143 damage per second over 2 s, or recall it for 130 damage. No extra rules.'),
   v('wide-shuriken','Wide Shuriken','60% wider: its hits and grind cover 60% more area.','The shuriken is 60% wider, so its hits and its grind reach a much larger area.',{scale:1.6}),
   v('ricochet-star','Ricochet Shuriken','Bounces to 3 more enemies within 15 m; cannot grind.','On contact the thrown shuriken bounces to the next enemy within 15 m, up to 3 times, losing 25% each bounce. It can\'t be stopped to grind.',{bounces:3,radius:15,falloff:.75})
  ]},
 {id:'thousand-cuts',hero:'ninja',slot:'ultimate',name:'Thousand Cuts',keys:'X',touch:'ULT',
  cost:'None',cooldown:'30 s',kinds:['thousand-cuts'],
  description:'Everything Kage damages is shadow-marked (stacking, 8 s, up to 12 enemies). Press X to blink between every marked enemy, slashing once per mark, then detonate all the stored damage at once. With no marks it does nothing.',
  mechanics:['Every hit stacks a shadow mark','Invulnerable while it runs','150 stored per slash, detonating on every target together'],
  variants:[
   v('classic-cuts','Thousand Cuts','8 s marks, 8 stacks, 150 per slash.','Marks last 8 s and stack up to 8 per enemy; each stack is one slash worth 150 stored damage. 30 s cooldown.')
  ]},
 {id:'shadow-legion',hero:'ninja',slot:'ultimate',name:'Shadow Legion',keys:'Hold X',touch:'Hold ULT',
  cost:'None',cooldown:'40 s',kinds:['shadow-clone'],
  description:'Hold the ultimate key while a 1 s cast bar fills to summon two shadow Kages for 12 s. They leap between enemies and cut them for 50% of Kage\'s damage, are invincible, and draw enemy attention. When Kage dashes, they dash too, crossing his path; a clone\'s dash kill resets his dash.',
  mechanics:['Hold to cast; let go early to cancel at no cost','Two invincible clones that enemies target','Clones copy your dashes on crossing lines','A clone dash kill resets your dash (not with Stocked Strike)'],
  variants:[
   v('shadow-legion','Shadow Legion','Hold 1 s: two invincible clones for 12 s at 50% damage.','Hold the ultimate key for 1 s to summon two shadow clones for 12 s (40 s cooldown). They cut for 80 (half of Slash) and dash for 160 (half of Shadow Strike), cannot be hurt, and enemies attack them. A clone\'s dash kill resets Kage\'s dash unless Stocked Strike is equipped.')
  ]},
 {id:'shadow-strike',hero:'ninja',slot:'basic',name:'Shadow Strike',keys:'Shift',touch:'Dash',
  cost:'None',cooldown:'6 s (resets on a kill)',kinds:['ninja-dash'],
  description:'A 48 m dash toward the reticle that cuts everything on the path for 320 dmg.',
  mechanics:['Resets when it destroys an enemy or missile','Phases through attacks while dashing','Kage\'s main escape'],
  variants:[
   v('shadow-strike','Shadow Strike','48 m dash for 320 dmg; a kill resets it.','Dash 48 m toward the reticle, cutting everything on the path for 320 dmg; destroying an enemy or missile resets the cooldown.'),
   v('phantom-step','Phantom Step','Leaves a 2.5 s shadow that draws fire within 30 m.','Leaves a shadow at the starting point for 2.5 s. Street robots within 30 m that were targeting Kage turn on the shadow. Cooldown +1 s.',{seconds:2.5,radius:30,cooldown:1}),
   v('dash-charges','Stocked Strike','Builds up to 3 dash charges; kills no longer reset it.','Instead of one dash on a cooldown, Kage stores up to 3 dash charges, regaining one every 6 s (a 0.4 s gap between dashes). Destroying an enemy no longer resets the dash, and enemies are never highlighted as within dash finishing range.',{charges:3,recharge:6,gap:.4})
  ]},
 {id:'slash',hero:'ninja',slot:'basic',name:'Slash',keys:'Attack button (LMB / RMB)',touch:'Slash',
  cost:'None',cooldown:'1 s',kinds:['ninja-slash'],
  description:'A 90° sword cut out to 9 m for 160 dmg. Aim down from the air for a Falling Cut.',
  mechanics:['Aimed cone','Falling Cut from above','Short cooldown'],
  variants:[
   v('slash','Wide Sweep','90° arc, 9 m, 160 dmg every second.','The plain cut: a 90° sword arc out to 9 m for 160 damage every second. Aim down from the air for a Falling Cut. No extra rules.'),
   v('thrust','Piercing Thrust','14° stab out to 12 m for 320 dmg (200%).','The sword thrusts in a 14° line out to 12 m instead of a 90° cut out to 9 m, for 200% damage (320 dmg). Aim down from the air for a Falling Cut.',{cone:14,range:12,damage:2}),
   v('flurry','Flurry','Hold the attack button: 4 fast cuts (80 dmg each), then a 2 s pause.','Hold the attack button to unleash a set of 4 fast 90° cuts, one every 0.15 s, each for 50% damage (80 dmg). After the fourth cut the sword needs 2 seconds before the next set. Aim down from the air for a Falling Cut.',{cooldown:.15,damage:.5,hold:true,burst:4,burstCooldown:2,slowWhileCutting:.5})
  ]},
 // ------------------------------------------------------------------ Luxmancer
 {id:'sunlance',hero:'lux',slot:'basic',name:'Sunlance',keys:'Hold attack button (LMB / RMB)',touch:'Hold Sunlance',
  cost:'5 energy',cooldown:'0.85 s between lances',kinds:['lance'],
  description:'Charge 1.5 s, then a heavy solar lance (350 dmg) with a slight drop over long range. Stand still while holding.',
  mechanics:['1.5 s charge, repeats while held','Long range artillery','Stand still to cast'],
  variants:[
   v('sunlance','Sunlance','1.5 s charge, 350 dmg; repeats every 0.85 s.','Hold 1.5 s to charge a 350-damage lance; keep holding to fire again every 0.85 s. Long range, slight drop, 5 energy per lance.'),
   v('piercing-light','Piercing Light','Pierces 3 enemies, −30% each; 1.8 s charge.','Lances pass through up to 3 enemies, losing 30% damage per enemy. Charge 1.8 s.',{pierce:3,falloff:.7,charge:1.8})
  ]},
 {id:'sunburst',hero:'lux',slot:'basic',name:'Sunburst',keys:'Hold attack button (LMB / RMB)',touch:'Hold Sunburst',
  cost:'0.5 energy per shot',cooldown:'None',kinds:['spray'],
  description:'A solar machine gun: 19 damage per pellet at a very high rate with a light spread.',
  mechanics:['Hold to fire','Cheap per shot, adds up','Short-range suppression'],
  variants:[
   v('sunburst','Sunburst','19 dmg per pellet, about 23 a second.','Hold for a steady stream of 19-damage pellets, about 23 a second, with a light spread. Cheap per shot (0.5 energy), fast to empty a tank.'),
   v('solar-mine','Solar Mine','Every 10th ground pellet seeds a 140 dmg mine.','Every 10th pellet that strikes the ground or a wall leaves a solar mine (4 at most, 12 s) that bursts for 140 dmg within 4 m when an enemy comes within 3 m. Pellet damage 85%.',{every:10,max:4,life:12,damage:140,radius:4,trigger:3,pellet:.85}),
   v('nova-impact','Nova Impact','Tighter, slower, 30% harder, 2× drain; 12-hit nova.','Spread cut to 35% of normal, pellet damage 130%, fire rate 75%, consumes energy twice as fast (~1.33 per shot). Twelve pellets in a row on the same enemy trigger a 5 m nova for 160 dmg.',{spread:.35,damage:1.3,rate:.75,drain:2,streak:12,nova:160,radius:5})
  ]},
 {id:'solar-flare',hero:'lux',slot:'basic',name:'Solar Flare',keys:'Z',touch:'Solar Flare',
  cost:'20 energy',cooldown:'12 s',kinds:['flare'],
  description:'An emergency burst of light around Luxmancer: every enemy within 9 m is staggered for 1.5 s and takes a little damage. It buys space to get back to range; it is not a weapon.',
  mechanics:['Instant, centred on you','Staggers ordinary enemies for 1.5 s (bosses are unaffected)','Only 40 damage: use the space, then fire from range'],
  variants:[
   v('solar-flare','Solar Flare','9 m burst: 1.5 s stagger, 40 dmg; 20 energy, 12 s.','Releases a flash around Luxmancer. Ordinary enemies within 9 m are staggered for 1.5 s and take 40 damage. 20 energy, 12 s cooldown.',{radius:9,stagger:1.5,damage:40,cooldown:12})
  ]},
 {id:'comet',hero:'lux',slot:'basic',name:'Light Volley',keys:'Hold attack button (LMB / RMB) to lock, release',touch:'Hold Lock volley',
  cost:'3 energy per comet',cooldown:'4 s',kinds:['comet'],
  description:'Lock up to 4 enemies (0.35 s each), release to launch homing comets (140 dmg each).',
  mechanics:['Hold to lock, release to fire','Homing','One comet per lock'],
  variants:[
   v('homing-comet','Homing Comet','Lock 4 enemies, one 140 dmg comet each (12 energy).','Hold to lock up to 4 different enemies (0.35 s each), release to launch one 140-damage homing comet at each. 3 energy per comet.'),
   v('cluster-comet','Cluster Comet','75% comets that split into 3 sparks, 45 dmg each.','Each comet deals 75% (105) and splits on impact into 3 sparks that hit enemies within 8 m for 45 dmg each.',{damage:.75,sparks:3,radius:8,spark:45}),
   v('focused-comet','Focused Comet','All 4 locks on one enemy, 120% (168) each.','Locks stack on a single enemy (up to 4 on it) and each comet deals 120% (168), but you can\'t lock a second enemy.',{damage:1.2}),
   v('twin-volley','Twin Volley','8 locks per volley, one 140 dmg comet each (24 energy).','Lock up to 8 different enemies (or Dreadnought hardpoints) per volley, one 140-damage comet each. Costs 3 energy per comet, so a full volley is 24.'),
   v('stacked-lock','Stacked Lock','Up to 4 locks on any mix of targets, one comet each.','Any enemy can be locked repeatedly (up to 4 locks in all), one comet per lock. Pile every comet onto one target or spread them as you like.')
  ]},
 {id:'sunfall',hero:'lux',slot:'ultimate',name:'Sunfall',keys:'V',touch:'Sunfall',
  cost:'35 energy',cooldown:'30 s',kinds:['sunfall'],
  description:'Luxmancer\'s loadout ultimate: after 1 s a pillar of sunlight strikes the aimed ground for 850 dmg within 9 m (50% at the edge).',
  mechanics:['Aim at ground or an enemy','1 s delay','Big burst, big cost'],
  variants:[
   v('sunfall','Sunfall','850 dmg in 9 m after a 1 s delay (35 energy).','Aim at the ground: after 1 s a pillar of sunlight hits for 850 dmg within 9 m, falling to 50% at the edge. 35 energy, 30 s cooldown.'),
   v('solar-cataclysm','Solar Cataclysm','14 m field for 5 s, pulsing 70 dmg (~700 total).','Costs 45. Leaves a 14 m solar field burning for 5 s, pulsing every 0.5 s for 70 dmg (about 700 dmg to anything that stays in it).',{cost:45,radius:14,seconds:5,interval:.5,damage:70}),
   v('solar-singularity','Solar Singularity','Needs a target: 1,500 dmg over 1.5 s, 25% splash.','Needs an enemy under the reticle (otherwise nothing fires and nothing is spent). A narrow sunbeam locks onto it for 1.5 s for 1,500 dmg in total; enemies within 2.5 m of it take 25%.',{seconds:1.5,damage:1500,splash:.25,radius:2.5})
  ]} ,
 {id:'solar-cannon',hero:'lux',slot:'ultimate',name:'Solar Cannon',keys:'Hold V (stand still), release to fire',touch:'Hold Cannon',
  cost:'75 energy',cooldown:'30 s',kinds:['solar-cannon'],
  description:'Stand still for 4.5 s to build a huge charge, then release to lob it on a cannon arc. It lands with a 16 m solar explosion for 1,800 dmg (35% at the edge).',
  mechanics:['Must stay stationary the whole charge','Moving or jumping cancels it (nothing spent)','Shell flies on an arc, up to 150 m','Screen shakes on charge and on impact'],
  variants:[
   v('solar-cannon','Solar Cannon','Charge up solar energy and release in a massive explosion.','Hold V to charge standing still, then release to fire. Damage and building power scale with the charge: 15% at the 0.6 s minimum up to 1,800 damage and a 16 m blast at the full 4.5 s. Moving cancels for free.')
  ]}

]);

// Passive perks: hero-specific, never name an ability. `unlock`: {stat,count} or null for a starting passive.
const p=(id,hero,name,summary,detail,impact,unlock=null)=>({id,hero,name,summary,detail,impact,unlock});
export const PASSIVES=Object.freeze([
 // Volt — movement, momentum and charge management.
 p('rush-momentum','volt','Rush Momentum','Run straight, run faster.','Running in a straight line builds Momentum (full in 2.2 s): up to +75% run speed and double charge per metre, tripling once it is surging. Turning sharply, stopping, jumping, attacking or getting hit bleeds it away. Without this passive Volt runs at a flat speed and earns charge at the base rate.','Rewards committing to straight lines; no longer part of Volt\'s base kit.'),
 p('momentum-engine','volt','Momentum Engine','Speed becomes efficiency.','Moving at 60%+ of top speed builds Momentum (full in 4 s). At full Momentum Volt Overdrives for 4 s: every charge cost and drain is 35% cheaper. Slowing down for 1 s bleeds Momentum, and taking damage removes 40%.','Rewards never stopping; punishes camping.'),
 p('afterimage','volt','Afterimage','Leave them shooting at a ghost.','Cutting a sharp turn or jumping at high speed leaves an afterimage for 2 s (5 s cooldown). Street robots within 30 m that were targeting Volt fire at it instead until it fades.','A short window to reposition, not invisibility.',{stat:'kills',count:120}),
 p('fail-safe','volt','Fail-Safe','A breaker that trips before you run dry.','The first time an attack would leave Volt under 10 charge, the breaker trips: +30 charge and half drain for 3 s. 25 s cooldown.','A strategic safety valve, not free energy.',{stat:'miniBosses',count:3}),
 p('overclock','volt','Overclock','Run the core past the red line.','Starting an attack above 85 charge overclocks Volt for 5 s: +30% damage, but every cost and drain is 60% higher. Then 4 s of recovery where running earns half charge. 14 s cooldown.','Burst windows with a real price.',{stat:'districts',count:1}),
 p('kinetic-recovery','volt','Kinetic Recovery','Evasion pays.','Jumps, hard landings and sharp turns at speed each restore 4 charge (once per 0.6 s). Standing still earns nothing.','Active, evasive movement keeps the tank topped.'),
 p('em-disruption','volt','Electromagnetic Disruption','Fry their electronics.','Volt\'s hits jam street robots, drones and Skitters: a 0.45 s stun, once per 3 s per enemy. Mini-bosses and district bosses are immune. Any stun his abilities already cause also lasts 50% longer.','Interrupts dangerous attacks from ordinary enemies.',{stat:'kills',count:300}),
 p('rapid-response','volt','Rapid Response','Switch targets, stay fast.','Hitting a different enemy than the last builds Response (max 5, +6% damage each). Hitting the same enemy for 2.5 s straight, or 3 s without a hit, sheds a stack per second. Kills at 3+ stacks restore 5 charge.','Rewards prioritizing and switching, not tunnelling.'),
 p('living-battery','volt','Living Battery','The fight is a power source.','Damage dealt banks Reserve (1 per 60, max 30). Reserve pays up to half of every cost and drain. Out of combat for 4 s it leaks 4 per second.','Long fights get cheaper; costs never vanish.',{stat:'miniBosses',count:1}),
 // Kage — air time, rhythm, target choice and cooldown flow.
 p('aerial-master','ninja','Aerial Master','Stay up, keep cutting.','A hit landed while airborne and at least 4 m above the target restores an air jump (once per airtime) and slows Kage\'s fall for 0.6 s.','Skilled aerial play keeps him aloft.'),
 p('shadow-rhythm','ninja','Shadow Rhythm','Vary the beat.','Hits from a different kind of attack than the previous one, within 2.5 s, build Rhythm (max 4). At 4 Kage flows for 5 s: cooldowns recover 60% faster. An attack that hits nothing, or 2.5 s without a hit, breaks it.','Changes how often his tools come back.'),
 p('hunters-focus','ninja','Hunter\'s Focus','Pick them off one by one.','An enemy with no other enemy within 10 m takes 25% more from Kage (12% for elites and bosses). Packed enemies take normal damage.','Rewards isolating targets, never auto-marks.'),
 p('ninja-momentum','ninja','Ninja Momentum','Movement is an attack.','Jumps, double jumps, wall jumps and dashes chained within 1.2 s of each other build Momentum (max 5): +6% damage and faster cooldowns (+6%) per stack. Standing on the ground for 1 s resets it.','Movement chains are the requirement.',{stat:'kills',count:120}),
 p('clean-execution','ninja','Clean Execution','Precise hits buy time.','Weak-point hits (weapons, engines, components) and one-hit kills restore 1 s to every cooldown (once per 1.5 s).','Rewards aim and timing.',{stat:'miniBosses',count:1}),
 p('smoke-mirrors','ninja','Smoke and Mirrors','Make the hit miss.','A hit taken within 0.35 s after a dash, double jump or wall jump is evaded, and a smoke puff makes street robots within 12 m lose their target for 1.5 s. 10 s cooldown.','A timed dodge, never invulnerability.',{stat:'kills',count:300}),
 p('chain-assassin','ninja','Chain Assassin','One after another.','Killing a different enemy within 3 s of the last kill extends a chain (max 4). Each link restores 0.8, 0.6, 0.4, then 0.2 s to every cooldown. The chain ends after 3 s without a kill.','Rewards switching targets; diminishing, never infinite.',{stat:'miniBosses',count:3}),
 // Luxmancer — solar economy, recharge commitment and positioning.
 p('solar-reserve','lux','Solar Reserve','A second, smaller tank.','A 25-energy reserve that refills only during Solar Communion. When energy runs out, attacks draw from it.','A buffer, not a way out of energy management.'),
 p('solar-efficiency','lux','Solar Efficiency','Waste nothing.','Attacks that hit refund 30% of their energy cost; misses refund nothing.','Accurate play is cheaper play.'),
 p('radiant-armor','lux','Radiant Armor','Light as a shield, paid in light.','Above 60 energy, 25% of incoming damage is absorbed and each absorbed hit burns 4 energy. Below 60 there is no armour.','Defence that spends the attack budget.',{stat:'miniBosses',count:1}),
 p('solar-overload','lux','Solar Overload','Push past full.','Keep channelling Communion at full energy for 2 s to Overload for 4 s: +35% damage but double energy costs. Afterwards Communion is blocked for 3 s.','A deliberate burst with a recovery cost.',{stat:'districts',count:1}),
 p('light-absorption','lux','Light Absorption','Commit to the sun.','Communion recharges 35% faster, and every full second of uninterrupted Communion heals 3 health (up to 30 per channel).','Rewards committed, well-timed recharges.',{stat:'kills',count:120}),
 p('radiant-positioning','lux','Radiant Positioning','A good spot, then a new one.','Staying within 4 m of one spot builds Station over 2 s: up to 20% more damage. After 10 s on one spot it fades to nothing until she moves 12 m to a new one.','Rewards choosing positions, discourages camping.'),
 p('thermal-feedback','lux','Thermal Feedback','Hits build heat.','Each hit builds Heat (rapid hits less). At 20 Heat she runs hot for 5 s: charge and lock times halve and costs drop 25%. Heat drains after 3 s without a hit.','Efficient, accurate firing snowballs briefly.',{stat:'kills',count:300}),
 p('last-light','lux','Last Light','A second chance at the bottom of the tank.','Falling under 15 energy triggers Last Light: +25 energy and a 6 m flash that staggers ordinary enemies for 1 s. Then Communion is 20% slower for 10 s. 90 s cooldown.','Recovers a mistake without erasing it.',{stat:'miniBosses',count:3}),
 p('unbound-blink','lux','Unbound Blink','No waiting, double the light.','Solar Blink costs double (50 energy instead of 25) but has no cooldown: blink, return and blink again as fast as you can aim.','Mobility paid for in energy.',{stat:'districts',count:1})
]);

// Heroes start with no passives unlocked (the passive slot may stay empty). Each passive is unlocked permanently,
// one at a time and at random, by spending mission points on the loadout screen.
export const STARTER_PASSIVES=Object.freeze({volt:Object.freeze([]),ninja:Object.freeze([]),lux:Object.freeze([])});
export const DEFAULT_LOADOUTS=Object.freeze({
 volt:{basics:['lightning-beam','welding-beam'],ultimate:'sky-strike',passives:[]},
 ninja:{basics:['kunai','shadow-strike','slash'],ultimate:'thousand-cuts',passives:[]},
 lux:{basics:['sunlance','sunburst'],ultimate:'sunfall',passives:[]}
});

export const abilityById=id=>ABILITIES.find(a=>a.id===id)||null;
export const passiveById=id=>PASSIVES.find(x=>x.id===id)||null;
export const heroAbilities=(hero,slot=null)=>ABILITIES.filter(a=>!a.hidden&&a.hero===hero&&(!slot||a.slot===slot));
export const heroPassives=hero=>PASSIVES.filter(x=>x.hero===hero);
export const masteryTiers=ability=>MASTERY_TIERS[ability.slot==='ultimate'?'ultimate':'basic'];
// The ability that reports a damage kind for a hero (ball-lightning-* zaps fold into ball-lightning).
export function abilityForKind(hero,kind){
 const k=String(kind||'').startsWith('ball-lightning')?'ball-lightning':kind;
 return ABILITIES.find(a=>a.hero===hero&&a.kinds.includes(k))||null;
}
