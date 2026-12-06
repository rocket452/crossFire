import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {Bastion} from '../dist/bastion.js';
import {UnitDamage} from '../dist/combat-collision.js';
import {EnemyDamageFlash} from '../dist/enemy-damage-flash.js';
const config=JSON.parse(fs.readFileSync('dist/bastion-config.json')),damage=new UnitDamage(),b=new Bastion(new THREE.Scene(),damage,config),flash=new EnemyDamageFlash();
const emissives=node=>{const out=[];node.traverse(m=>{if(m.isMesh)for(const x of[].concat(m.material))if(x.emissive)out.push(x);});return out;};
const redness=node=>Math.max(...emissives(node).map(m=>m.emissive.r-m.emissive.g));
for(const [i,part] of[[0,'arm-left'],[1,'arm-right']]){
 b.reset();const arm=b.model.arms[i],other=b.model.arms[1-i];
 // The model reports arm sections as that arm's part, and hits on them are plain hull damage.
 const shape=b.combatUnit.shapes.find(s=>s.part===part);assert(shape,part+' collider exists');
 const hp=b.combatUnit.health;assert(b.applyHit({unit:b.combatUnit,part,point:shape.center},50)>0);assert(b.combatUnit.health<hp);
 const base=redness(arm),baseOther=redness(other);
 flash.hit(b.combatUnit,50,part);flash.update(0);flash.paint?.(flash.states.values().next().value);
 assert(redness(arm)>base+.3,part+' flashes red');assert(Math.abs(redness(other)-baseOther)<1e-9,'the other arm does not flash');
 assert(flash.states.size===1);
 flash.beginFrame();assert(Math.abs(redness(arm)-base)<1e-9,'colours restored after the flash');flash.clear();
}
// Destructible weapon mounts flash individually; plain hull and the (non-destructible) gatling do not.
b.reset();for(const m of[config.beamWalls.module,config.rain.module]){flash.clear();const node=b.model.launchers[m],base=redness(node);flash.hit(b.combatUnit,20,'launcher-'+m);assert.equal(flash.states.size,1,'launcher '+m+' flashes');flash.update(0);flash.paint(flash.states.values().next().value);assert(redness(node)>base+.3);flash.beginFrame();}
flash.clear();flash.hit(b.combatUnit,20,'armour');assert.equal(flash.states.size,1,'a body hit flashes the Bastion');flash.update(0);flash.paint(flash.states.values().next().value);assert(redness(b.model.root)>.3,'body is red');flash.beginFrame();flash.clear();
b.destroyWeapon(config.rain.module);flash.clear();flash.hit(b.combatUnit,20,'launcher-'+config.rain.module);assert.equal(flash.states.size,0,'a destroyed weapon no longer flashes');
console.log('PASS Bastion arms: no weak point or destruction, hits wear the hull, and only the struck arm flashes red');
