// Mission 1 / 2 hero health: 120 HP, 45-point cap per hit, 0.35 s safe window, heal clamp, Hero down, orb tiers and the Invincible debug option.
import assert from 'node:assert/strict';
const mem={};globalThis.localStorage={getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=String(v);},removeItem:k=>{delete mem[k];}};
mem["crossfire.difficulty"]="hard"; // the tests below assume 1x damage
globalThis.location={search:''};
const el=()=>{const e={hidden:false,style:{},dataset:{},children:[],className:'',textContent:'',offsetWidth:0,classList:{add(){},remove(){}},setAttribute(){},append(...c){e.children.push(...c);},querySelector:()=>el(),set innerHTML(v){e._h=v;}};return e;};
globalThis.document={createElement:()=>el()};
const THREE=await import('../dist/vendor/three.module.js');
const {MissionHeroHealth,pickupTier,MISSION_HERO_HEALTH}=await import('../dist/mission-hero-health.js?v=legion-1');
const {setDebug}=await import('../dist/loadout-store.js?v=legion-1');
let down=0;const h=new MissionHeroHealth({viewer:el(),scene:new THREE.Scene(),groundHeight:()=>0,onDown:()=>down++,random:()=>0});
assert.equal(h.hit(30),false,'not active before the mission starts');
h.start();assert.equal(h.hp,120);
assert.equal(h.hit(100),true);assert.equal(h.hp,75,'single hit capped at 45');
assert.equal(h.hit(30),false,'safe window ignores the next hit');assert.equal(h.hp,75);
h.update(.4,null);assert.equal(h.hit(30),true);assert.equal(h.hp,45);
assert.equal(h.heal(500),75,'heal clamps to the maximum');assert.equal(h.hp,120);
// orbs: a boss always drops one at its feet, and the hero standing there collects it
h.hp=50;const unit={kind:'robot',entity:{constructor:{name:'SiegeWalker'},root:{position:new THREE.Vector3(5,0,5)}}};
h.dropFor(unit);assert.equal(h.pickups.diagnostics().spawned,1);
h.update(3,new THREE.Vector3(5,0,5));assert(h.hp>50,'standing on the orb heals');
assert.deepEqual(['SiegeWalker','AstraRonin','CombatDrone','Skitter','SpiderBruiser'].map(n=>pickupTier({entity:{constructor:{name:n}}})),['boss','miniboss','drone','skitter','street']);
// invincible debug option
setDebug('invincible',true);h.update(1,null);const before=h.hp;assert.equal(h.hit(40),false);assert.equal(h.hp,before,'invincible: no damage');setDebug('invincible',false);
// defeat
h.hp=10;h.update(1,null);assert.equal(h.hit(40),true);assert.equal(h.hp,0);assert(h.down&&down===1,'Hero down fires once');
h.update(1,null);assert.equal(h.hit(40),false,'no further hits while down');
h.reset();assert.equal(h.hp,MISSION_HERO_HEALTH.max);assert(!h.down);
console.log('PASS Mission hero health: 120 HP pool, hit cap and safe window, orbs by tier, invincible option, Hero down and reset');
