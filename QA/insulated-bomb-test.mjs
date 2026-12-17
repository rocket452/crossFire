// Insulated Bomb: Electric Bomb variant with half damage and no self-stun.
import assert from 'node:assert/strict';import fs from 'node:fs';
import {ABILITIES} from '../dist/loadout-catalog.js';
const bomb=ABILITIES.find(a=>a.id==='volt-bomb'),v=bomb.variants.find(x=>x.id==='insulated-bomb');
assert(v&&v.params.damage===.5&&v.params.selfStun===0);
assert.equal(bomb.variants.find(x=>x.id==='classic-bomb').params?.damage,undefined,'classic bomb keeps full damage and self-stun');
const src=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
assert(src.includes("param('volt-bomb','damage',1)")&&src.includes("param('volt-bomb','selfStun',1)"));
console.log('PASS insulated bomb: half damage, no self-stun, classic unchanged');
// Capacitor Bomb: 30% smaller blast, still stuns, the stun restores 50 charge.
const cap=bomb.variants.find(x=>x.id==='capacitor-bomb');assert(cap&&cap.params.radius===.7&&cap.params.stunCharge===50&&cap.params.selfStun===undefined);
const vb=fs.readFileSync(new URL('../dist/volt-bomb.js',import.meta.url),'utf8');
assert.equal(vb.split('this.config.radius*this.radiusScale').length-1,3,'marker, blast visuals and blast radius all scale');
assert(src.includes("param('volt-bomb','stunCharge',0)")&&src.includes("param('volt-bomb','radius',1)"));
console.log('PASS capacitor bomb: radius x0.7, stun still applies, +50 charge');
