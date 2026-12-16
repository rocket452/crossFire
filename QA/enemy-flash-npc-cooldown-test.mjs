import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {EnemyDamageFlash,ENEMY_FLASH} from '../dist/enemy-damage-flash.js';
import {UnitDamage} from '../dist/combat-collision.js';
const flash=new EnemyDamageFlash({enabled:true});
const root=new T.Group();root.add(new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial()));
const unit={id:'raider',kind:'robot',health:100,entity:{root}};
// The player's hits always flash; friendly-NPC hits flash at most once per cooldown.
flash.hit(unit,5);assert.equal(flash.hits,1);
flash.hit(unit,5,null,{npc:true});assert.equal(flash.hits,2,'the first NPC hit flashes');
for(let i=0;i<20;i++){flash.update(.05);flash.hit(unit,5,null,{npc:true});}
assert.equal(flash.hits,2,'NPC fire inside the cooldown does not re-flash');
flash.hit(unit,5);assert.equal(flash.hits,3,'a player hit still flashes during the NPC cooldown');
for(let i=0;i<40;i++)flash.update(.05);
flash.hit(unit,5,null,{npc:true});assert.equal(flash.hits,4,'flashes again after the cooldown');
assert.ok(ENEMY_FLASH.npcCooldownSeconds>1);
// UnitDamage passes the npc flag through.
let seen;const d=new UnitDamage(()=>{},(u,dmg,p,part,npc)=>{seen=npc;});const e={};const u=d.add('x','robot',e,100);d.hurt(u,5,null,null,{npc:true});assert.equal(seen,true);d.hurt(u,5);assert.equal(seen,false);
console.log('PASS friendly NPC damage flashes an enemy at most once per cooldown');
