// Shadow Legion (Kage ultimate): hold-to-cast, two invincible decoy clones at 50% damage, mirrored crossing dashes,
// clone dash kills reset Kage's dash (not with Stocked Strike).
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {ShadowLegion,SHADOW_LEGION as C} from '../dist/kage-shadow-legion.js';
import {ABILITIES} from '../dist/loadout-catalog.js';
const ab=ABILITIES.find(a=>a.id==='shadow-legion');assert(ab&&ab.hero==='ninja'&&ab.slot==='ultimate');
const enemy=(id,x,z,hp=1000)=>({id,kind:'robot',alive:true,health:hp,shapes:[{center:{x,y:1.4,z},half:{x:.6,y:1,z:.6}}]});
function rig({stocked=false}={}){
 const enemies=[];const hits=[];
 const hero={active:true,scene:new THREE.Scene(),model:null,root:new THREE.Group(),heldAbilityKeys:new Set(),canInput:()=>true,ragdoll:{active:false},
  motion:{position:new THREE.Vector3(0,0,0),dash:null,cooldown:6,resets:0,liberation:{dashReset:()=>!stocked}},
  liberation:{loadout:{allows:id=>id==='shadow-legion'}},getDashEnemies:()=>enemies,showNotice(){},showDashReset(t){hero.resetText=t;},burst(){},
  hit(hit,power,kind){hits.push({id:hit.unit.id,power,kind});hit.unit.health-=power;if(hit.unit.health<=0)hit.unit.alive=false;return{damage:power,killed:!hit.unit.alive};}};
 return{hero,enemies,hits,legion:new ShadowLegion(hero)};
}
const run=(L,s,dt=1/60)=>{for(let t=0;t<s;t+=dt)L.step(dt);};
// Hold to cast: releasing early cancels; holding the full second summons.
{const {hero,legion}=rig();hero.heldAbilityKeys.add('x');run(legion,.5);assert(!legion.active&&legion.cast>0);hero.heldAbilityKeys.clear();legion.step(1/60);assert.equal(legion.cast,0,'release cancels');assert.equal(legion.cooldown,0,'cancel costs nothing');
 hero.heldAbilityKeys.add('x');run(legion,1.05);assert(legion.active,'summoned after 1 s');assert.equal(legion.clones.length,2);assert(legion.cooldown>C.cooldown-1);
 assert.equal(legion.units().length,2,'clones are hero targets for enemies');assert(legion.units().every(u=>u.kind==='hero'&&u.decoy&&u.entity.receiveEyeHit()===false),'invincible decoys');
 hero.heldAbilityKeys.clear();run(legion,C.duration+.2);assert(!legion.active&&legion.units().length===0,'gone after the duration');}
// Not equipped: nothing happens.
{const {hero,legion}=rig();hero.liberation.loadout.allows=()=>false;hero.heldAbilityKeys.add('x');run(legion,2);assert(!legion.active);}
// Clones leap to enemies and cut for 50% of Slash.
{const {hero,enemies,hits,legion}=rig();enemies.push(enemy('a',14,6),enemy('b',-12,8));legion.summon();run(legion,3);
 const cuts=hits.filter(h=>h.power===C.slashDamage*C.damageScale);assert(cuts.length>=2,'clones cut enemies: '+JSON.stringify(legion.diagnostics()));assert(new Set(cuts.map(h=>h.id)).size===2,'two clones split the targets');}
// Kage dashes: clones dash across his path; a clone dash kill resets his dash.
for(const stocked of [false,true]){
 const {hero,enemies,hits,legion}=rig({stocked});legion.summon();run(legion,.8);
 const weak=enemy('weak',0,C.dashCross[0]*48,100);enemies.push(weak);
 legion.clones.forEach(k=>{k.pos.set(k.side*10,0,12);k.mode='ground';k.target=null;k.retarget=5;});
 hero.motion.dash={origin:{x:0,y:0,z:0},direction:{x:0,y:0,z:1}};legion.step(1/60);
 assert(legion.clones.every(k=>k.mode==='dash'),'both clones dash');
 run(legion,.6);
 const dashHits=hits.filter(h=>h.power===C.dashDamage*C.damageScale);assert(dashHits.length>=1,'clone dash hit the enemy on its line');
 assert(!weak.alive);
 if(stocked)assert(hero.motion.cooldown===6&&!hero.resetText,'Stocked Strike: no reset');else assert(hero.motion.cooldown===0&&/DASH RESET/.test(hero.resetText),'clone dash kill resets Kage dash');
}
console.log('PASS shadow legion: hold cast, cancel, 2 invincible decoy clones, 50% cuts, mirrored dashes, dash reset rules');
